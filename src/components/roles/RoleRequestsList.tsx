'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Check, CheckCheck, Loader2, MapPin, Pencil, Search, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RoleReviewDialog } from '@/components/roles/RoleReviewDialog'
import type { ReviewMode } from '@/components/roles/RoleReviewDialog'
import { notifyRoleRequestsChanged } from '@/lib/role-requests-events'
import { initials, relativeDay } from '@/lib/relative-time'
import { verifyRole } from '@/lib/supabase/queries/roleRequests'
import type { RoleRequest } from '@/lib/supabase/queries/roleRequests'
import type { RoleType } from '@/lib/supabase/queries/roles'

interface RoleRequestsListProps {
  requests: RoleRequest[]
  roleTypes: RoleType[]
}

export function RoleRequestsList({ requests, roleTypes }: RoleRequestsListProps) {
  const router = useRouter()
  const [active, setActive] = useState<{ request: RoleRequest; mode: ReviewMode } | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return requests
    return requests.filter((r) =>
      [r.first_name, r.last_name, r.email, r.role_type_name, r.role_type_custom, r.scope_label]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q),
    )
  }, [requests, query])

  async function quickApprove(request: RoleRequest) {
    setBusyId(request.assignment_id)
    const result = await verifyRole({ request })
    setBusyId(null)
    if (!result.success) {
      toast.error(result.error ?? 'Could not approve')
      if (result.code !== 'stale_request') return
    } else {
      toast.success('Role approved')
    }
    notifyRoleRequestsChanged()
    router.refresh()
  }

  if (requests.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-6 py-14 text-center">
        <div className="rounded-full bg-muted/50 p-4">
          <CheckCheck className="h-5 w-5 text-muted-foreground" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium">You&apos;re all caught up</p>
          <p className="text-sm text-muted-foreground">No role requests to review right now.</p>
        </div>
      </div>
    )
  }

  return (
    <>
      {requests.length > 4 && (
        <div className="relative mb-4 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, role or place"
            className="pl-9"
          />
        </div>
      )}

      {shown.length === 0 ? (
        <p className="rounded-xl border bg-card p-6 py-10 text-center text-sm text-muted-foreground">
          No requests match &ldquo;{query}&rdquo;.
        </p>
      ) : (
        <ul className="space-y-3">
          {shown.map((r) => {
            const name = [r.first_name, r.last_name].filter(Boolean).join(' ') || r.email
            const roleName = r.role_type_name ?? r.role_type_custom ?? '—'
            // A typed-in role has no type to approve as; it must be mapped first.
            const needsMapping = !r.role_type_id
            const busy = busyId === r.assignment_id
            return (
              <li
                key={r.assignment_id}
                className="flex flex-col gap-4 rounded-xl border bg-card p-5 transition-colors duration-200 hover:border-primary/30 md:flex-row md:items-center md:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                    {initials(name)}
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <div>
                      <p className="truncate text-sm font-semibold">{name}</p>
                      <p className="truncate text-xs text-muted-foreground">{r.email}</p>
                      <p className="text-xs text-muted-foreground">Requested {relativeDay(r.requested_at)}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="info">{roleName}</Badge>
                      {r.scope_label && (
                        <Badge variant="outline" className="gap-1 font-medium">
                          <MapPin className="h-3 w-3" />
                          {r.scope_label}
                        </Badge>
                      )}
                      {r.needs_scope && <Badge variant="warning">Needs location</Badge>}
                      {needsMapping && <Badge variant="warning">Custom role</Badge>}
                    </div>
                  </div>
                </div>

                <div className="flex w-full shrink-0 gap-2 md:w-auto md:justify-end">
                  <Button
                    size="sm"
                    className="flex-1 md:flex-none"
                    disabled={busy}
                    onClick={() => (r.needs_scope || needsMapping ? setActive({ request: r, mode: 'adjust' }) : void quickApprove(r))}
                  >
                    {busy ? <Loader2 className="animate-spin" /> : <Check />} Approve
                  </Button>
                  <Button size="sm" variant="outline" className="flex-1 md:flex-none" onClick={() => setActive({ request: r, mode: 'adjust' })}>
                    <Pencil /> Change
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="flex-1 text-destructive hover:bg-destructive/10 hover:text-destructive md:flex-none"
                    onClick={() => setActive({ request: r, mode: 'reject' })}
                  >
                    <X /> Decline
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <RoleReviewDialog
        request={active?.request ?? null}
        mode={active?.mode ?? 'approve'}
        roleTypes={roleTypes}
        onClose={() => setActive(null)}
        onDone={() => {
          setActive(null)
          notifyRoleRequestsChanged()
          router.refresh()
        }}
      />
    </>
  )
}
