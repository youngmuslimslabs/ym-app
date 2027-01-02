import type { FundraisingConfig } from './config'
import { personalRegion } from './region'
import type { FundraisingViewer, RegionalCredit } from './region'

type RecordData = Record<string, unknown>
export type FundraisingAction = 'fundraising' | 'dailyRecap'
interface CacheEntry {
  expires: number
  data: RecordData
}
export type FundraisingLoader = (action: FundraisingAction) => Promise<unknown>
const caches = new WeakMap<FundraisingLoader, Map<FundraisingAction, CacheEntry>>()
const flights = new WeakMap<FundraisingLoader, Map<FundraisingAction, Promise<RecordData>>>()
const isRecord = (v: unknown): v is RecordData => Boolean(v && typeof v === 'object' && !Array.isArray(v))
const isString = (v: unknown): v is string => typeof v === 'string'
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const json = (data: RecordData, status = 200) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
})
const error = (message: string, status: number) => json({ ok: false, message }, status)
const notReady = () => json({ ok: false, code: 'not_ready', message: 'Fundraising will appear here once the campaign is configured.' }, 503)
class DriveNotReady extends Error {}

function scalars(value: unknown, keys: string[]): RecordData {
  if (!isRecord(value)) throw new Error('Invalid upstream data')
  return Object.fromEntries(keys.filter(k =>
    value[k] === null || isString(value[k]) || isNumber(value[k]) || typeof value[k] === 'boolean'
  ).map(k => [k, value[k]]))
}
function rows(value: unknown, keys: string[]): RecordData[] {
  if (!Array.isArray(value)) throw new Error('Invalid upstream data')
  return value.filter(isRecord).map(row => scalars(row, keys))
}
/** Older adapters and an isolated regional read failure must not break the
 * national view. Malformed regional data is unavailable, never a zero balance.
 */
function regionalCredits(value: unknown): RegionalCredit[] | null {
  if (!Array.isArray(value) || value.length > 5000) return null
  const result: RegionalCredit[] = []
  for (const row of value) {
    if (!isRecord(row) || !isString(row.sr) || !row.sr.trim() || !isString(row.nn) ||
      !row.nn.trim() || !isString(row.nnId) || !row.nnId || !isString(row.srId) || !row.srId || !isNumber(row.amount) || row.amount < 0) return null
    result.push({ srId: row.srId, nnId: row.nnId, sr: row.sr, nn: row.nn, amount: row.amount })
  }
  return result
}

/** Only the explicitly allowed dashboard fields leave the server. */
function publicData(data: unknown): RecordData {
  if (!isRecord(data) || !isNumber(data.total)) throw new Error('Invalid fundraising total')
  return {
    ...scalars(data, ['title', 'total', 'goal', 'progress', 'mode', 'count', 'unassignedNN', 'unassignedSR', 'updatedAt']),
    regionalStandings: regionalCredits(data.regionalStandings),
    nn: rows(data.nn, ['rank', 'name', 'amount']),
    subregions: rows(data.subregions, ['rank', 'name', 'amount']),
    ...(Array.isArray(data.recentDonations) ? { recentDonations: rows(data.recentDonations, ['id', 'amount', 'nn', 'sr']).slice(-60) } : {}),
  }
}


/** Daily recap has its own strict data boundary and never returns raw receipts. */
function publicRecapData(data: unknown): RecordData {
  if (!isRecord(data)) throw new Error('Invalid recap')
  const nonnegative = (value: unknown): value is number => isNumber(value) && value >= 0
  const rank = (value: unknown): value is number => nonnegative(value) && Number.isInteger(value) && value > 0
  const whole = (value: unknown): value is number => nonnegative(value) && Number.isInteger(value)
  const totals = ['goal', 'currentTotal', 'unassignedNN', 'unassignedSR'] as const
  const counts = ['count', 'undatedCount', 'nnOmitted', 'srOmitted'] as const
  if (!isString(data.start) || !isString(data.end) ||
      !Number.isFinite(Date.parse(data.start)) || !Number.isFinite(Date.parse(data.end)) ||
      Date.parse(data.end) - Date.parse(data.start) !== 86_400_000 ||
      !isNumber(data.raised) || totals.some(field => !nonnegative(data[field])) || counts.some(field => !whole(data[field])) ||
      (data.previousTotal !== null && !nonnegative(data.previousTotal))) {
    throw new Error('Invalid recap')
  }
  const rankRows = (value: unknown) => {
    if (!Array.isArray(value) || value.length > 500) throw new Error('Invalid recap rankings')
    return value.map(row => {
      if (!isRecord(row) || (row.rank !== null && !rank(row.rank)) || (row.previousRank !== null && !rank(row.previousRank)) ||
          !isString(row.name) || !isNumber(row.raised) || !nonnegative(row.total)) {
        throw new Error('Invalid recap ranking')
      }
      return scalars(row, ['rank', 'previousRank', 'name', 'raised', 'total'])
    })
  }
  return {
    ...scalars(data, ['start', 'end', 'previousTotal', 'raised', ...totals, ...counts]),
    nn: rankRows(data.nn),
    subregions: rankRows(data.subregions),
  }
}

/** Coalesce concurrent reads, keyed by the fixed server-side loader, not the user. */
async function load(loader: FundraisingLoader, action: FundraisingAction): Promise<RecordData> {
  let cache = caches.get(loader)
  if (!cache) { cache = new Map(); caches.set(loader, cache) }
  let inFlight = flights.get(loader)
  if (!inFlight) { inFlight = new Map(); flights.set(loader, inFlight) }
  const hit = cache.get(action)
  if (hit && hit.expires > Date.now()) return hit.data
  const pending = inFlight.get(action)
  if (pending) return pending
  const promise = loader(action).then(value => {
    if (value === null) throw new DriveNotReady()
    const data = action === 'dailyRecap' ? publicRecapData(value) : publicData(value)
    cache.set(action, { data, expires: Date.now() + (action === 'dailyRecap' ? 60_000 : 5_000) })
    return data
  }).finally(() => inFlight.delete(action))
  inFlight.set(action, promise)
  return promise
}

export async function handleFundraisingApi(request: Request, config: FundraisingConfig, loader: FundraisingLoader, action: FundraisingAction = 'fundraising', viewer: FundraisingViewer = { state: 'guest' }): Promise<Response> {
  if (request.method !== 'GET') return error('Method not allowed.', 405)
  if (config.demo) return error('Demo preview: no live API requests.', 503)
  const origin = request.headers.get('origin')
  if (origin && origin !== new URL(request.url).origin) return error('Origin not allowed.', 403)
  if (!config.enabled) return notReady()
  try {
    const data = await load(loader, action)
    if (action === 'dailyRecap') return json({ ok: true, data })
    // The cached result is national, never personalized. Select only the
    // authorized member's SR *after* loading it; do not expose the full array.
    const { regionalStandings, ...national } = data
    return json({ ok: true, data: {
      ...national, personalRegion: personalRegion(viewer, regionalCredits(regionalStandings)),
    } })
  } catch (failure) {
    if (failure instanceof DriveNotReady) return notReady()
    return error('Live fundraising data is unavailable. Contact the organizer.', 502)
  }
}
