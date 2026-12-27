'use client'

import { useEffect, useState } from 'react'
import { SearchableCombobox } from '@/components/searchable-combobox'
import { fetchMyApprovalScopes, fetchScopeOptions } from '@/lib/supabase/queries/roleRequests'
import type { ScopeOption, ScopeType } from '@/lib/supabase/queries/roleRequests'

interface ScopePickerProps {
  scopeType: ScopeType
  value: string | null
  onChange: (scopeId: string | null) => void
  disabled?: boolean
  /** Approvers (not super users) are only offered the places they may approve into. */
  restrictToMine?: boolean
}

const SCOPE_NOUN: Record<ScopeType, string> = {
  national: 'national',
  region: 'region',
  subregion: 'subregion',
  neighbor_net: 'NeighborNet',
  cabinet_department: 'department',
  cabinet_team: 'team',
}

/** Picks the place (region, NeighborNet, department, team…) a role applies to. */
export function ScopePicker({ scopeType, value, onChange, disabled, restrictToMine }: ScopePickerProps) {
  const [options, setOptions] = useState<ScopeOption[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (scopeType === 'national') return
    let cancelled = false
    setLoading(true)
    void Promise.all([
      fetchScopeOptions(scopeType),
      restrictToMine ? fetchMyApprovalScopes() : Promise.resolve(null),
    ]).then(([opts, mine]) => {
      if (cancelled) return
      setOptions(
        mine && !mine.isSuper
          ? opts.filter((o) => mine.scopes.some((sc) => o.within[sc.type] === sc.id))
          : opts
      )
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [scopeType, restrictToMine])

  if (scopeType === 'national') {
    return <p className="text-sm text-muted-foreground">This role applies nationally.</p>
  }

  const noun = SCOPE_NOUN[scopeType]
  if (!loading && options.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {restrictToMine ? `None of the ${noun}s are within the areas you approve for.` : `No ${noun}s found.`}
      </p>
    )
  }
  return (
    <SearchableCombobox
      options={options}
      value={value ? { type: 'existing', value, label: options.find((o) => o.value === value)?.label } : undefined}
      onChange={(v) => onChange(v?.value ?? null)}
      placeholder={loading ? 'Loading…' : `Select a ${noun}`}
      searchPlaceholder={`Search ${noun}s…`}
      emptyMessage={`No ${noun} found.`}
      disabled={disabled || loading}
    />
  )
}
