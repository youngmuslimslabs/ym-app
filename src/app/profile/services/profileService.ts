'use client'

import { createClient } from '@/lib/supabase/client'
import { isSystemRole } from '@/lib/profile-completion'
import type { ProfileFormState } from '../hooks/useProfileForm'
import type { Json, TablesUpdate } from '@/types/database.types'

export interface ProfileRevision {
  authId: string | null
  owner: string
  user: string
  roles: Record<string, string>
  projects: Record<string, string>
}

export type SaveProfileResult =
  | { success: true; revision: ProfileRevision }
  | { success: false; error: string }

export const STALE_PROFILE = 'profile_revision_conflict'
export const MIXED_SAVE = 'profile_multiple_rows'

// Transform form education entries to DB format, filtering out empty entries
function transformEducationToDb(education: ProfileFormState['education']): Json {
  if (!education) return []
  return education
    .filter(edu => edu.schoolName || edu.schoolCustom || edu.degreeType || edu.fieldOfStudy || edu.graduationYear)
    .map((edu) => ({
      school_name: edu.schoolName,
      school_custom: edu.schoolCustom,
      degree_type: edu.degreeType,
      field_of_study: edu.fieldOfStudy,
      graduation_year: edu.graduationYear,
    }))
}

// Helper to convert month/year to date string
function toDateString(month?: number, year?: number): string | null {
  if (!month || !year) return null
  // Use first day of the month
  return `${year}-${String(month).padStart(2, '0')}-01`
}

function changed(a: unknown, b: unknown) {
  return JSON.stringify(a) !== JSON.stringify(b)
}

function userValues(data: ProfileFormState) {
  const date = data.dateOfBirth
  return {
    phone: data.phoneNumber || null,
    personal_email: data.personalEmail || null,
    ethnicity: data.ethnicity || null,
    date_of_birth: date
      ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
      : null,
    education_level: data.educationLevel || null,
    education: transformEducationToDb(data.education),
    skills: data.skills ?? [],
  }
}

// After an ambiguous response, accept a retry only when the stored values
// match the complete editable row. Never adopt a version for a different draft.
function sameValues(stored: Record<string, unknown>, expected: Record<string, unknown>) {
  return Object.entries(expected).every(([key, value]) => {
    const actual = stored[key] ?? (Array.isArray(value) ? [] : null)
    // PostgreSQL JSONB does not preserve object key order.
    if (key === 'education') {
      const keys = ['school_name', 'school_custom', 'degree_type', 'field_of_study', 'graduation_year']
      return JSON.stringify(actual, keys) === JSON.stringify(value, keys)
    }
    return !changed(actual, value)
  })
}

// Compare the two local snapshots only. A row added by another tab never
// becomes a deletion candidate, even if this tab originally saw an empty list.
function changes<T extends { id: string }>(before: T[] = [], after: T[] = []) {
  const saved = new Map(before.map(row => [row.id, row]))
  const edits = after.flatMap(row => {
    const prior = saved.get(row.id)
    saved.delete(row.id)
    return changed(prior, row) ? [{ id: row.id, prior, row }] : []
  })
  return [...edits, ...Array.from(saved.values(), prior => ({ id: prior.id, prior, row: undefined }))]
}

const stale = { success: false, error: STALE_PROFILE } as const

// One PostgREST mutation per save. Each existing row must still have the
// revision loaded by this tab. An update must never recreate a deleted entry.
export async function saveProfile(
  data: ProfileFormState,
  original: ProfileFormState,
  removalId?: string,
): Promise<SaveProfileResult> {
  const revision = original.revision
  if (!revision?.owner || !revision.user) return stale
  const desired = userValues(data)
  const previous = userValues(original)
  const patch: TablesUpdate<'users'> = Object.fromEntries(
    Object.entries(desired).filter(([key, value]) => changed(value, previous[key as keyof typeof previous]))
  )
  const roles = changes(original.ymRoles, data.ymRoles)
  const projects = changes(original.ymProjects, data.ymProjects)
  const count = Number(Object.keys(patch).length > 0) + roles.length + projects.length
  if (count > 1) return { success: false, error: MIXED_SAVE }
  if (!count) return removalId ? stale : { success: true, revision }

  try {
    const supabase = createClient()
    const { data: { user }, error } = await supabase.auth.getUser()
    if (error || !user) return { success: false, error: 'Not authenticated' }
    if (user.id !== revision.authId) return stale
    const owner = revision.owner
    const entry = roles[0] ?? projects[0]

    if (!entry) {
      const result = await supabase.from('users').update(patch)
        .eq('id', owner).eq('auth_id', user.id).eq('updated_at', revision.user)
        .select('updated_at').maybeSingle()
      if (result.error) return { success: false, error: result.error.message }
      let version = result.data?.updated_at
      if (!version) {
        const current = await supabase.from('users')
          .select('updated_at,phone,personal_email,ethnicity,date_of_birth,education_level,education,skills')
          .eq('id', owner).eq('auth_id', user.id).maybeSingle()
        if (current.error || !current.data || !sameValues(current.data, desired)) return stale
        version = current.data.updated_at
      }
      if (!version) return stale
      return { success: true, revision: { ...revision, user: version } }
    }

    const { id, prior, row } = entry
    const key = roles.length ? 'roles' : 'projects'
    const versions = { ...revision[key] }
    const expected = versions[id]
    if (prior && !expected) return stale
    if (row && removalId) return stale
    if (!row && removalId !== id) return stale
    const role = roles[0]?.row
    const savedRole = roles[0]?.prior
    if ((savedRole && isSystemRole(savedRole)) || (role && isSystemRole(role))) return stale

    const table = roles.length ? 'role_assignments' : 'user_projects'
    const query = supabase.from(table)
    const project = projects[0]?.row
    const values = role ? {
      role_type_id: role.roleTypeId || null,
      role_type_custom: role.roleTypeCustom || null,
      amir_user_id: role.amirUserId || null,
      amir_custom_name: role.amirCustomName || null,
      start_date: toDateString(role.startMonth, role.startYear),
      end_date: role.isCurrent ? null : toDateString(role.endMonth, role.endYear),
      is_active: role.isCurrent,
      notes: role.description || null,
    } : project ? {
      project_type: project.projectType || null,
      project_type_custom: project.projectTypeCustom || null,
      role: project.role || null,
      description: project.description || null,
      amir_user_id: project.amirUserId || null,
      amir_custom_name: project.amirCustomName || null,
      start_month: project.startMonth || null,
      start_year: project.startYear || null,
      end_month: project.isCurrent ? null : (project.endMonth || null),
      end_year: project.isCurrent ? null : (project.endYear || null),
      is_current: project.isCurrent,
    } : null

    const mutation = !prior && values
      ? query.insert({ id, user_id: owner, ...values })
      : (values ? query.update(values) : query.delete())
          .eq('user_id', owner).eq('id', id).eq('updated_at', expected)
    const result = await mutation.select('updated_at').maybeSingle()
    const duplicateInsert = !prior && result.error?.code === '23505'
    if (result.error && !duplicateInsert) return { success: false, error: result.error.message }
    let version = result.data?.updated_at
    if (!version && values) {
      // A lost insert response can leave the same ID on the server. Read it
      // back instead of upserting over a possible newer edit.
      const current = await supabase.from(table).select('*').eq('user_id', owner).eq('id', id).maybeSingle()
      if (current.error || !current.data || !sameValues(current.data, values)) return stale
      version = current.data.updated_at
    }
    if (!version) return stale
    if (row) versions[id] = version
    else delete versions[id]
    return { success: true, revision: { ...revision, [key]: versions } }
  } catch {
    return { success: false, error: 'Failed to save profile' }
  }
}
