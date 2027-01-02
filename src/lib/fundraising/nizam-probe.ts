import { createHmac, timingSafeEqual } from 'node:crypto'
import { boundedBytes } from './nizam'
import { parseNizamPayloadCandidate } from './nizam-payload'

/** Test-only diagnostic. A match is evidence for a candidate protocol, not
 * authorization to process donations. No DB dependency, no payload storage. */
const equal = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b)
const reply = (status: number, body: Record<string, unknown>) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
})

type Candidate = { label: string; signed: Buffer; signature: string; encoding: 'hex' | 'base64' }

function signatureBytes(signature: string, encoding: Candidate['encoding']): Buffer | null {
  if (encoding === 'hex' && !/^[a-fA-F0-9]{64}$/.test(signature)) return null
  if (encoding === 'base64' && !/^[A-Za-z0-9+/_-]{43}=?$/.test(signature)) return null
  const bytes = Buffer.from(signature, encoding)
  return bytes.length === 32 ? bytes : null
}

export async function handleNizamProbe(request: Request, env: NodeJS.ProcessEnv = process.env) {
  const now = Date.now()
  const expires = Date.parse(env.YM_NIZAM_PROBE_EXPIRES_AT || '')
  const token = env.YM_NIZAM_PROBE_TOKEN || ''
  const secret = env.YM_NIZAM_PROBE_SECRET || ''
  if (request.method !== 'POST' || env.YM_FUNDRAISING_DEMO === 'true' || env.YM_NIZAM_PROBE_ENABLED !== 'true' ||
      !Number.isFinite(expires) || expires <= now || expires - now > 24 * 60 * 60 * 1000 ||
      token.length < 32 || !secret) return reply(404, { ok: false })
  const supplied = new URL(request.url).searchParams.get('key') || ''
  if (!equal(Buffer.from(supplied), Buffer.from(token))) return reply(404, { ok: false })
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return reply(415, { ok: false })
  let raw: Buffer
  let event: unknown
  try {
    raw = Buffer.from(await boundedBytes(request, 128 * 1024))
    event = JSON.parse(raw.toString('utf8'))
  } catch { return reply(400, { ok: false }) }
  if (!event || typeof event !== 'object' || !('id' in event) || typeof event.id !== 'string' ||
      !/^de_test_[A-Za-z0-9_-]+$/.test(event.id) || !('type' in event) ||
      !['transaction.succeeded', 'transaction.refunded'].includes(String(event.type))) {
    return reply(400, { ok: false, message: 'Synthetic Nizam events only.' })
  }

  const candidates: Candidate[] = []
  for (const prefix of ['webhook', 'svix']) {
    const id = request.headers.get(prefix + '-id')
    const timestamp = request.headers.get(prefix + '-timestamp')
    const sig = request.headers.get(prefix + '-signature')
    if (id && timestamp && sig && /^\d{1,16}$/.test(timestamp)) {
      for (const item of sig.split(/\s+/).slice(0, 8)) {
        if (item.startsWith('v1,')) candidates.push({
          label: prefix + ':id.timestamp.body/v1/base64', signed: Buffer.concat([Buffer.from(id+'.'+timestamp+'.'), raw]),
          signature: item.slice(3), encoding: 'base64',
        })
      }
    }
  }
  for (const header of ['x-nizam-signature','nizam-signature','x-webhook-signature','x-signature','signature']) {
    const sig = request.headers.get(header)
    if (!sig) continue
    for (const encoding of ['hex','base64'] as const) {
      candidates.push({ label: header+':body/'+encoding, signed: raw, signature: sig.replace(/^sha256=/i,''), encoding })
    }
    const timestamp = request.headers.get('x-nizam-timestamp') || request.headers.get('x-webhook-timestamp') || request.headers.get('x-timestamp')
    if (timestamp && /^\d{1,16}$/.test(timestamp)) {
      for (const encoding of ['hex','base64'] as const) candidates.push({
        label: header+':timestamp.body/'+encoding, signed: Buffer.concat([Buffer.from(timestamp+'.'),raw]),
        signature: sig.replace(/^sha256=/i,''),encoding,
      })
    }
  }
  const keys = [{ label: 'literal', value: Buffer.from(secret) }]
  const prefixed = /^(?:whsec_|isec_)([A-Za-z0-9+/_-]+={0,2})$/.exec(secret)
  if (prefixed) keys.push({ label: 'decoded-prefixed-base64', value: Buffer.from(prefixed[1], 'base64') })
  const matches = new Set<string>()
  for (const candidate of candidates) {
    const provided = signatureBytes(candidate.signature,candidate.encoding)
    if (!provided) continue
    for (const key of keys) {
      if (equal(provided, createHmac('sha256',key.value).update(candidate.signed).digest())) matches.add(candidate.label+';key='+key.label)
    }
  }
  // Only the evidence labels and signature-related header names are returned.
  // No header values, raw event, secret, transaction IDs, or financial data.
  const headers = [...request.headers.keys()].filter(h => /signature|timestamp|webhook|svix|nizam/i.test(h)).slice(0,30)
  const format = parseNizamPayloadCandidate(event)
  return reply(200, { ok: true, diagnosticOnly: true, eventType: event.type, headers, matches: [...matches],
    payloadCandidate: format.status, lineCount: format.status === 'candidate' ? format.lines.length : 0 })
}
