'use client'

import { useEffect, useState } from 'react'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { StateMessage } from '@/components/ui/state-message'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  SearchableCombobox,
  type ComboboxOption,
  type ComboboxValue,
} from '@/components/searchable-combobox'
import { DetailRow, DetailRows } from './DetailRows'
import { ExpandableCard, ExpandableCardList } from './ExpandableCard'
import { useProfileMode } from '@/contexts/ProfileModeContext'
import { educationHasSchool } from '@/lib/profile-completion'
import { useEntryEditing, type EntrySave } from './useEntryEditing'
import type { EducationEntry } from '@/contexts/OnboardingContext'

// The universities list (~230 KB) is only needed to edit, so it's loaded on
// demand rather than bundled into every read-only /people/[id] view. Converted
// once per session and shared across mounts.
let universitiesCache: ComboboxOption[] | null = null

function useUniversityOptions(enabled: boolean): ComboboxOption[] {
  const [options, setOptions] = useState<ComboboxOption[]>(() => universitiesCache ?? [])

  useEffect(() => {
    if (!enabled || universitiesCache) return
    let cancelled = false
    void import('@/data/us-universities.json').then((mod) => {
      universitiesCache = (mod.default as string[]).map((name) => ({
        value: name.toLowerCase().replace(/\s+/g, '-'),
        label: name,
      }))
      if (!cancelled) setOptions(universitiesCache)
    })
    return () => {
      cancelled = true
    }
  }, [enabled])

  return options
}

// Degree types
const DEGREE_TYPES = [
  { value: 'associates', label: "Associate's" },
  { value: 'bachelors', label: "Bachelor's" },
  { value: 'masters', label: "Master's" },
  { value: 'phd', label: 'PhD' },
  { value: 'professional', label: 'Professional (JD, MD, etc.)' },
  { value: 'other', label: 'Other' },
]

// Generate graduation years
const currentYear = new Date().getFullYear()
const GRADUATION_YEARS = Array.from({ length: currentYear + 6 - 1980 }, (_, i) => ({
  value: (currentYear + 5 - i).toString(),
  label: (currentYear + 5 - i).toString(),
}))

function getEducationTitle(edu: EducationEntry): string {
  const school = edu.schoolName || edu.schoolCustom
  return school || 'New education'
}

function getEducationSubtitle(edu: EducationEntry): string {
  const parts: string[] = []

  if (edu.degreeType) {
    const degree = DEGREE_TYPES.find(d => d.value === edu.degreeType)
    if (degree) parts.push(degree.label)
  }

  if (edu.fieldOfStudy) {
    parts.push(edu.fieldOfStudy)
  }

  return parts.join(' • ')
}

function getEducationBadge(edu: EducationEntry): string | undefined {
  if (!edu.graduationYear || edu.graduationYear >= currentYear) {
    return 'Current'
  }
  return undefined
}

interface EducationSectionProps {
  education: EducationEntry[]
  onUpdateEducation: (index: number, updates: Partial<EducationEntry>) => void
  onAddEducation: () => void
  onRemoveEducation: (index: number) => void
  /** With it, each entry has its own Save and Cancel, and saves on its own. */
  entrySave?: EntrySave<EducationEntry>
  onEditingChange?: (editing: boolean) => void
  /** True while an entry of a different section has changes that are not saved. */
  blocked?: boolean
}

export function EducationSection({
  education,
  onUpdateEducation,
  onAddEducation,
  onRemoveEducation,
  entrySave,
  onEditingChange,
  blocked,
}: EducationSectionProps) {
  const { isEditable } = useProfileMode()
  const { add, cardProps, hasDraft, addButtonId } = useEntryEditing({
    entries: education,
    hasMainField: educationHasSchool,
    entrySave,
    onEditingChange,
  blocked,
  })
  const universities = useUniversityOptions(isEditable)

  const getSchoolValue = (edu: EducationEntry): ComboboxValue | undefined => {
    if (edu.schoolName) {
      const option = universities.find(u => u.label === edu.schoolName)
      if (option) {
        return { type: 'existing', value: option.value, label: edu.schoolName }
      }
      return { type: 'custom', value: edu.schoolName }
    }
    if (edu.schoolCustom) {
      return { type: 'custom', value: edu.schoolCustom }
    }
    return undefined
  }

  const handleSchoolChange = (index: number, value: ComboboxValue | undefined) => {
    if (!value) {
      onUpdateEducation(index, { schoolName: undefined, schoolCustom: undefined })
    } else if (value.type === 'existing') {
      onUpdateEducation(index, { schoolName: value.label, schoolCustom: undefined })
    } else {
      onUpdateEducation(index, { schoolName: undefined, schoolCustom: value.value })
    }
  }

  const getDegreeLabel = (degreeType: string): string => {
    const degree = DEGREE_TYPES.find(d => d.value === degreeType)
    return degree?.label ?? degreeType
  }

  const emptyState = <StateMessage title="No education added yet" />

  return (
    <ExpandableCardList
      title="Education"
      description={isEditable ? "Your educational background" : "Educational background"}
      addLabel={isEditable ? "Add education" : undefined}
      addButtonId={addButtonId}
      onAdd={isEditable && !hasDraft ? () => add(onAddEducation) : undefined}
      emptyState={!isEditable ? emptyState : undefined}
    >
      {education.map((edu, index) => {
        const card = cardProps(edu)
        return (
        <ExpandableCard
          key={edu.id}
          id={edu.id}
          title={getEducationTitle(edu)}
          subtitle={getEducationSubtitle(edu)}
          badge={educationHasSchool(edu) ? getEducationBadge(edu) : undefined}
          status={isEditable && !educationHasSchool(edu) ? 'Not filled in' : undefined}
          {...card}
          saveLabel="Save school"
          noun="school"
          saveHint={educationHasSchool(edu) ? null : 'Select a school to save.'}
          onDelete={isEditable && !card.isNew ? () => onRemoveEducation(index) : undefined}
        >
          {isEditable ? (
            <div className="space-y-5">
              <div className="space-y-2">
                <Label>School name</Label>
                <SearchableCombobox
                  options={universities}
                  value={getSchoolValue(edu)}
                  onChange={(value) => handleSchoolChange(index, value)}
                  placeholder="Search for your school"
                  searchPlaceholder="Type to search universities..."
                  allowCustom
                  maxDisplayed={50}
                />
              </div>

              <div className="space-y-2">
                <Label>Degree type</Label>
                <Select
                  value={edu.degreeType}
                  onValueChange={(value) => onUpdateEducation(index, { degreeType: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select degree type" />
                  </SelectTrigger>
                  <SelectContent>
                    {DEGREE_TYPES.map((type) => (
                      <SelectItem key={type.value} value={type.value}>
                        {type.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Field of study</Label>
                <Input
                  value={edu.fieldOfStudy ?? ''}
                  onChange={(e) => onUpdateEducation(index, { fieldOfStudy: e.target.value })}
                  placeholder="e.g., Computer Science, Business Administration"
                />
              </div>

              <div className="space-y-2">
                <Label>Graduation year (or expected)</Label>
                <Select
                  value={edu.graduationYear?.toString()}
                  onValueChange={(value) =>
                    onUpdateEducation(index, { graduationYear: parseInt(value, 10) })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select year" />
                  </SelectTrigger>
                  <SelectContent>
                    {GRADUATION_YEARS.map((year) => (
                      <SelectItem key={year.value} value={year.value}>
                        {year.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          ) : (
            <DetailRows className="border-y-0">
              <DetailRow label="Degree" value={edu.degreeType ? getDegreeLabel(edu.degreeType) : ''} />
              <DetailRow label="Field of study" value={edu.fieldOfStudy} />
              <DetailRow label="Graduation year" value={edu.graduationYear} />
            </DetailRows>
          )}
        </ExpandableCard>
        )
      })}
    </ExpandableCardList>
  )
}
