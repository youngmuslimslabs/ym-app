/** Member placement is resolved from authenticated YM membership, not from a
 * browser-supplied region or a shared cache. Credits are matched by existing database UUIDs, not by names.
 */
export type FundraisingViewer =
  | { state: 'guest' | 'unassigned' | 'unavailable' }
  | { state: 'region'; name: string; srId: string; memberNN: string | null; memberNNId: string | null; roster: { id: string; name: string }[] }

export interface RegionalCredit {
  srId: string
  nnId: string
  sr: string
  nn: string
  amount: number
}

export type PersonalRegion =
  | { state: 'guest' | 'unassigned' | 'unavailable'; name?: string }
  | { state: 'ready'; name: string; srId: string; memberNNId: string | null; total: number; rankings: { id: string; rank: number; name: string; amount: number }[] }

export function personalRegion(viewer: FundraisingViewer, credits: RegionalCredit[] | null): PersonalRegion {
  if (viewer.state !== 'region') return { state: viewer.state }
  if (!credits) return { state: 'unavailable', name: viewer.name }

  const entries = new Map<string, { name: string; cents: number }>()
  for (const { id, name } of [...viewer.roster, ...(viewer.memberNNId && viewer.memberNN ? [{ id: viewer.memberNNId, name: viewer.memberNN }] : [])]) {
    if (!entries.has(id)) entries.set(id, { name, cents: 0 })
  }
  for (const credit of credits) {
    if (credit.srId !== viewer.srId) continue
    const nn = credit.nnId
    const entry = entries.get(nn) ?? { name: credit.nn.trim(), cents: 0 }
    entry.cents += Math.round(credit.amount * 100)
    entries.set(nn, entry)
  }
  const ranked = [...entries].map(([id, entry]) => ({ id, ...entry })).sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
  return {
    state: 'ready', name: viewer.name, srId: viewer.srId, memberNNId: viewer.memberNNId,
    total: ranked.reduce((sum, nn) => sum + nn.cents, 0) / 100,
    rankings: ranked.map((nn, i) => ({ id: nn.id, rank: i + 1, name: nn.name, amount: nn.cents / 100 })),
  }
}
