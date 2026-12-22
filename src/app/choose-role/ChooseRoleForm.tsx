'use client'

import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Check, Loader2, MapPin, ShieldCheck, UserCheck } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { SearchableCombobox } from '@/components/searchable-combobox'
import type { ComboboxOption } from '@/components/searchable-combobox'
import { ScopePicker } from '@/components/roles/ScopePicker'
import { fetchRoleTypes } from '@/lib/supabase/queries/roles'
import type { RoleType } from '@/lib/supabase/queries/roles'
import { fetchApproverNames, fetchMyAreaIds, requestMyRole } from '@/lib/supabase/queries/roleRequests'
import type { ScopeType } from '@/lib/supabase/queries/roleRequests'
import { ROLE_PROMPT_SKIP_COOKIE } from '@/lib/role-prompt'
import { useAuth } from '@/contexts/AuthContext'

interface ChooseRoleFormProps {
  userId: string
  firstName: string | null
}

const LOCATION_NOUN: Record<string, string> = {
  region: 'region',
  subregion: 'subregion',
  neighbor_net: 'NeighborNet',
  cabinet_department: 'department',
  cabinet_team: 'team',
}

// Shown beside each role so people can tell similar titles apart.
const CATEGORY_LABEL: Record<string, string> = {
  ns: 'National',
  council: 'Region',
  regional: 'Region',
  subregional: 'Subregion',
  neighbor_net: 'NeighborNet',
  cabinet: 'Cabinet',
  cloud: 'Cloud',
}

export function ChooseRoleForm({ userId, firstName }: ChooseRoleFormProps) {
  const router = useRouter()
  const { signOut } = useAuth()
  const [roleTypes, setRoleTypes] = useState<RoleType[]>([])
  const [approvers, setApprovers] = useState<Record<string, string[]>>({})
  const [myArea, setMyArea] = useState<{ neighbor_net?: string; subregion?: string; region?: string }>({})
  const [loading, setLoading] = useState(true)
  const [roleTypeId, setRoleTypeId] = useState<string | undefined>()
  const [scopeId, setScopeId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false
    void Promise.all([fetchRoleTypes(), fetchApproverNames(), fetchMyAreaIds()]).then(([types, appr, area]) => {
      if (cancelled) return
      if (types.error || !types.data) toast.error('Could not load the roles. Refresh to try again.')
      else setRoleTypes(types.data)
      setApprovers(appr)
      setMyArea(area)
      setLoading(false)
    })
    return () => { cancelled = true }
  }, [])

  const options: ComboboxOption[] = useMemo(
    () =>
      roleTypes.map((rt) => ({
        value: rt.id,
        label: rt.name,
        description: CATEGORY_LABEL[rt.category],
      })),
    [roleTypes],
  )

  const selected = roleTypes.find((rt) => rt.id === roleTypeId)
  const scopeType = selected?.scope_type as ScopeType | undefined
  const needsLocation = !!scopeType && scopeType !== 'national'
  const reviewers = selected ? approvers[selected.code] : undefined

  const pickRole = (id: string | undefined) => {
    setRoleTypeId(id)
    const t = roleTypes.find((rt) => rt.id === id)?.scope_type
    // Start from where they already belong; they can change it.
    setScopeId(t === 'neighbor_net' || t === 'subregion' || t === 'region' ? (myArea[t] ?? null) : null)
  }

  const submit = async () => {
    if (!roleTypeId) return
    setSubmitting(true)
    const result = await requestMyRole(roleTypeId, needsLocation ? scopeId : null)
    if (!result.success) {
      setSubmitting(false)
      toast.error(result.error ?? 'Could not send your request.')
      return
    }
    toast.success('Request sent. Someone above you will review it.')
    router.replace('/home/')
    router.refresh()
  }

  const skip = () => {
    // Session cookie (no expiry): asked again after the next sign-in.
    document.cookie = `${ROLE_PROMPT_SKIP_COOKIE}=${userId}; path=/; SameSite=Lax`
    router.replace('/home/')
    router.refresh()
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-muted/30 px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-center gap-2 text-sm font-medium text-muted-foreground">
          <Image src="/favicon.ico" alt="" width={20} height={20} className="rounded" />
          Young Muslims
        </div>

        <div className="space-y-6 rounded-xl border bg-card p-6 shadow-sm sm:p-8">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight">
              {firstName ? `Welcome, ${firstName}` : 'Welcome'}
            </h1>
            <p className="text-sm text-muted-foreground">
              Which role do you hold in YM? Someone above you confirms it before it counts.
            </p>
          </div>

          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <Label>Your role</Label>
                <SearchableCombobox
                  options={options}
                  value={selected ? { type: 'existing', value: selected.id, label: selected.name } : undefined}
                  onChange={(v) => pickRole(v?.value)}
                  placeholder="Search or choose a role"
                  searchPlaceholder="Search roles…"
                  emptyMessage="No role found."
                />
              </div>

              {needsLocation && scopeType && (
                <div className="space-y-1.5 rounded-lg border bg-muted/30 p-4">
                  <Label className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                    Which {LOCATION_NOUN[scopeType]}?
                  </Label>
                  <ScopePicker key={roleTypeId} scopeType={scopeType} value={scopeId} onChange={setScopeId} />
                  <p className="text-xs text-muted-foreground">
                    Choose where you actually hold it. The person reviewing checks this.
                  </p>
                </div>
              )}

              {selected && (
                <div className="flex gap-3 rounded-lg bg-primary/5 p-4 text-sm">
                  <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div className="space-y-0.5">
                    <p className="font-medium">What happens next</p>
                    <p className="text-muted-foreground">
                      {reviewers?.length
                        ? `${reviewers.join(' or ')} reviews your request.`
                        : 'The YM super users review your request.'}{' '}
                      Until then it shows as awaiting approval on your profile.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Button
              onClick={submit}
              disabled={!roleTypeId || (needsLocation && !scopeId) || submitting}
              className="h-11 w-full"
            >
              {submitting ? <Loader2 className="animate-spin" /> : <Check />}
              Request this role
            </Button>
            <Button variant="ghost" onClick={skip} disabled={submitting} className="w-full text-muted-foreground">
              I don&apos;t hold a role right now
            </Button>
          </div>
        </div>

        <div className="space-y-2 text-center text-xs text-muted-foreground">
          <p className="flex items-center justify-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            Roles unlock access, so each one is verified by a person.
          </p>
          <button type="button" onClick={() => void signOut()} className="underline-offset-4 hover:underline">
            Not you? Sign out
          </button>
        </div>
      </div>
    </div>
  )
}
