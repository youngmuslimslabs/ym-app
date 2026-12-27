// Local-only persona login for testing role approval. It must be INERT anywhere
// except a developer machine talking to a local Supabase: every condition below
// has to hold, and the page and middleware both call this one function.

export const DEV_LOGIN_PASSWORD = 'localdev-pass'

export interface DevPersona {
  email: string
  label: string
  group: string
}

// Fake accounts created by scripts/dev/seed-local.ts (never exist in production).
export const DEV_PERSONAS: DevPersona[] = [
  { email: 'qa.super1@youngmuslims.com', label: 'Super user 1 (Role Admin)', group: 'Super users' },
  { email: 'qa.super2@youngmuslims.com', label: 'Super user 2 (Role Admin)', group: 'Super users' },
  { email: 'qa.nc@youngmuslims.com', label: 'National Coordinator (claim, pending)', group: 'National' },
  { email: 'qa.rc.a@youngmuslims.com', label: 'Regional Coordinator, Region A', group: 'Approvers' },
  { email: 'qa.rc.b@youngmuslims.com', label: 'Regional Coordinator, Region B', group: 'Approvers' },
  { email: 'qa.src.a1@youngmuslims.com', label: 'SRC, Subregion A1', group: 'Approvers' },
  { email: 'qa.src.a2@youngmuslims.com', label: 'SRC, Subregion A2', group: 'Approvers' },
  { email: 'qa.nnc.a1b@youngmuslims.com', label: 'NNC, NeighborNet A1b (verified)', group: 'Approvers' },
  { email: 'qa.dept.head@youngmuslims.com', label: 'Cabinet Department Head', group: 'Approvers' },
  { email: 'qa.team.lead@youngmuslims.com', label: 'Cabinet Team Lead (verified)', group: 'Approvers' },
  { email: 'qa.cloud.rep.a@youngmuslims.com', label: 'Regional Cloud Rep, Region A', group: 'Approvers' },
  { email: 'qa.src.claim@youngmuslims.com', label: 'Claims Sub-Regional Coordinator', group: 'Members with a claim' },
  { email: 'qa.nnc.a1a@youngmuslims.com', label: 'Claims NNC, NeighborNet A1a', group: 'Members with a claim' },
  { email: 'qa.nnc.second@youngmuslims.com', label: 'Claims NNC, same NeighborNet (slot full)', group: 'Members with a claim' },
  { email: 'qa.ct.a1a@youngmuslims.com', label: 'Claims Core Team, A1a', group: 'Members with a claim' },
  { email: 'qa.team.claim@youngmuslims.com', label: 'Claims Team Lead (no team yet)', group: 'Members with a claim' },
  { email: 'qa.cloud.claim@youngmuslims.com', label: 'Claims Cloud Coordinator, A1', group: 'Members with a claim' },
  { email: 'qa.nomember@youngmuslims.com', label: 'Claims NNC, no membership', group: 'Edge cases' },
  { email: 'qa.custom@youngmuslims.com', label: 'Typed-in custom role', group: 'Edge cases' },
  { email: 'qa.member@youngmuslims.com', label: 'Ordinary member, no roles', group: 'Edge cases' },
]

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost'])

export function isDevLoginEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.NODE_ENV !== 'development') return false
  if (env.NEXT_PUBLIC_ENABLE_DEV_LOGIN !== 'true') return false
  const url = env.NEXT_PUBLIC_SUPABASE_URL
  if (!url) return false
  try {
    return LOCAL_HOSTS.has(new URL(url).hostname)
  } catch {
    return false
  }
}
