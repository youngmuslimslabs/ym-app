'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { UserPlus } from 'lucide-react'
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
  DialogTrigger,
} from '@/components/ui/dialog'
import { ResponsiveSelect } from '@/components/responsive-select'
import { SearchableCombobox } from '@/components/searchable-combobox'
import type { ComboboxOption } from '@/components/searchable-combobox'
import { ScopePicker } from '@/components/roles/ScopePicker'
import { fetchAllUsersForSelection } from '@/lib/supabase/queries/users'
import { notifyRoleRequestsChanged } from '@/lib/role-requests-events'
import { assignRole } from '@/lib/supabase/queries/roleRequests'
import type { ScopeType } from '@/lib/supabase/queries/roleRequests'
import type { RoleType } from '@/lib/supabase/queries/roles'

interface AssignRoleDialogProps {
  roleTypes: RoleType[]
}

/** Super-user tool: give someone a role directly (already verified). */
export function AssignRoleDialog({ roleTypes }: AssignRoleDialogProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [people, setPeople] = useState<ComboboxOption[]>([])
  const [userId, setUserId] = useState<string | null>(null)
  const [roleTypeId, setRoleTypeId] = useState('')
  const [scopeId, setScopeId] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [holders, setHolders] = useState<string[] | null>(null)

  // Load the people list only once the dialog is opened.
  useEffect(() => {
    if (!open || people.length > 0) return
    let cancelled = false
    void fetchAllUsersForSelection().then(({ data, error }) => {
      if (cancelled) return
      if (error || !data) {
        toast.error('Could not load people')
        return
      }
      setPeople(data)
    })
    return () => {
      cancelled = true
    }
  }, [open, people.length])

  const selectedType = roleTypes.find((t) => t.id === roleTypeId)
  const scopeType = (selectedType?.scope_type ?? 'national') as ScopeType

  function reset() {
    setUserId(null)
    setRoleTypeId('')
    setScopeId(null)
    setNote('')
    setHolders(null)
  }

  async function submit(replaceHolder: boolean) {
    if (!userId || !roleTypeId) {
      toast.error('Choose a person and a role')
      return
    }
    if (scopeType !== 'national' && !scopeId) {
      toast.error('Choose where this role applies')
      return
    }
    setSaving(true)
    const result = await assignRole({ userId, roleTypeId, scopeId, note, replaceHolder })
    setSaving(false)
    if (result.code === 'slot_full') {
      setHolders((result.holders ?? []).map((h) => h.name || 'Current holder'))
      return
    }
    if (!result.success) {
      toast.error(result.error ?? 'Could not assign the role')
      return
    }
    toast.success('Role assigned')
    notifyRoleRequestsChanged()
    setOpen(false)
    reset()
    router.refresh()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) reset()
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <UserPlus /> Assign role
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Assign a role</DialogTitle>
          <DialogDescription>The role is verified immediately and recorded in the audit log.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Person</Label>
            <SearchableCombobox
              options={people}
              value={userId ? { type: 'existing', value: userId, label: people.find((p) => p.value === userId)?.label } : undefined}
              onChange={(v) => setUserId(v?.value ?? null)}
              placeholder={people.length === 0 ? 'Loading…' : 'Select a person'}
              searchPlaceholder="Search by name, place or email…"
              emptyMessage="No one found."
            />
          </div>
          <div className="space-y-2">
            <Label>Role</Label>
            <ResponsiveSelect
              options={roleTypes.map((t) => ({ value: t.id, label: t.name }))}
              value={roleTypeId}
              onValueChange={(v) => {
                setRoleTypeId(v)
                setScopeId(null)
                setHolders(null)
              }}
              placeholder="Select a role"
            />
          </div>
          {roleTypeId && (
            <div className="space-y-2">
              <Label>Applies to</Label>
              <ScopePicker scopeType={scopeType} value={scopeId} onChange={(v) => { setScopeId(v); setHolders(null) }} />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="assign-note">Note (optional)</Label>
            <Textarea id="assign-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
          </div>

          {holders && (
            <div className="rounded-lg border border-warning/20 bg-warning/15 p-4 text-sm">
              This role is already held by <span className="font-medium">{holders.join(', ')}</span>. Replacing ends their
              term today and keeps their history.
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
            Cancel
          </Button>
          {holders ? (
            <Button variant="destructive" onClick={() => void submit(true)} disabled={saving}>
              {saving ? 'Saving…' : 'Replace and assign'}
            </Button>
          ) : (
            <Button onClick={() => void submit(false)} disabled={saving}>
              {saving ? 'Saving…' : 'Assign'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
