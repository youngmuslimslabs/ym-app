'use client'

import { useState, useEffect } from 'react'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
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
import type { YMProjectEntry } from '@/contexts/OnboardingContext'
import { fetchAllUsersForSelection } from '@/lib/supabase/queries/users'
import { projectValid, projectNeedsStart, projectHasType, projectSavable, projectSaveHint, dateOrderError } from '@/lib/profile-completion'
import { useEntryEditing, type EntrySave } from './useEntryEditing'

// Project types (can be expanded)
// Values MUST match the DB `valid_project_type` check constraint on
// public.user_projects. Custom types go to project_type_custom via the
// combobox's free-entry ("Add your own"), so no 'other' value here.
const PROJECT_TYPES: ComboboxOption[] = [
  { value: 'convention', label: 'Convention' },
  { value: 'retreat', label: 'Retreat' },
  { value: 'fundraiser', label: 'Fundraiser' },
  { value: 'workshop', label: 'Workshop' },
  { value: 'community-event', label: 'Community Event' },
  { value: 'training', label: 'Training' },
  { value: 'outreach', label: 'Outreach' },
  { value: 'social', label: 'Social' },
  { value: 'service', label: 'Service' },
  { value: 'sports', label: 'Sports' },
]

function getProjectTitle(project: YMProjectEntry): string {
  if (project.projectType) {
    const found = PROJECT_TYPES.find(p => p.value === project.projectType)
    return found?.label ?? project.projectType
  }
  if (project.projectTypeCustom) {
    return project.projectTypeCustom
  }
  return 'New project'
}

function getProjectSubtitle(project: YMProjectEntry): string {
  const parts: string[] = []

  if (project.role) {
    parts.push(project.role)
  }

  if (project.startMonth && project.startYear) {
    const startDate = new Date(project.startYear, project.startMonth - 1)
    const start = startDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })

    if (project.isCurrent) {
      parts.push(`${start} - Present`)
    } else if (project.endMonth && project.endYear) {
      const endDate = new Date(project.endYear, project.endMonth - 1)
      const end = endDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
      parts.push(`${start} - ${end}`)
    } else {
      parts.push(start)
    }
  }

  return parts.join(' • ')
}

interface YMProjectsSectionProps {
  projects: YMProjectEntry[]
  onUpdateProject: (index: number, updates: Partial<YMProjectEntry>) => void
  onAddProject: () => void
  onRemoveProject: (index: number) => void
  /** When true, reveal the required-field error on any entry missing its type. */
  showErrors?: boolean
  /** With it, each entry has its own Save and Cancel, and saves on its own. */
  entrySave?: EntrySave<YMProjectEntry>
  onEditingChange?: (editing: boolean) => void
  /** True while an entry of a different section has changes that are not saved. */
  blocked?: boolean
}

export function YMProjectsSection({
  projects,
  onUpdateProject,
  onAddProject,
  onRemoveProject,
  showErrors = false,
  entrySave,
  onEditingChange,
  blocked,
}: YMProjectsSectionProps) {
  const { isEditable } = useProfileMode()
  const { setExpandedId, add, cardProps, hasDraft, addButtonId } = useEntryEditing({
    entries: projects,
    hasMainField: projectHasType,
    canSave: projectSavable,
    entrySave,
    onEditingChange,
  blocked,
  })

  // When errors are revealed, open the first incomplete entry so the error shows.
  useEffect(() => {
    if (!showErrors) return
    const firstInvalid = projects.find((p) => !projectValid(p))
    if (firstInvalid) setExpandedId(firstInvalid.id)
  }, [showErrors, projects, setExpandedId])

  const [amirOptions, setAmirOptions] = useState<ComboboxOption[]>([])

  // Only fetch dropdown options in edit mode — read-only uses pre-resolved names from the query
  useEffect(() => {
    if (!isEditable) return

    async function loadAmirs() {
      const { data } = await fetchAllUsersForSelection()
      if (data) {
        setAmirOptions(data)
      }
    }
    loadAmirs()
  }, [isEditable])

  const getProjectComboboxValue = (project: YMProjectEntry): ComboboxValue | undefined => {
    if (project.projectType) {
      const option = PROJECT_TYPES.find(p => p.value === project.projectType)
      return { type: 'existing', value: project.projectType, label: option?.label }
    }
    if (project.projectTypeCustom) {
      return { type: 'custom', value: project.projectTypeCustom }
    }
    return undefined
  }

  const getAmirComboboxValue = (project: YMProjectEntry): ComboboxValue | undefined => {
    if (project.amirUserId) {
      const option = amirOptions.find(a => a.value === project.amirUserId)
      return { type: 'existing', value: project.amirUserId, label: option?.label }
    }
    if (project.amirCustomName) {
      return { type: 'custom', value: project.amirCustomName }
    }
    return undefined
  }

  const handleProjectTypeChange = (index: number, value: ComboboxValue | undefined) => {
    if (!value) {
      onUpdateProject(index, { projectType: undefined, projectTypeCustom: undefined })
    } else if (value.type === 'existing') {
      onUpdateProject(index, { projectType: value.value, projectTypeCustom: undefined })
    } else {
      onUpdateProject(index, { projectType: undefined, projectTypeCustom: value.value })
    }
  }

  const handleAmirChange = (index: number, value: ComboboxValue | undefined) => {
    if (!value) {
      onUpdateProject(index, { amirUserId: undefined, amirCustomName: undefined })
    } else if (value.type === 'existing') {
      onUpdateProject(index, { amirUserId: value.value, amirCustomName: undefined })
    } else {
      onUpdateProject(index, { amirUserId: undefined, amirCustomName: value.value })
    }
  }

  const getAmirDisplay = (project: YMProjectEntry): string => {
    if (project.amirUserName) {
      return project.amirUserName
    }
    if (project.amirUserId) {
      const option = amirOptions.find(a => a.value === project.amirUserId)
      return option?.label || project.amirUserId
    }
    if (project.amirCustomName) {
      return project.amirCustomName
    }
    return '—'
  }

  const emptyState = <StateMessage title="No projects added yet" />

  return (
    <ExpandableCardList
      title="YM projects"
      description={isEditable ? "Projects and initiatives you've contributed to" : "Projects and initiatives contributed to"}
      addLabel={isEditable ? (projects.length ? "Add another project" : "Add a project") : undefined}
      addButtonId={addButtonId}
      onAdd={isEditable && !hasDraft ? () => add(onAddProject) : undefined}
      emptyState={!isEditable ? emptyState : undefined}
    >
      {projects.map((project, index) => {
        const card = cardProps(project)
        return (
        <ExpandableCard
          key={project.id}
          id={project.id}
          title={getProjectTitle(project)}
          subtitle={getProjectSubtitle(project)}
          badge={project.isCurrent ? 'Current' : undefined}
          status={isEditable && !projectHasType(project) ? 'Not filled in' : undefined}
          {...card}
          saveLabel="Save project"
          noun="project"
          saveHint={projectSaveHint(project)}
          onDelete={isEditable && !card.isNew ? () => onRemoveProject(index) : undefined}
        >
          {isEditable ? (
            <div className="space-y-5">
            <div className="space-y-2">
              <Label>
                Project type <span className="text-destructive">*</span>
              </Label>
              <SearchableCombobox
                options={PROJECT_TYPES}
                value={getProjectComboboxValue(project)}
                onChange={(value) => handleProjectTypeChange(index, value)}
                placeholder="Select or add a project type"
                searchPlaceholder="Search project types..."
                allowCustom
              />
              {showErrors && !(project.projectType || project.projectTypeCustom) && (
                <p className="text-sm font-semibold text-destructive">Select a project type to continue.</p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Your role</Label>
              <Input
                value={project.role ?? ''}
                onChange={(e) => onUpdateProject(index, { role: e.target.value })}
                placeholder="e.g., Team Lead, Volunteer, Coordinator"
              />
            </div>

            <div className="space-y-2">
              <Label>Project lead or amir</Label>
              <SearchableCombobox
                options={amirOptions}
                value={getAmirComboboxValue(project)}
                onChange={(value) => handleAmirChange(index, value)}
                placeholder="Select or add a person"
                searchPlaceholder="Search people..."
                allowCustom
              />
            </div>

            <div className="space-y-2">
              <Label>
                Date range <span className="text-destructive">*</span>
              </Label>
              <DateRangeInput
                startMonth={project.startMonth}
                startYear={project.startYear}
                endMonth={project.endMonth}
                endYear={project.endYear}
                isCurrent={project.isCurrent}
                onChange={(values) => onUpdateProject(index, values)}
                currentLabel="This project is ongoing"
                error={dateOrderError(project) ?? (showErrors && projectNeedsStart(project) ? 'Add a start date to continue.' : null)}
              />
            </div>

            <div className="space-y-2">
              <Label>What did you focus on? (optional)</Label>
              <TagChipSelector
                options={CONTRIBUTION_TAGS}
                selected={parseTags(project.description)}
                onToggle={(tag) =>
                  onUpdateProject(index, {
                    description: serializeTags(toggleTag(parseTags(project.description), tag)),
                  })
                }
                allowCustom
              />
            </div>
          </div>
          ) : (
            <DetailRows className="border-y-0">
              <DetailRow label="Role" value={project.role} />
              <DetailRow label="Project lead" value={getAmirDisplay(project)} />
              {project.description &&
                (tagsForDisplay(project.description) ? (
                  <TagsRow label="Focus" tags={tagsForDisplay(project.description)!} />
                ) : (
                  <DetailRow label="Description" value={project.description} />
                ))}
            </DetailRows>
          )}
        </ExpandableCard>
        )
      })}
    </ExpandableCardList>
  )
}
