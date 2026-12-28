import { createClient } from '@/lib/supabase/server'
import { SYSTEM_ROLE_CATEGORY } from '@/lib/role-categories'

// The directory reads only these columns. `select('*')` sent each whole users
// row (phone, date of birth, onboarding state) from the database on each visit.
const USER_COLUMNS = 'id, first_name, last_name, email, avatar_url, skills, claimed_at'
const ROLE_COLUMNS = 'id, user_id, role_type_custom, role_types ( id, name, category )'
const MEMBERSHIP_COLUMNS =
  'user_id, joined_at, neighbor_nets ( id, name, subregions ( id, name, regions ( id, name ) ) ), subregions ( id, name, regions ( id, name ) )'

interface NamedRef {
  id: string
  name: string
}
type SubregionRef = NamedRef & { regions: NamedRef | null }
type NeighborNetRef = NamedRef & { subregions: SubregionRef | null }

export interface PersonListItem {
  id: string
  firstName: string
  lastName: string
  email: string
  avatarUrl?: string
  region: { id: string; name: string } | null
  subregion: { id: string; name: string } | null
  neighborNet: { id: string; name: string } | null
  roles: { id: string; name: string; category: string }[]
  skills: string[]
  yearsInYM?: number
  isClaimed: boolean
}

export interface FilterOption {
  id: string
  name: string
}

export interface FilterCategories {
  regions: FilterOption[]
  subregions: FilterOption[]
  neighborNets: FilterOption[]
  roles: FilterOption[]
  skills: FilterOption[]
}

interface UserRow {
  id: string
  first_name: string | null
  last_name: string | null
  email: string
  avatar_url: string | null
  skills: string[] | null
  claimed_at: string | null
}
interface MembershipRow {
  user_id: string
  joined_at: string | null
  neighbor_nets: unknown
  subregions: unknown
}
interface RoleAssignmentRow {
  id: string
  user_id: string
  role_type_custom: string | null
  role_types: unknown
}
function toPersonListItem(
  user: UserRow,
  userMembership: MembershipRow | undefined,
  userRoles: RoleAssignmentRow[],
): PersonListItem {
  // Extract geographic info from membership
  const nn = userMembership?.neighbor_nets as NeighborNetRef | null | undefined

  const neighborNet = nn ? { id: nn.id, name: nn.name } : null
  // A member whose NeighborNet wasn't listed at onboarding is placed at the
  // subregion directly — fall back to that so they still show a location.
  const sr = nn?.subregions ?? (userMembership?.subregions as SubregionRef | null | undefined)
  const subregion = sr ? { id: sr.id, name: sr.name } : null
  const region = sr?.regions ? { id: sr.regions.id, name: sr.regions.name } : null

  // Calculate years in YM
  let yearsInYM: number | undefined
  if (userMembership?.joined_at) {
    const joinedYear = new Date(userMembership.joined_at).getFullYear()
    yearsInYM = new Date().getFullYear() - joinedYear
  }

  // Map roles. System roles (Event Admin) are permissions, not positions,
  // so they never show on cards, in the table or in search (#74).
  const roles = userRoles
    .map((ra) => {
      const roleType = ra.role_types as (NamedRef & { category: string | null }) | null
      return {
        id: roleType?.id || ra.id,
        name: roleType?.name || ra.role_type_custom || 'Unknown Role',
        category: roleType?.category || 'other',
      }
    })
    .filter((r) => r.category !== SYSTEM_ROLE_CATEGORY)

  return {
    id: user.id,
    firstName: user.first_name || '',
    lastName: user.last_name || '',
    email: user.email,
    avatarUrl: user.avatar_url || undefined,
    region,
    subregion,
    neighborNet,
    roles,
    skills: user.skills || [],
    yearsInYM,
    isClaimed: user.claimed_at !== null,
  }
}

/**
 * Page through a Supabase query with .range() so results aren't silently capped
 * at ~1000 rows (PostgREST db-max-rows). Returns everything fetched plus the
 * first error encountered (if any).
 *
 * `pagesAtOnce` pages load at the same time. Set it to the number of pages the
 * table usually has, so a full read is one round trip. A larger table only adds
 * a round trip. A request for a page after the last row returns no rows. The
 * query must have a stable order (for example by `id`).
 */
async function fetchAllPaged<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  pagesAtOnce = 1,
): Promise<{ data: T[]; error: string | null }> {
  const PAGE = 1000
  const all: T[] = []
  for (let from = 0; ; from += PAGE * pagesAtOnce) {
    const batch = await Promise.all(
      Array.from({ length: pagesAtOnce }, (_, i) => page(from + i * PAGE, from + (i + 1) * PAGE - 1)),
    )
    for (const { data, error } of batch) {
      if (error) return { data: all, error: error.message }
      all.push(...(data ?? []))
      if (!data || data.length < PAGE) return { data: all, error: null }
    }
  }
}

/**
 * Fetch all people for the directory with their roles and geographic info
 */
export async function fetchPeopleForDirectory(): Promise<PersonListItem[]> {
  const supabase = await createClient()

  // Users, roles and memberships do not depend on each other, so they load at
  // the same time. Each is paged, so the directory isn't silently truncated at
  // 1000 members. We do not filter roles and memberships by user id: with 1800+
  // ids the request URL is too long, and the directory needs every row anyway.
  // `id` in the order keeps the pages stable when `claimed_at` is the same.
  // The directory has between 1000 and 2000 members, so two pages at one time
  // read all of them in one round trip. An exact count to find the number of
  // pages was measured: it costs more than the second request.
  const [
    { data: users, error: usersError },
    { data: roleAssignments, error: rolesError },
    { data: memberships, error: membershipsError },
  ] = await Promise.all([
    fetchAllPaged((from, to) =>
      supabase
        .from('users')
        .select(USER_COLUMNS)
        .order('claimed_at', { ascending: false, nullsFirst: false })
        .order('id')
        .range(from, to),
      2,
    ),
    fetchAllPaged((from, to) =>
      supabase
        .from('role_assignments')
        .select(ROLE_COLUMNS)
        .eq('is_active', true)
        // Oldest first, so the first role of a member stays the one shown.
        .order('created_at')
        .order('id')
        .range(from, to),
    ),
    fetchAllPaged((from, to) =>
      supabase
        .from('memberships')
        .select(MEMBERSHIP_COLUMNS)
        .eq('status', 'active')
        .order('id')
        .range(from, to),
    ),
  ])

  // A failed load is not an empty directory. Throw, so the error page with
  // "Try again" shows and not the "no people" message.
  if (usersError) {
    console.error('Error fetching users:', usersError)
    throw new Error(`The people directory did not load: ${usersError}`)
  }

  if (users.length === 0) {
    return []
  }

  if (rolesError) {
    console.error('Error fetching role assignments:', rolesError)
  }
  if (membershipsError) {
    console.error('Error fetching memberships:', membershipsError)
  }

  return joinPeople(
    users,
    memberships as unknown as MembershipRow[],
    roleAssignments as unknown as RoleAssignmentRow[],
  )
}

function joinPeople(
  users: UserRow[],
  memberships: MembershipRow[],
  roleAssignments: RoleAssignmentRow[],
): PersonListItem[] {
  // Index by user, so the join is one pass and not a scan for each member.
  // The first membership of a user wins, as before.
  const membershipByUser = new Map<string, MembershipRow>()
  for (const m of memberships) {
    if (!membershipByUser.has(m.user_id)) membershipByUser.set(m.user_id, m)
  }
  const rolesByUser = new Map<string, RoleAssignmentRow[]>()
  for (const ra of roleAssignments) {
    const list = rolesByUser.get(ra.user_id)
    if (list) list.push(ra)
    else rolesByUser.set(ra.user_id, [ra])
  }

  return users.map((user) =>
    toPersonListItem(user, membershipByUser.get(user.id), rolesByUser.get(user.id) ?? []),
  )
}

/**
 * The first members of the directory, in the same order as
 * `fetchPeopleForDirectory`, so the People page can show them before the full
 * directory arrives. Two small steps: the members, then their roles and
 * memberships. One query with the three tables joined was measured: it is as
 * slow as a read of 1000 members.
 */
export async function fetchPeopleFirstPage(count: number): Promise<PersonListItem[]> {
  const supabase = await createClient()

  const { data: users, error } = await supabase
    .from('users')
    .select(USER_COLUMNS)
    .order('claimed_at', { ascending: false, nullsFirst: false })
    .order('id')
    .range(0, count - 1)

  if (error) {
    console.error('Error fetching the first people:', error)
    throw new Error(`The people directory did not load: ${error.message}`)
  }
  if (!users || users.length === 0) return []

  const ids = users.map((u) => u.id)
  const [rolesRes, membershipsRes] = await Promise.all([
    supabase
      .from('role_assignments')
      .select(ROLE_COLUMNS)
      .in('user_id', ids)
      .eq('is_active', true)
      .order('created_at')
      .order('id'),
    supabase
      .from('memberships')
      .select(MEMBERSHIP_COLUMNS)
      .in('user_id', ids)
      .eq('status', 'active')
      .order('id'),
  ])
  if (rolesRes.error) console.error('Error fetching role assignments:', rolesRes.error)
  if (membershipsRes.error) console.error('Error fetching memberships:', membershipsRes.error)

  return joinPeople(
    users,
    (membershipsRes.data ?? []) as unknown as MembershipRow[],
    (rolesRes.data ?? []) as unknown as RoleAssignmentRow[],
  )
}

/**
 * Fetch filter options from database
 */
export async function fetchFilterCategories(): Promise<FilterCategories> {
  const supabase = await createClient()

  const [regionsRes, subregionsRes, neighborNetsRes, roleTypesRes, usersSkillsRes] = await Promise.all([
    supabase.from('regions').select('id, name').eq('is_active', true).order('name'),
    supabase.from('subregions').select('id, name').eq('is_active', true).order('name'),
    supabase.from('neighbor_nets').select('id, name').eq('is_active', true).order('name'),
    supabase.from('role_types').select('id, name').neq('category', SYSTEM_ROLE_CATEGORY).order('sort_order'),
    // Paged so the skills facet reflects every member, not just the first 1000.
    fetchAllPaged((from, to) =>
      supabase
        .from('users')
        .select('skills')
        .not('onboarding_completed_at', 'is', null)
        .order('id')
        .range(from, to),
    ),
  ])

  // Log any errors from filter queries
  if (regionsRes.error) console.error('Error fetching regions:', regionsRes.error)
  if (subregionsRes.error) console.error('Error fetching subregions:', subregionsRes.error)
  if (neighborNetsRes.error) console.error('Error fetching neighbor_nets:', neighborNetsRes.error)
  if (roleTypesRes.error) console.error('Error fetching role_types:', roleTypesRes.error)
  if (usersSkillsRes.error) console.error('Error fetching user skills:', usersSkillsRes.error)

  // Build unique skills list
  const skillSet = new Set<string>()
  usersSkillsRes.data?.forEach((u) => {
    u.skills?.forEach((skill) => skillSet.add(skill))
  })
  const skills = Array.from(skillSet)
    .sort()
    .map((s) => ({ id: s.toLowerCase().replace(/\s+/g, '-'), name: s }))

  return {
    regions: regionsRes.data || [],
    subregions: subregionsRes.data || [],
    neighborNets: neighborNetsRes.data || [],
    roles: roleTypesRes.data || [],
    skills,
  }
}
