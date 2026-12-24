'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { MapPin } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ResponsiveSelect } from '@/components/responsive-select'
import { ScopePicker } from '@/components/roles/ScopePicker'
import { initials } from '@/lib/relative-time'
import { rejectRole, verifyRole } from '@/lib/supabase/queries/roleRequests'
import type { RoleRequest, ScopeType } from '@/lib/supabase/queries/roleRequests'
import type { RoleType } from '@/lib/supabase/queries/roles'

export type ReviewMode = 'approve' | 'adjust' | 'reject'

interface RoleReviewDialogProps {
  request: RoleRequest | null
  mode: ReviewMode
  roleTypes: RoleType[]
  onClose: () => void
  onDone: () => void
}

const TITLES: Record<ReviewMode, string> = {
  approve: 'Approve role',
  adjust: 'Review and change',
  reject: 'Decline role',
}

export function RoleReviewDialog({ request, mode, roleTypes, onClose, onDone }: RoleReviewDialogProps) {
  const [roleTypeId, setRoleTypeId] = useState<string>('')
  const [scopeId, setScopeId] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  // Reset the form whenever a different request is opened.
  const requestId = request?.assignment_id
  const initialTypeId = request?.role_type_id ?? ''
  const initialScopeId = request?.scope_id ?? null
  useEffect(() => {
    setRoleTypeId(initialTypeId)
    setScopeId(initialScopeId)
    setNote('')
    setSaving(false)
  }, [requestId, mode, initialTypeId, initialScopeId])

  if (!request) return null

  const selectedType = roleTypes.find((t) => t.id === roleTypeId)
  const effectiveScopeType = (selectedType?.scope_type ?? request.scope_type ?? 'national') as ScopeType
  const typeChanged = roleTypeId !== '' && roleTypeId !== request.role_type_id
  // Scope must be chosen when it could not be derived, or when the type changed.
  const needsScopeInput = mode !== 'reject' && effectiveScopeType !== 'national' && (request.needs_scope || typeChanged || mode === 'adjust')
  const personName = [request.first_name, request.last_name].filter(Boolean).join(' ') || request.email
  const claimed = request.role_type_name ?? request.role_type_custom ?? 'a role'

  async function submit() {
    if (!request) return
    if (mode === 'reject' && !note.trim()) {
      toast.error('Add a short reason so the member knows why')
      return
    }
    if (mode !== 'reject' && !roleTypeId) {
      toast.error('Choose a role type first')
      return
    }
    if (needsScopeInput && !scopeId) {
      toast.error('Choose where this role applies')
      return
    }
    toast.dismiss()
    setSaving(true)
    const result =
      mode === 'reject'
        ? await rejectRole(request, note.trim())
        : await verifyRole({
            request,
            scopeId: needsScopeInput ? scopeId : null,
            note: note.trim() || undefined,
            newRoleTypeId: typeChanged ? roleTypeId : null,
          })
    setSaving(false)
    if (!result.success) {
      toast.error(result.error ?? 'Something went wrong')
      if (result.code === 'stale_request') onDone()
      return
    }
    toast.success(mode === 'reject' ? 'Role declined' : 'Role approved')
    onDone()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{TITLES[mode]}</DialogTitle>
          <DialogDescription>
            {mode === 'reject'
              ? 'The member sees your reason and can ask for a different role.'
              : 'Check that this person holds the role in this place before you confirm.'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-3 rounded-lg border bg-muted/30 p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
            {initials(personName)}
          </div>
          <div className="min-w-0 space-y-1">
            <p className="truncate text-sm font-medium">{personName}</p>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="info">{claimed}</Badge>
              {request.scope_label && (
                <Badge variant="outline" className="gap-1 font-medium">
                  <MapPin className="h-3 w-3" />
                  {request.scope_label}
                </Badge>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          {mode !== 'reject' && (mode === 'adjust' || !request.role_type_id) && (
            <div className="space-y-2">
              <Label>Role</Label>
              <ResponsiveSelect
                options={roleTypes.filter((t) => t.category !== 'system').map((t) => ({ value: t.id, label: t.name }))}
                value={roleTypeId}
                onValueChange={(v) => {
                  setRoleTypeId(v)
                  setScopeId(null)
                }}
                placeholder="Select a role"
              />
            </div>
          )}

          {needsScopeInput && (
            <div className="space-y-2">
              <Label>Applies to</Label>
              <ScopePicker scopeType={effectiveScopeType} value={scopeId} onChange={setScopeId} restrictToMine />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="role-note">{mode === 'reject' ? 'Reason' : 'Note (optional)'}</Label>
            <Textarea
              id="role-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={mode === 'reject' ? 'Why this role was not approved' : 'Anything the audit log should record'}
              rows={3}
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant={mode === 'reject' ? 'destructive' : 'default'}
            onClick={() => void submit()}
            disabled={saving}
          >
            {saving ? 'Saving…' : mode === 'reject' ? 'Decline' : 'Approve'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
