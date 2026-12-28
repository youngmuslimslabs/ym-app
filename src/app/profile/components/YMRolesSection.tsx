'use client'

import { useState, useEffect } from 'react'
import { PageSection } from '@/components/layout/page-header'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { StateMessage } from '@/components/ui/state-message'
import { TagChipSelector } from '@/components/tag-chip-selector'
import {
  CONTRIBUTION_TAGS,
  parseTags,
  tagsForDisplay,
  serializeTags,
  toggleTag,
} from './contribution-tags'
import {
  SearchableCombobox,
  type ComboboxOption,
  type ComboboxValue,
} from '@/components/searchable-combobox'
import { DateRangeInput } from '@/components/date-range-input'
import { DetailRow, DetailRows, TagsRow } from './DetailRows'
import { ExpandableCard, ExpandableCardList } from './ExpandableCard'
import { useProfileMode } from '@/contexts/ProfileModeContext'
import type { YMRoleEntry } from '@/contexts/OnboardingContext'
import { fetchAllUsersForSelection } from '@/lib/supabase/queries/users'
import { fetchRoleTypes } from '@/lib/supabase/queries/roles'
import { roleValid, roleSavable, roleSaveHint, isSystemRole, dateOrderError } from '@/lib/profile-completion'
import { useEntryEditing, type EntrySave } from './useEntryEditing'

function getRoleTitle(role: YMRoleEntry, roleOptions: ComboboxOption[]): string {
  if (role.roleTypeName) {
    return role.roleTypeName
  }
  if (role.roleTypeId) {
    const found = roleOptions.find(r => r.value === role.roleTypeId)
    return found?.label ?? role.roleTypeId
  }
  if (role.roleTypeCustom) {
    return role.roleTypeCustom
  }
  return 'New role'
}

function getRoleSubtitle(role: YMRoleEntry): string {
  const parts: string[] = []

  if (role.startMonth && role.startYear) {
    const startDate = new Date(role.startYear, role.startMonth - 1)
    const start = startDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })

    if (role.isCurrent) {
      parts.push(`${start} - Present`)
    } else if (role.endMonth && role.endYear) {
      const endDate = new Date(role.endYear, role.endMonth - 1)
      const end = endDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
      parts.push(`${start} - ${end}`)
    } else {
      parts.push(start)
    }
  }

  return parts.join(' • ')
}

interface YMRolesSectionProps {
  roles: YMRoleEntry[]
  onUpdateRole: (index: number, updates: Partial<YMRoleEntry>) => void
  onAddRole: () => void
  onRemoveRole: (index: number) => void
  /** When true, reveal the required-field error on any entry missing its role. */
  showErrors?: boolean
  /** With it, each entry has its own Save and Cancel, and saves on its own. */
  entrySave?: EntrySave<YMRoleEntry>
  onEditingChange?: (editing: boolean) => void
  /** True while an entry of a different section has changes that are not saved. */
  blocked?: boolean
}

export function YMRolesSection({
  roles,
  onUpdateRole,
  onAddRole,
  onRemoveRole,
  showErrors = false,
  entrySave,
  onEditingChange,
  blocked,
}: YMRolesSectionProps) {
  const { isEditable } = useProfileMode()
  const { setExpandedId, add, cardProps, hasDraft, addButtonId } = useEntryEditing({
    entries: roles,
    hasMainField: roleValid,
    canSave: roleSavable,
    entrySave,
    onEditingChange,
  blocked,
  })

  // When errors are revealed, open the first incomplete entry so the error is
  // visible (and, as entries get fixed, jump to the next one).
  useEffect(() => {
    if (!showErrors) return
    const firstInvalid = roles.find((r) => !roleValid(r))
    if (firstInvalid) setExpandedId(firstInvalid.id)
  }, [showErrors, roles, setExpandedId])

  const [optionsLoaded, setOptionsLoaded] = useState(!isEditable)
  const [roleOptions, setRoleOptions] = useState<ComboboxOption[]>([])
  const [amirOptions, setAmirOptions] = useState<ComboboxOption[]>([])

  // Only fetch dropdown options in edit mode — read-only uses pre-resolved names from the query
  useEffect(() => {
    if (!isEditable) return

    async function loadOptions() {
      const [rolesResult, usersResult] = await Promise.all([
        fetchRoleTypes(),
        fetchAllUsersForSelection(),
      ])
      if (rolesResult.data) {
        setRoleOptions(rolesResult.data.map(rt => ({ value: rt.id, label: rt.name })))
      }
      if (usersResult.data) {
        setAmirOptions(usersResult.data)
      }
      setOptionsLoaded(true)
    }
    loadOptions()
  }, [isEditable])

  const getRoleComboboxValue = (role: YMRoleEntry): ComboboxValue | undefined => {
    if (role.roleTypeId) {
      const option = roleOptions.find(r => r.value === role.roleTypeId)
      return { type: 'existing', value: role.roleTypeId, label: option?.label }
    }
    if (role.roleTypeCustom) {
      return { type: 'custom', value: role.roleTypeCustom }
    }
    return undefined
  }

  const getAmirComboboxValue = (role: YMRoleEntry): ComboboxValue | undefined => {
    if (role.amirUserId) {
      const option = amirOptions.find(a => a.value === role.amirUserId)
      return { type: 'existing', value: role.amirUserId, label: option?.label }
    }
    if (role.amirCustomName) {
      return { type: 'custom', value: role.amirCustomName }
    }
    return undefined
  }

  const handleRoleTypeChange = (index: number, value: ComboboxValue | undefined) => {
    if (!value) {
      onUpdateRole(index, { roleTypeId: undefined, roleTypeName: undefined, roleTypeCustom: undefined })
    } else if (value.type === 'existing') {
      onUpdateRole(index, { roleTypeId: value.value, roleTypeName: value.label, roleTypeCustom: undefined })
    } else {
      onUpdateRole(index, { roleTypeId: undefined, roleTypeName: undefined, roleTypeCustom: value.value })
    }
  }

  const handleAmirChange = (index: number, value: ComboboxValue | undefined) => {
    if (!value) {
      onUpdateRole(index, { amirUserId: undefined, amirCustomName: undefined })
    } else if (value.type === 'existing') {
      onUpdateRole(index, { amirUserId: value.value, amirCustomName: undefined })
    } else {
      onUpdateRole(index, { amirUserId: undefined, amirCustomName: value.value })
    }
  }

  const getAmirDisplay = (role: YMRoleEntry): string => {
    if (role.amirUserName) {
      return role.amirUserName
    }
    if (role.amirUserId) {
      const option = amirOptions.find(a => a.value === role.amirUserId)
      return option?.label || role.amirUserId
    }
    if (role.amirCustomName) {
      return role.amirCustomName
    }
    return '—'
  }

  // System roles (e.g. Event Admin) are admin-granted permissions, not YM
  // positions, so they are never shown (#74). They stay in `roles` so saves keep
  // them, and each visible role keeps its index into `roles` for removal.
  const visibleRoles = roles
    .map((role, index) => ({ role, index }))
    .filter(({ role }) => !isSystemRole(role))

  const emptyState = <StateMessage title="No roles added yet" />

  if (!optionsLoaded) {
    return (
      <PageSection title="YM roles" description="Your positions and responsibilities in the organization">
        <div className="space-y-3 border-y py-4" role="status" aria-label="Loading your roles">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-32" />
        </div>
      </PageSection>
    )
  }

  return (
    <ExpandableCardList
      title="YM roles"
      description={isEditable ? "Your positions and responsibilities in the organization" : "Positions and responsibilities in the organization"}
      addLabel={isEditable ? (visibleRoles.length ? "Add another role" : "Add a role") : undefined}
      addButtonId={addButtonId}
      onAdd={isEditable && !hasDraft ? () => add(onAddRole) : undefined}
      emptyState={!isEditable ? emptyState : undefined}
    >
      {visibleRoles.map(({ role, index }) => {
        const canEdit = isEditable
        // A member keeps one role or more: the last valid role has no Remove.
        const canRemove = visibleRoles.length > 1 || !roleValid(role)
        const { onRemoveSaved, ...cardRest } = cardProps(role)
        const card = { ...cardRest, ...(canRemove && onRemoveSaved ? { onRemoveSaved } : {}) }

        return (
        <ExpandableCard
          key={role.id}
          id={role.id}
          title={getRoleTitle(role, roleOptions)}
          subtitle={getRoleSubtitle(role)}
          badge={role.isCurrent ? 'Current' : undefined}
          status={canEdit && !isSystemRole(role) && !roleValid(role) ? 'Not filled in' : undefined}
          {...(canEdit && !isSystemRole(role) ? card : { headerId: card.headerId, isExpanded: card.isExpanded, onToggle: card.onToggle })}
          saveLabel="Save role"
          noun="role"
          saveHint={roleSaveHint(role)}
          onDelete={
            canEdit && !card.isNew && canRemove
              ? () => onRemoveRole(index)
              : undefined
          }
        >
          {canEdit ? (
            <div className="space-y-5">
              <div className="space-y-2">
                <Label>
                  Role <span className="text-destructive">*</span>
                </Label>
                <SearchableCombobox
                  options={roleOptions}
                  value={getRoleComboboxValue(role)}
                  onChange={(value) => handleRoleTypeChange(index, value)}
                  placeholder="Select or add a role"
                  searchPlaceholder="Search roles..."
                  allowCustom
                />
                {showErrors && !roleValid(role) && (
                  <p className="text-sm font-semibold text-destructive">Select a role to continue.</p>
                )}
              </div>

              <div className="space-y-2">
                <Label>Amir or manager</Label>
                <SearchableCombobox
                  options={amirOptions}
                  value={getAmirComboboxValue(role)}
                  onChange={(value) => handleAmirChange(index, value)}
                  placeholder="Select or add a person"
                  searchPlaceholder="Search people..."
                  allowCustom
                />
              </div>

              <div className="space-y-2">
                <Label>Date range</Label>
                <DateRangeInput
                  startMonth={role.startMonth}
                  startYear={role.startYear}
                  endMonth={role.endMonth}
                  endYear={role.endYear}
                  isCurrent={role.isCurrent}
                  onChange={(values) => onUpdateRole(index, values)}
                  currentLabel="I currently hold this role"
                  error={dateOrderError(role)}
                />
              </div>

              <div className="space-y-2">
                <Label>What did you focus on? (optional)</Label>
                <TagChipSelector
                  options={CONTRIBUTION_TAGS}
                  selected={parseTags(role.description)}
                  onToggle={(tag) =>
                    onUpdateRole(index, {
                      description: serializeTags(toggleTag(parseTags(role.description), tag)),
                    })
                  }
                  allowCustom
                />
              </div>
            </div>
          ) : (
            <DetailRows className="border-y-0">
              <DetailRow label="Amir or manager" value={getAmirDisplay(role)} />
              {role.description &&
                (tagsForDisplay(role.description) ? (
                  <TagsRow label="Focus" tags={tagsForDisplay(role.description)!} />
                ) : (
                  <DetailRow label="Description" value={role.description} />
                ))}
            </DetailRows>
          )}
        </ExpandableCard>
        )
      })}
    </ExpandableCardList>
  )
}
