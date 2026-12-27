/**
 * Seed the LOCAL Supabase with fake personas for testing role approval.
 *
 *   bunx supabase start && bunx supabase db reset      # schema + real geography
 *   bun --env-file=.env.development.local scripts/dev/seed-local.ts
 *
 * Idempotent: deletes and recreates every qa.*@youngmuslims.com account. Refuses
 * to run unless NEXT_PUBLIC_SUPABASE_URL points at 127.0.0.1/localhost. Sign in as
 * any persona from http://localhost:3000/dev-login (password: localdev-pass).
 * The persona list shown on that page lives in src/lib/dev-login.ts.
 */
import { createClient } from '@supabase/supabase-js'
import { DEV_LOGIN_PASSWORD, DEV_PERSONAS } from '../../src/lib/dev-login'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !serviceKey) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY (use .env.development.local)')
if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
  throw new Error(`Refusing to seed ${url}: this script only runs against a local Supabase`)
}

const db = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })

async function must<T>(label: string, p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(`${label}: ${error.message}`)
  return data
}

async function list<T>(label: string, p: PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  return (await must(label, p)) ?? []
}

interface Place { regionId: string; subIds: string[]; nnBySub: Record<string, string[]> }

async function pickGeography() {
  const regions = await list('regions', db.from('regions').select('id, name').order('name'))
  const subs = await list('subregions', db.from('subregions').select('id, region_id, name').order('name'))
  const nns = await list('neighbor_nets', db.from('neighbor_nets').select('id, subregion_id, name').order('name'))
  const places: Place[] = regions.map((r) => {
    const rs = subs.filter((s) => s.region_id === r.id)
    const nnBySub: Record<string, string[]> = {}
    for (const s of rs) nnBySub[s.id] = nns.filter((n) => n.subregion_id === s.id).map((n) => n.id)
    return { regionId: r.id, subIds: rs.filter((s) => nnBySub[s.id].length > 0).map((s) => s.id), nnBySub }
  })
  // Region A needs 3 subregions (the first with 2+ NeighborNets); Region B just needs one.
  const a = places.find((p) => p.subIds.length >= 3 && p.nnBySub[p.subIds[0]].length >= 2)
    ?? places.find((p) => p.subIds.length >= 2)
  if (!a) throw new Error('Not enough geography: run `supabase db reset` first (it loads seed_geography.sql)')
  const b = places.find((p) => p !== a && p.subIds.length >= 1)
  if (!b) throw new Error('Need a second region with a NeighborNet')
  const [subA1, subA2, subA3] = a.subIds
  const [nnA1a, nnA1b] = a.nnBySub[subA1].length >= 2 ? a.nnBySub[subA1] : [a.nnBySub[subA1][0], a.nnBySub[subA1][0]]
  return { regA: a.regionId, regB: b.regionId, subA1, subA2, subA3: subA3 ?? subA2, nnA1a, nnA1b }
}

async function main() {
  const geo = await pickGeography()
  const roleTypes = await list('role_types', db.from('role_types').select('id, code'))
  const typeId = (code: string) => {
    const t = roleTypes.find((r) => r.code === code)
    if (!t) throw new Error(`role type ${code} missing (run supabase db reset)`)
    return t.id
  }
  const depts = await list('departments', db.from('cabinet_departments').select('id, name').order('name'))
  const teams = await list('teams', db.from('cabinet_teams').select('id, department_id, name').order('name'))
  // Prefer a department with 2+ teams so the tests can approve into a free team.
  const teamCount = (id: string) => teams.filter((t) => t.department_id === id).length
  const dept = depts.find((d) => teamCount(d.id) >= 2) ?? depts.find((d) => teamCount(d.id) >= 1)
  if (!dept) throw new Error('No cabinet department with a team: run supabase db reset')
  const team = teams.find((t) => t.department_id === dept.id)!

  const spec: Record<string, {
    member?: { nn?: string; sub?: string }
    role?: { code: string; scope?: string; verified?: boolean }
    custom?: string
  }> = {
    super1: { role: { code: 'role_admin', verified: true } },
    super2: { role: { code: 'role_admin', verified: true } },
    nc: { role: { code: 'nc' } },
    'rc.a': { role: { code: 'rc', scope: geo.regA, verified: true } },
    'rc.b': { role: { code: 'rc', scope: geo.regB, verified: true } },
    'src.a1': { member: { sub: geo.subA1 }, role: { code: 'src', scope: geo.subA1, verified: true } },
    'src.a2': { member: { sub: geo.subA2 }, role: { code: 'src', scope: geo.subA2, verified: true } },
    'nnc.a1b': { member: { nn: geo.nnA1b }, role: { code: 'nnc', scope: geo.nnA1b, verified: true } },
    'dept.head': { role: { code: 'dept_head', scope: dept.id, verified: true } },
    'team.lead': { role: { code: 'team_lead', scope: team.id, verified: true } },
    'cloud.rep.a': { role: { code: 'reg_cloud_rep', scope: geo.regA, verified: true } },
    'src.claim': { member: { sub: geo.subA3 }, role: { code: 'src' } },
    'nnc.a1a': { member: { nn: geo.nnA1a }, role: { code: 'nnc' } },
    'nnc.second': { member: { nn: geo.nnA1a }, role: { code: 'nnc' } },
    'ct.a1a': { member: { nn: geo.nnA1a }, role: { code: 'ct_member' } },
    'team.claim': { role: { code: 'team_lead' } },
    'cloud.claim': { member: { sub: geo.subA1 }, role: { code: 'cloud_coord' } },
    nomember: { role: { code: 'nnc' } },
    custom: { custom: 'Social Media Lead' },
    member: {},
  }

  const today = new Date().toISOString().slice(0, 10)
  let verifiedBy: string | null = null
  for (const persona of DEV_PERSONAS) {
    const key = persona.email.replace(/^qa\./, '').replace(/@.*/, '')
    const s = spec[key]
    if (!s) throw new Error(`No seed spec for persona ${persona.email}`)
    // Reuse an existing persona (never delete: the last-Role-Admin guard rightly
    // refuses to remove the super users); otherwise create the login.
    const existing = await must('lookup', db.from('users').select('id, auth_id').eq('email', persona.email).maybeSingle())
    if (existing?.auth_id) {
      const { error } = await db.auth.admin.updateUserById(existing.auth_id, { password: DEV_LOGIN_PASSWORD })
      if (error) throw new Error(`updateUser ${persona.email}: ${error.message}`)
    } else {
      const { error } = await db.auth.admin.createUser({ email: persona.email, password: DEV_LOGIN_PASSWORD, email_confirm: true })
      if (error) throw new Error(`createUser ${persona.email}: ${error.message}`)
    }

    // The auth trigger links/creates the public.users row; fill it in and mark onboarding done.
    const label = persona.label.replace(/\s*\(.*\)\s*$/, '')
    const row = (await must('user row', db.from('users')
      .update({ first_name: 'QA', last_name: label, onboarding_completed_at: existing ? undefined : new Date().toISOString() })
      .eq('email', persona.email).select('id').single()))!

    // Reset to the seeded starting state. Super users keep their Role Admin row.
    await must('reset memberships', db.from('memberships').delete().eq('user_id', row.id).select('id'))
    if (!key.startsWith('super')) {
      await must('reset roles', db.from('role_assignments').delete().eq('user_id', row.id).select('id'))
    }

    if (s.member) {
      await must('membership', db.from('memberships').insert({
        user_id: row.id, neighbor_net_id: s.member.nn ?? null, subregion_id: s.member.sub ?? null,
      }))
    }
    if (s.role && !key.startsWith('super')) {
      await must('role', db.from('role_assignments').insert({
        user_id: row.id, role_type_id: typeId(s.role.code), scope_id: s.role.scope ?? null, start_date: today,
        verification_status: s.role.verified ? 'verified' : 'pending',
        verified_by: s.role.verified && verifiedBy ? verifiedBy : null,
        verified_at: s.role.verified ? new Date().toISOString() : null,
      }))
    }
    if (s.custom) {
      await must('custom role', db.from('role_assignments').insert({
        user_id: row.id, role_type_custom: s.custom, start_date: today,
      }))
    }
    if (s.role && key.startsWith('super')) {
      const have = await list('super role', db.from('role_assignments').select('id').eq('user_id', row.id).eq('role_type_id', typeId('role_admin')).limit(1))
      if (have.length === 0) {
        await must('super role insert', db.from('role_assignments').insert({
          user_id: row.id, role_type_id: typeId('role_admin'), start_date: today,
          verification_status: 'verified', verified_at: new Date().toISOString(),
        }))
      }
    }
    if (key === 'super1') verifiedBy = row.id
  }

  console.log(`Seeded ${DEV_PERSONAS.length} personas. Sign in at http://localhost:3000/dev-login (password: ${DEV_LOGIN_PASSWORD}).`)
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
