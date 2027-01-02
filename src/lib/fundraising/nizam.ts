
/** Internal, normalized representation, NOT the Nizam wire schema. No donor
 * fields or raw webhook bodies are ever stored in the fundraising ledger. All
 * monetary values are integer USD cents, including positive refund amounts.
 */
export interface NizamEvent {
  eventId: string
  transactionId: string
  campaignId: string
  type: 'transaction.succeeded' | 'transaction.refunded'
  amountCents: number
  currency: 'USD'
  occurredAt: string
}

/** Direct accounting requires provider-stable original and operation line IDs. */
export interface NizamLine extends NizamEvent {
  lineId: string
  operationId: string
}

export interface NizamConfig {
  enabled: boolean
}
export type NizamWriter = (lines: NizamLine[]) => Promise<unknown>

type VerificationResult =
  | { status: 'verified'; event: unknown }
  | { status: 'ignored' }
  | { status: 'invalid-signature' }
  | { status: 'invalid-payload' }

/** Once Nizam supplies the contract, the adapter must authenticate the ORIGINAL
 * bytes using its documented signing scheme before decoding any payload.
 * "ignored" is allowed only for a successfully authenticated irrelevant event.
 */
export type NizamVerifier = (raw: Uint8Array, headers: Headers) => Promise<VerificationResult>

const id = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/.test(value)

export function nizamConfig(env: NodeJS.ProcessEnv = process.env): NizamConfig {
  return {
    enabled: env.YM_NIZAM_WEBHOOK_ENABLED === 'true' && env.YM_FUNDRAISING_ENABLED === 'true' &&
      env.YM_FUNDRAISING_DEMO !== 'true' && Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY),
  }
}

function normalize(value: unknown): NizamEvent | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const e = value as Record<string, unknown>
  if (!id(e.eventId) || !id(e.transactionId) || !id(e.campaignId) ||
      (e.type !== 'transaction.succeeded' && e.type !== 'transaction.refunded') ||
      typeof e.amountCents !== 'number' || !Number.isSafeInteger(e.amountCents) || e.amountCents <= 0 ||
      e.currency !== 'USD' || typeof e.occurredAt !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(e.occurredAt) ||
      !Number.isFinite(Date.parse(e.occurredAt)) || new Date(e.occurredAt).toISOString() !== e.occurredAt) return null
  return {
    eventId: e.eventId, transactionId: e.transactionId, campaignId: e.campaignId,
    type: e.type, amountCents: e.amountCents, currency: e.currency, occurredAt: e.occurredAt,
  }
}

function normalizeBatch(value: unknown): NizamLine[] | null {
  // No scalar fallback: accounting needs exact line identities.
  if (!Array.isArray(value) || value.length === 0 || value.length > 50) return null
  const lines: NizamLine[] = []
  for (const raw of value) {
    const event = normalize(raw)
    if (!event || !id(raw.lineId) || !id(raw.operationId)) return null
    lines.push({ ...event, lineId: raw.lineId, operationId: raw.operationId })
  }
  if (lines.some(e => e.eventId !== lines[0].eventId || e.type !== lines[0].type)) return null
  return lines
}

const respond = (status: number, message: string) => Response.json({ ok: status < 300, message }, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
})

const MAX_BODY = 128 * 1024

export async function boundedBytes(message: Request, limit: number): Promise<Uint8Array> {
  if (Number(message.headers.get('content-length') || 0) > limit || !message.body) throw new Error('Size')
  const reader = message.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) { await reader.cancel(); throw new Error('Size') }
    chunks.push(value)
  }
  const raw = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) { raw.set(chunk, offset); offset += chunk.byteLength }
  return raw
}

/**
 * Safe-by-default webhook pipeline. The Nizam-specific verifier is deliberately
 * an explicit dependency: NEVER assume Stripe/Svix semantics or accept unsigned
 * data. With no vendor contract, the real route is disabled even if accidentally
 * enabled via environment.
 */
export async function handleNizamWebhook(
  request: Request,
  config: NizamConfig,
  verifier: NizamVerifier | null,
  writer: NizamWriter,
): Promise<Response> {
  if (request.method !== 'POST') return respond(405, 'Method not allowed.')
  if (!config.enabled || !verifier) return respond(503, 'Nizam webhook receiver not configured.')
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return respond(415, 'Unsupported content type.')
  }
  let raw: Uint8Array
  try { raw = await boundedBytes(request, MAX_BODY) } catch { return respond(413, 'Request too large or unreadable.') }
  let checked: VerificationResult
  try { checked = await verifier(raw, request.headers) } catch { return respond(400, 'Invalid event.') }
  if (checked.status === 'invalid-signature') return respond(401, 'Invalid signature.')
  if (checked.status === 'invalid-payload') return respond(400, 'Invalid event.')
  if (checked.status === 'ignored') return respond(200, 'Ignored.')
  const batch = normalizeBatch(checked.event)
  if (!batch) return respond(400, 'Invalid line batch.')
  if (batch[0].eventId.startsWith('de_test_')) return respond(200, 'Test event verified.')
  try {
    await writer(batch)
    // Unknown campaigns are ignored by the database; mapped lines are atomic.
    return respond(200, 'Event processed.')
  } catch {
    return respond(502, 'Ledger temporarily unavailable.')
  }
}
