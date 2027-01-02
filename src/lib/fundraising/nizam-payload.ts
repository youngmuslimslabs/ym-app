import type { NizamLine } from './nizam'

type RecordValue = Record<string, unknown>
type ParseResult =
  | { status: 'candidate'; lines: NizamLine[] }
  | { status: 'unsupported' | 'invalid' }

const record = (value: unknown): RecordValue | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : null

const isId = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/.test(value)

const cents = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

const iso = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value

interface Amounts {
  principal: number
  covered: number
  gross: number
}

function observedAmounts(value: unknown): Amounts | null {
  const a = record(value)
  if (!a || a.currency !== 'USD' || !cents(a.amount) || !cents(a.covered_fee) ||
      !cents(a.grand_total) || a.amount + a.covered_fee !== a.grand_total) return null
  return { principal: a.amount, covered: a.covered_fee, gross: a.grand_total }
}

function sumMatches(values: number[], total: number): boolean {
  const sum = values.reduce((acc, amount) => acc + amount, 0)
  return Number.isSafeInteger(sum) && sum === total
}

/**
 * Candidate parser of the provider's 2026-07-01 synthetic transaction and
 * refund examples, observed in Nizam's delivery UI. This is not a signature
 * verifier or a production adapter. Until confirmed, integer minor USD units,
 * refund gross-minus-covered-fee, and provider retry/time semantics are
 * hypotheses even when this shape matches. The live route remains disabled.
 *
 * Require stable original line IDs and individual refund operation IDs.
 * Reject inconsistent financial totals, currencies, unknown versions, and
 * ambiguous refund references rather than silently guessing. Return only
 * canonical accounting fields (never contact, card or raw payload data).
 */
export function parseNizamPayloadCandidate(value: unknown, expectedOrganizationId?: string): ParseResult {
  const e = record(value)
  if (!e || !isId(e.id) || e.object !== 'event' || e.api_version !== '2026-07-01' || !iso(e.created)) return { status: 'invalid' }
  const organization = record(e.organization)
  if (!organization || !isId(organization.id) ||
      (expectedOrganizationId !== undefined && organization.id !== expectedOrganizationId)) return { status: 'invalid' }
  const type = e.type
  if (type !== 'transaction.succeeded' && type !== 'transaction.refunded') return { status: 'unsupported' }
  const data = record(e.data)
  const order = record(data?.object)
  if (!data || !order || order.object !== 'transaction' || order.status !== 'SUCCEEDED' ||
      !isId(order.id) || !iso(order.completed_at) || !Array.isArray(order.lines) ||
      !order.lines.length || order.lines.length > 50) return { status: 'invalid' }

  const original = new Map<string, { campaignId: string; amounts: Amounts }>()
  const orderAmounts = observedAmounts(order.amounts)
  const orderSettled = observedAmounts(order.settled)
  if (!orderAmounts || !orderSettled || orderAmounts.principal !== orderSettled.principal ||
      orderAmounts.gross !== orderSettled.gross || orderAmounts.covered !== orderSettled.covered) return { status: 'invalid' }
  for (const value of order.lines) {
    const line = record(value)
    const campaign = record(line?.campaign)
    const amounts = observedAmounts(line?.amounts)
    const settled = observedAmounts(line?.settled)
    if (!line || !isId(line.id) || !campaign || !isId(campaign.id) || original.has(line.id) ||
        !amounts || !settled || amounts.principal !== settled.principal ||
        amounts.covered !== settled.covered || amounts.gross !== settled.gross) return { status: 'invalid' }
    original.set(line.id, { campaignId: campaign.id, amounts: settled })
  }
  const originalAmounts = [...original.values()].map(v => v.amounts)
  if (!sumMatches(originalAmounts.map(a => a.principal), orderSettled.principal) ||
      !sumMatches(originalAmounts.map(a => a.covered), orderSettled.covered) ||
      !sumMatches(originalAmounts.map(a => a.gross), orderSettled.gross)) return { status: 'invalid' }

  const lines: NizamLine[] = []
  if (type === 'transaction.succeeded') {
    for (const [lineId, line] of original) {
      if (!line.amounts.principal) continue
      lines.push({
        eventId: e.id, transactionId: order.id, type, currency: 'USD',
        occurredAt: order.completed_at, lineId, operationId: lineId,
        campaignId: line.campaignId, amountCents: line.amounts.principal,
      })
    }
  } else {
    const refund = record(data.refund)
    if (!refund || !isId(refund.id) || !Array.isArray(refund.lines) ||
        !refund.lines.length || refund.lines.length > 50 || !cents(refund.refund_grand_total)) return { status: 'invalid' }
    const refundIds = new Set<string>()
    const originalIds = new Set<string>()
    const refundGross: number[] = []
    for (const value of refund.lines) {
      const line = record(value)
      if (!line || !isId(line.id) || !isId(line.order_line_id) || !isId(line.campaign_id) ||
          refundIds.has(line.id) || originalIds.has(line.order_line_id) ||
          !cents(line.refund_line_grand_total) || !cents(line.refund_line_covered_fee) ||
          line.refund_line_covered_fee > line.refund_line_grand_total) return { status: 'invalid' }
      const source = original.get(line.order_line_id)
      const principal = line.refund_line_grand_total - line.refund_line_covered_fee
      if (!source || source.campaignId !== line.campaign_id || principal > source.amounts.principal ||
          line.refund_line_covered_fee > source.amounts.covered ||
          line.refund_line_grand_total > source.amounts.gross) return { status: 'invalid' }
      refundIds.add(line.id)
      originalIds.add(line.order_line_id)
      refundGross.push(line.refund_line_grand_total)
      if (!principal) continue
      lines.push({
        eventId: e.id, transactionId: order.id, type, currency: 'USD',
        occurredAt: e.created, lineId: line.order_line_id, operationId: line.id,
        campaignId: source.campaignId, amountCents: principal,
      })
    }
    if (!sumMatches(refundGross, refund.refund_grand_total)) return { status: 'invalid' }
  }
  return lines.length ? { status: 'candidate', lines } : { status: 'unsupported' }
}
