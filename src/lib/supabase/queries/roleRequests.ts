import { createClient } from '@/lib/supabase/client'
import type { Database } from '@/types/database.types'

export type RoleRequest = Database['public']['Functions']['list_role_requests']['Returns'][number]
export type ScopeType = Database['public']['Enums']['scope_type']

export interface ScopeOption {
  value: string
  label: string
  description?: string
  // The option itself plus every place that contains it (a NeighborNet lists its
  // subregion and region), so an approver's own areas can be matched against it.
  within: Partial<Record<ScopeType, string>>
}

interface RpcResult {
  success?: boolean
  error?: string
  code?: string
  holders?: { assignment_id: string; user_id: string; name: string }[]
  signed_in?: boolean
  created_profile?: boolean
}

export interface RoleActionResult {
  success: boolean
  error?: string
  code?: string
  holders?: { assignment_id: string; user_id: string; name: string }[]
  /** Set by assign-by-email: whether the person has signed in before, and whether a profile was made. */
  signedIn?: boolean
  createdProfile?: boolean
}

// Every decision is re-checked in the database (SECURITY DEFINER RPCs), so these
// are thin wrappers: the UI never decides who is allowed.
async function callRpc(run: () => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<RoleActionResult> {
  try {
    const { data, error } = await run()
    if (error) return { success: false, error: error.message }
    const res = (data ?? {}) as RpcResult
    return {
      success: res.success === true,
      error: res.error,
      code: res.code,
      holders: res.holders,
      signedIn: res.signed_in,
      createdProfile: res.created_profile,
    }
  } catch {
    return { success: false, error: 'Network error. Please try again.' }
  }
}

export function verifyRole(args: {
  request: RoleRequest
  scopeId?: string | null
  note?: string
  newRoleTypeId?: string | null
}): Promise<RoleActionResult> {
  const supabase = createClient()
  return callRpc(() =>
    supabase.rpc('verify_role', {
      p_assignment_id: args.request.assignment_id,
      p_expected_version: args.request.request_version,
      p_scope_id: args.scopeId ?? undefined,
      p_note: args.note || undefined,
      p_new_role_type_id: args.newRoleTypeId ?? undefined,
    })
  )
}

export function rejectRole(request: RoleRequest, note: string): Promise<RoleActionResult> {
  const supabase = createClient()
  return callRpc(() => supabase.rpc('reject_role', {
    p_assignment_id: request.assignment_id,
    p_expected_version: request.request_version,
    p_note: note,
  }))
}

export function revokeRole(assignmentId: string, note: string): Promise<RoleActionResult> {
  const supabase = createClient()
  return callRpc(() => supabase.rpc('revoke_role', { p_assignment_id: assignmentId, p_note: note }))
}

export function assignRole(args: {
  userId: string
  roleTypeId: string
  scopeId?: string | null
  note?: string
  replaceHolder?: boolean
}): Promise<RoleActionResult> {
  const supabase = createClient()
  return callRpc(() =>
    supabase.rpc('assign_role', {
      p_user_id: args.userId,
      p_role_type_id: args.roleTypeId,
      p_scope_id: args.scopeId ?? undefined,
      p_note: args.note || undefined,
      p_replace_holder: args.replaceHolder ?? false,
    })
  )
}

/** Super user: give a role to someone by email, even if they have never signed in. */
export function assignRoleByEmail(args: {
  email: string
  roleTypeId: string
  scopeId?: string | null
  note?: string
  replaceHolder?: boolean
}): Promise<RoleActionResult> {
  const supabase = createClient()
  return callRpc(() =>
    supabase.rpc('assign_role_by_email', {
      p_email: args.email,
      p_role_type_id: args.roleTypeId,
      p_scope_id: args.scopeId ?? undefined,
      p_note: args.note || undefined,
      p_replace_holder: args.replaceHolder ?? false,
    })
  )
}

/** The places a role of this scope type can be attached to, for the scope picker. */
export async function fetchScopeOptions(scopeType: ScopeType): Promise<ScopeOption[]> {
  if (scopeType === 'national') return []
  const supabase = createClient()
  switch (scopeType) {
    case 'region': {
      const { data } = await supabase.from('regions').select('id, name').order('name')
      return (data ?? []).map((r) => ({ value: r.id, label: r.name, within: { region: r.id } }))
    }
    case 'subregion': {
      const { data } = await supabase.from('subregions').select('id, name, region_id, regions(name)').order('name')
      return (data ?? []).map((r) => ({
        value: r.id,
        label: r.name,
        description: r.regions?.name ?? 'No region',
        within: { subregion: r.id, ...(r.region_id ? { region: r.region_id } : {}) },
      }))
    }
    case 'neighbor_net': {
      const { data } = await supabase.from('neighbor_nets').select('id, name, subregion_id, subregions(name, region_id)').order('name')
      return (data ?? []).map((r) => ({
        value: r.id,
        label: r.name,
        description: r.subregions?.name,
        within: {
          neighbor_net: r.id,
          subregion: r.subregion_id,
          ...(r.subregions?.region_id ? { region: r.subregions.region_id } : {}),
        },
      }))
    }
    case 'cabinet_department': {
      const { data } = await supabase.from('cabinet_departments').select('id, name').order('name')
      return (data ?? []).map((r) => ({ value: r.id, label: r.name, within: { cabinet_department: r.id } }))
    }
    case 'cabinet_team': {
      const { data } = await supabase.from('cabinet_teams').select('id, name, department_id, cabinet_departments(name)').order('name')
      return (data ?? []).map((r) => ({
        value: r.id,
        label: r.name,
        description: r.cabinet_departments?.name,
        within: { cabinet_team: r.id, cabinet_department: r.department_id },
      }))
    }
  }
}

/**
 * The areas the signed-in person may approve into: their own verified, current
 * roles' scopes. Super users may approve anywhere. The database re-checks this
 * on every approval; this only keeps the picker from offering places that would
 * be refused.
 */
export async function fetchMyApprovalScopes(): Promise<{ isSuper: boolean; scopes: { type: ScopeType; id: string }[] }> {
  const supabase = createClient()
  const { data: isSuper } = await supabase.rpc('has_my_permission', { p_permission: 'roles.assign_any' })
  if (isSuper) return { isSuper: true, scopes: [] }

  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { isSuper: false, scopes: [] }
  const { data: me } = await supabase.from('users').select('id').eq('auth_id', auth.user.id).maybeSingle()
  if (!me) return { isSuper: false, scopes: [] }

  const today = new Date().toISOString().slice(0, 10)
  const { data } = await supabase
    .from('role_assignments')
    .select('scope_id, role_types(scope_type)')
    .eq('user_id', me.id)
    .eq('verification_status', 'verified')
    .eq('is_active', true)
    .not('scope_id', 'is', null)
    .or(`end_date.is.null,end_date.gte.${today}`)
  return {
    isSuper: false,
    scopes: (data ?? []).flatMap((r) =>
      r.scope_id && r.role_types ? [{ type: r.role_types.scope_type as ScopeType, id: r.scope_id }] : []
    ),
  }
}

/**
 * A member asks for a role for themselves. The row is always saved as `pending`
 * (the database forces it), and an approver up the YM hierarchy decides. A role tied
 * to a place carries the place the member says they hold it in; the approver confirms
 * or corrects it. With none given, it is worked out from their NeighborNet at approval.
 */
export async function requestMyRole(
  roleTypeId: string,
  scopeId?: string | null,
): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = createClient()
    const { data: auth } = await supabase.auth.getUser()
    if (!auth.user) return { success: false, error: 'You are signed out. Sign in again.' }

    const { data: me, error: meError } = await supabase
      .from('users')
      .select('id')
      .eq('auth_id', auth.user.id)
      .maybeSingle()
    if (meError || !me) return { success: false, error: 'Could not find your profile. Try again.' }

    const { error } = await supabase.from('role_assignments').insert({
      user_id: me.id,
      role_type_id: roleTypeId,
      scope_id: scopeId ?? null,
      is_active: true,
      start_date: new Date().toISOString().slice(0, 10),
    })
    // Same role asked for twice on the same day: treat as already requested.
    if (error && error.code !== '23505') return { success: false, error: error.message }
    return { success: true }
  } catch {
    return { success: false, error: 'Network error. Please try again.' }
  }
}

/** The member's current area, to pre-fill the location of the role they request. */
export async function fetchMyAreaIds(): Promise<{ neighbor_net?: string; subregion?: string; region?: string }> {
  try {
    const supabase = createClient()
    const { data: auth } = await supabase.auth.getUser()
    if (!auth.user) return {}
    const { data: me } = await supabase.from('users').select('id').eq('auth_id', auth.user.id).maybeSingle()
    if (!me) return {}
    const { data: m } = await supabase
      .from('memberships')
      .select('neighbor_net_id, subregion_id, region_id, neighbor_nets(subregion_id, subregions(region_id)), subregions(region_id)')
      .eq('user_id', me.id)
      .eq('status', 'active')
      .is('left_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (!m) return {}
    const subregion = m.subregion_id ?? m.neighbor_nets?.subregion_id ?? undefined
    const region = m.region_id ?? m.subregions?.region_id ?? m.neighbor_nets?.subregions?.region_id ?? undefined
    return { neighbor_net: m.neighbor_net_id ?? undefined, subregion, region }
  } catch {
    return {}
  }
}

/** Who reviews each role: role type code -> the names of the roles that can approve it. */
export async function fetchApproverNames(): Promise<Record<string, string[]>> {
  try {
    const supabase = createClient()
    const [{ data: links }, { data: types }] = await Promise.all([
      supabase.from('role_type_approvers').select('role_type_code, approver_role_type_code'),
      supabase.from('role_types').select('code, name'),
    ])
    const names = new Map((types ?? []).map((t) => [t.code, t.name]))
    const out: Record<string, string[]> = {}
    for (const l of links ?? []) {
      const n = names.get(l.approver_role_type_code)
      if (n) (out[l.role_type_code] ??= []).push(n)
    }
    return out
  } catch {
    return {}
  }
}
