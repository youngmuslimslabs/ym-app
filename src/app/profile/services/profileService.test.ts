import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProfileFormState } from '../hooks/useProfileForm'
import { MIXED_SAVE, saveProfile, STALE_PROFILE } from './profileService'

const db = vi.hoisted(() => ({
  from: vi.fn(),
  auth: { getUser: vi.fn(async () => ({ data: { user: { id: 'auth' } }, error: null })) },
}))
vi.mock('@/lib/supabase/client', () => ({ createClient: () => db }))

interface Row { id: string; updated_at: string; [key: string]: unknown }
let tables: Record<string, Row[]>
let writes: string[]
let loseResponse = false
const original: ProfileFormState = {
  revision: { authId: 'auth', owner: 'member', user: 'v1', roles: {}, projects: {} },
  ymRoles: [], ymProjects: [], education: [], skills: [], neighborNetId: 'group',
}
const project = { id: 'project', projectTypeCustom: 'Sample', isCurrent: true, startMonth: 1, startYear: 2026 }

beforeEach(() => {
  tables = {
    users: [{ id: 'member', auth_id: 'auth', updated_at: 'v1', phone: 'old' }],
    user_projects: [], role_assignments: [], memberships: [],
  }
  writes = []
  loseResponse = false
  db.from.mockImplementation((table: string) => {
    const filters: ((row: Row) => boolean)[] = []
    let op = 'read'
    let values: Partial<Row> = {}
    function run() {
      const rows = tables[table].filter(row => filters.every(matches => matches(row)))
      if (op !== 'read') writes.push(table + '.' + op)
      if (op === 'delete') tables[table] = tables[table].filter(row => !rows.includes(row))
      if (op === 'update') rows.forEach(row => Object.assign(row, values, { updated_at: 'v2' }))
      if (op === 'insert') {
        if (tables[table].some(row => row.id === values.id)) return { data: [], error: { code: '23505', message: 'Duplicate key' } }
        const row = { ...values, id: values.id!, updated_at: 'v2' }
        tables[table].push(row)
        return { data: [row], error: null }
      }
      return { data: rows, error: null }
    }
    const one = () => {
      const { data, error } = run()
      if (op !== 'read' && loseResponse) {
        loseResponse = false
        return { data: null, error: { code: '', message: 'Connection lost' } }
      }
      return { data: data[0] ?? null, error }
    }
    const query = {
      select: () => query,
      eq: (key: string, value: string) => { filters.push(r => r[key] === value); return query },
      in: (key: string, ids: string[]) => { filters.push(r => ids.includes(String(r[key]))); return query },
      update: (patch: Partial<Row>) => { op = 'update'; values = patch; return query },
      insert: (row: Partial<Row>) => { op = 'insert'; values = row; return query },
      delete: () => { op = 'delete'; return query },
      single: one, maybeSingle: one,
      then: (resolve: (result: ReturnType<typeof run>) => void) => resolve(run()),
    }
    return query
  })
})

describe('profile writes from a stale tab', () => {
  it('keeps a newer project and role when the old tab saves skills', async () => {
    tables.user_projects.push({ id: 'new', user_id: 'member', updated_at: 'v2' })
    tables.role_assignments.push({ id: 'added', user_id: 'member', updated_at: 'v2' })
    const result = await saveProfile({ ...original, skills: ['Writing'] }, original)
    expect(result.success).toBe(true)
    expect(tables.user_projects).toHaveLength(1)
    expect(tables.role_assignments).toHaveLength(1)
    expect(tables.users[0]).toMatchObject({ phone: 'old', skills: ['Writing'] })
    expect(writes).toEqual(['users.update'])
  })

  const withProject = {
    ...original, ymProjects: [project],
    revision: { ...original.revision!, projects: { project: 'v1' } },
  }

  it('inserts once, advances the revision and keeps a newer edit on retry', async () => {
    const draft = { ...original, ymProjects: [project] }
    const first = await saveProfile(draft, original)
    expect(first).toMatchObject({ success: true, revision: { projects: { project: 'v2' } } })
    tables.user_projects[0].role = 'Changed elsewhere'
    expect((await saveProfile(draft, original)).success).toBe(false)
    expect(tables.user_projects).toHaveLength(1)
    expect(tables.user_projects[0].role).toBe('Changed elsewhere')
  })

  it('recovers the version after lost project insert and update responses', async () => {
    const draft = { ...original, ymProjects: [project] }
    loseResponse = true
    expect((await saveProfile(draft, original)).success).toBe(false)
    expect(await saveProfile(draft, original)).toMatchObject({
      success: true, revision: { projects: { project: 'v2' } },
    })
    expect(tables.user_projects).toHaveLength(1)
    tables.user_projects[0].updated_at = 'v1'
    const edited = { ...withProject, ymProjects: [{ ...project, role: 'Lead' }] }
    loseResponse = true
    expect((await saveProfile(edited, withProject)).success).toBe(false)
    expect(await saveProfile(edited, withProject)).toMatchObject({
      success: true, revision: { projects: { project: 'v2' } },
    })
    tables.user_projects[0].role = 'Other'
    expect(await saveProfile(edited, withProject)).toEqual({ success: false, error: STALE_PROFILE })
  })

  it('recovers a lost role insert without overwriting a changed role', async () => {
    const draft = { ...original, ymRoles: [{ id: 'local', roleTypeCustom: 'Local', isCurrent: true }] }
    loseResponse = true
    expect((await saveProfile(draft, original)).success).toBe(false)
    expect(await saveProfile(draft, original)).toMatchObject({ success: true, revision: { roles: { local: 'v2' } } })
    tables.role_assignments[0].notes = 'Changed'
    expect(await saveProfile(draft, original)).toEqual({ success: false, error: STALE_PROFILE })
    expect(tables.role_assignments).toHaveLength(1)
  })

  it('recovers a user edit only when the entire editable row matches', async () => {
    const edit = { ...original, phoneNumber: 'new' }
    loseResponse = true
    expect((await saveProfile(edit, original)).success).toBe(false)
    expect(await saveProfile(edit, original)).toMatchObject({ success: true, revision: { user: 'v2' } })
    tables.users[0].skills = ['Changed elsewhere']
    expect(await saveProfile(edit, original)).toEqual({ success: false, error: STALE_PROFILE })
  })

  it('updates only the intended project and rejects an old edit or removal', async () => {
    tables.user_projects.push({ id: project.id, user_id: 'member', updated_at: 'v1' })
    const edit = (role: string) => ({ ...withProject, ymProjects: [{ ...project, role }] })
    expect(await saveProfile(edit('Lead'), withProject)).toMatchObject({ success: true })
    expect(await saveProfile(edit('Old'), withProject)).toEqual({ success: false, error: STALE_PROFILE })
    expect(await saveProfile(original, withProject, project.id)).toEqual({ success: false, error: STALE_PROFILE })
    expect(tables.user_projects[0].role).toBe('Lead')
  })

  it('requires explicit removal and preserves rows outside the snapshot', async () => {
    for (const id of [project.id, 'new']) tables.user_projects.push({ id, user_id: 'member', updated_at: 'v1' })
    expect((await saveProfile(original, withProject)).success).toBe(false)
    expect(writes).toEqual([])
    expect((await saveProfile(original, withProject, project.id)).success).toBe(true)
    expect(tables.user_projects.map(r => r.id)).toEqual(['new'])
    expect((await saveProfile(withProject, withProject)).success).toBe(true)
    expect((await saveProfile({ ...withProject, ymProjects: [{ ...project, role: 'Old' }] }, withProject)).success).toBe(false)
    expect(tables.user_projects.map(r => r.id)).toEqual(['new'])
  })

  it('never modifies a system grant or removes an unrelated role', async () => {
    const grant = { id: 'admin', roleTypeCategory: 'system', isCurrent: true }
    const role = { id: 'own', roleTypeCustom: 'Local', isCurrent: true }
    const saved = { ...original, ymRoles: [grant, role], revision: { ...original.revision!, roles: { admin: 'v1', own: 'v1' } } }
    for (const id of ['admin', 'own', 'new']) tables.role_assignments.push({ id, user_id: 'member', updated_at: 'v1' })
    expect((await saveProfile({ ...saved, ymRoles: [role] }, saved, 'admin')).success).toBe(false)
    expect(writes).toEqual([])
    expect((await saveProfile({ ...saved, ymRoles: [grant] }, saved, 'own')).success).toBe(true)
    expect(tables.role_assignments.map(r => r.id)).toEqual(['admin', 'new'])
  })

  it('rejects stale user rows, missing versions and switched accounts', async () => {
    const edit = { ...original, education: [{ id: 'school', schoolCustom: 'Sample' }] }
    tables.users[0].updated_at = 'v2'
    expect(await saveProfile(edit, original)).toEqual({ success: false, error: STALE_PROFILE })
    expect((await saveProfile(edit, {})).success).toBe(false)
    const other = { ...original, revision: { ...original.revision!, authId: 'other' } }
    expect((await saveProfile(withProject, other)).success).toBe(false)
    expect(tables.user_projects).toHaveLength(0)
    expect(tables.users[0].education).toBeUndefined()
  })

  it('refuses a mixed save before making any partial write', async () => {
    expect(await saveProfile({ ...withProject, phoneNumber: 'new' }, original))
      .toEqual({ success: false, error: MIXED_SAVE })
    expect(writes).toEqual([])
  })
})
