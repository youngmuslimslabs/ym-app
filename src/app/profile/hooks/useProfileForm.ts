'use client'

import { useState, useCallback, useMemo, useRef } from 'react'
import type {
  OnboardingData,
  YMRoleEntry,
  YMProjectEntry,
  EducationEntry,
} from '@/contexts/OnboardingContext'
import { saveProfile, type ProfileRevision } from '../services/profileService'
import { toUserMessage } from '@/lib/errors/userMessage'

export interface ProfileFormState extends OnboardingData {
  revision?: ProfileRevision
  // Google auth email (read-only)
  googleEmail?: string
  // Display name fields (read-only for viewing profiles)
  firstName?: string
  lastName?: string
  // Profile picture URL (from Google OAuth)
  avatarUrl?: string
}

export type EntryListKey = 'ymRoles' | 'ymProjects' | 'education'

interface UseProfileFormReturn {
  formData: ProfileFormState
  originalData: ProfileFormState
  hasChanges: boolean
  changeCount: number
  isSaving: boolean
  saveError: string | null
  updateField: <K extends keyof ProfileFormState>(key: K, value: ProfileFormState[K]) => void
  updateRole: (index: number, updates: Partial<YMRoleEntry>) => void
  addRole: () => void
  removeRole: (index: number) => void
  updateProject: (index: number, updates: Partial<YMProjectEntry>) => void
  addProject: () => void
  removeProject: (index: number) => void
  updateEducation: (index: number, updates: Partial<EducationEntry>) => void
  addEducation: () => void
  removeEducation: (index: number) => void
  toggleSkill: (skillId: string) => void
  /** Puts one entry back as it was saved, or removes it if it was never saved. */
  revertEntry: (list: EntryListKey, id: string) => void
  resetForm: () => void
  /** Entry actions commit only the selected list. Other fields stay dirty. */
  saveForm: (list?: EntryListKey, removalId?: string) => Promise<{ success: boolean; error?: string }>
  setInitialData: (data: ProfileFormState) => void
}

// Helper to create empty entries
function createEmptyRole(): YMRoleEntry {
  return { id: crypto.randomUUID(), isCurrent: false }
}

function createEmptyProject(): YMProjectEntry {
  return { id: crypto.randomUUID(), isCurrent: false }
}

function createEmptyEducation(): EducationEntry {
  return { id: crypto.randomUUID() }
}

// Deep comparison for change detection
function hasDeepChanges(original: ProfileFormState, current: ProfileFormState): boolean {
  return JSON.stringify(original) !== JSON.stringify(current)
}

function countChanges(original: ProfileFormState, current: ProfileFormState): number {
  let count = 0

  // Simple fields
  const simpleFields: (keyof ProfileFormState)[] = [
    'phoneNumber', 'personalEmail', 'ethnicity', 'dateOfBirth',
    'subregionId', 'neighborNetId', 'educationLevel'
  ]

  for (const field of simpleFields) {
    if (JSON.stringify(original[field]) !== JSON.stringify(current[field])) {
      count++
    }
  }

  // Array fields - count as single change per section if different
  if (JSON.stringify(original.ymRoles) !== JSON.stringify(current.ymRoles)) count++
  if (JSON.stringify(original.ymProjects) !== JSON.stringify(current.ymProjects)) count++
  if (JSON.stringify(original.education) !== JSON.stringify(current.education)) count++
  if (JSON.stringify(original.skills) !== JSON.stringify(current.skills)) count++

  return count
}

export function useProfileForm(initialData: ProfileFormState): UseProfileFormReturn {
  const [originalData, setOriginalData] = useState<ProfileFormState>(initialData)
  const [formData, setFormData] = useState<ProfileFormState>(initialData)
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const hasChanges = useMemo(
    () => hasDeepChanges(originalData, formData),
    [originalData, formData]
  )

  const changeCount = useMemo(
    () => countChanges(originalData, formData),
    [originalData, formData]
  )

  const updateField = useCallback(<K extends keyof ProfileFormState>(
    key: K,
    value: ProfileFormState[K]
  ) => {
    setFormData(prev => ({ ...prev, [key]: value }))
  }, [])

  // YM Roles
  const updateRole = useCallback((index: number, updates: Partial<YMRoleEntry>) => {
    setFormData(prev => ({
      ...prev,
      ymRoles: prev.ymRoles?.map((role, i) =>
        i === index ? { ...role, ...updates } : role
      ) ?? []
    }))
  }, [])

  const addRole = useCallback(() => {
    setFormData(prev => ({
      ...prev,
      ymRoles: [...(prev.ymRoles ?? []), createEmptyRole()]
    }))
  }, [])

  const removeRole = useCallback((index: number) => {
    setFormData(prev => ({
      ...prev,
      ymRoles: prev.ymRoles?.filter((_, i) => i !== index) ?? []
    }))
  }, [])

  // YM Projects
  const updateProject = useCallback((index: number, updates: Partial<YMProjectEntry>) => {
    setFormData(prev => ({
      ...prev,
      ymProjects: prev.ymProjects?.map((project, i) =>
        i === index ? { ...project, ...updates } : project
      ) ?? []
    }))
  }, [])

  const addProject = useCallback(() => {
    setFormData(prev => ({
      ...prev,
      ymProjects: [...(prev.ymProjects ?? []), createEmptyProject()]
    }))
  }, [])

  const removeProject = useCallback((index: number) => {
    setFormData(prev => ({
      ...prev,
      ymProjects: prev.ymProjects?.filter((_, i) => i !== index) ?? []
    }))
  }, [])

  // Education
  const updateEducation = useCallback((index: number, updates: Partial<EducationEntry>) => {
    setFormData(prev => ({
      ...prev,
      education: prev.education?.map((edu, i) =>
        i === index ? { ...edu, ...updates } : edu
      ) ?? []
    }))
  }, [])

  const addEducation = useCallback(() => {
    setFormData(prev => ({
      ...prev,
      education: [...(prev.education ?? []), createEmptyEducation()]
    }))
  }, [])

  const removeEducation = useCallback((index: number) => {
    setFormData(prev => ({
      ...prev,
      education: prev.education?.filter((_, i) => i !== index) ?? []
    }))
  }, [])

  // Skills
  const toggleSkill = useCallback((skillId: string) => {
    setFormData(prev => {
      const currentSkills = prev.skills ?? []
      const newSkills = currentSkills.includes(skillId)
        ? currentSkills.filter(id => id !== skillId)
        : [...currentSkills, skillId]
      return { ...prev, skills: newSkills }
    })
  }, [])

  const revertEntry = useCallback((list: EntryListKey, id: string) => {
    setFormData(prev => {
      const saved = ((originalData[list] ?? []) as { id: string }[]).find(e => e.id === id)
      const current = (prev[list] ?? []) as { id: string }[]
      return {
        ...prev,
        [list]: saved ? current.map(e => (e.id === id ? saved : e)) : current.filter(e => e.id !== id),
      }
    })
  }, [originalData])

  const resetForm = useCallback(() => {
    setFormData(originalData)
  }, [originalData])

  const setInitialData = useCallback((data: ProfileFormState) => {
    setOriginalData(data)
    setFormData(data)
  }, [])

  const pending = useRef(false)
  const saveForm = useCallback(async (list?: EntryListKey, removalId?: string) => {
    if (pending.current) return { success: false, error: 'A save is in progress.' }
    let data = list ? { ...originalData, [list]: formData[list] } : formData
    if (list && removalId) {
      const saved = originalData[list] ?? []
      if (!saved.some(row => row.id === removalId)) return { success: false, error: 'Unknown entry' }
      data = { ...originalData, [list]: saved.filter(row => row.id !== removalId) }
    }

    pending.current = true
    setIsSaving(true)
    setSaveError(null)
    try {
      const result = await saveProfile(data, originalData, removalId)
      if (!result.success) {
        setSaveError(toUserMessage(result.error, { action: 'save your profile' }))
        return result
      }

      setOriginalData({ ...data, revision: result.revision })
      // Keep edits made while the request was in flight, including drafts in
      // other sections. Only a confirmed removal changes the current values.
      setFormData(current => ({
        ...current,
        ...(list && removalId && { [list]: current[list]?.filter(row => row.id !== removalId) }),
        revision: result.revision,
      }))
      return { success: true }
    } finally {
      pending.current = false
      setIsSaving(false)
    }
  }, [formData, originalData])

  return {
    formData,
    originalData,
    hasChanges,
    changeCount,
    isSaving,
    saveError,
    updateField,
    updateRole,
    addRole,
    removeRole,
    updateProject,
    addProject,
    removeProject,
    updateEducation,
    addEducation,
    removeEducation,
    toggleSkill,
    revertEntry,
    resetForm,
    saveForm,
    setInitialData,
  }
}
