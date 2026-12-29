'use client'

import { useCallback, useRef, useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { usePostHog } from 'posthog-js/react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ListRow, RowList } from '@/components/ui/list-row'
import { StateMessage } from '@/components/ui/state-message'
import { PageHeader, PageSection } from '@/components/layout/page-header'
import { MemberAvatar } from '@/components/member-avatar'
import { useAuth } from '@/contexts/AuthContext'
import { useNavigationGuard } from '@/contexts/NavigationGuardContext'
import { FEEDBACK_URL } from '@/lib/feedback'
import { ProfileModeProvider } from '@/contexts/ProfileModeContext'
import { toUserMessage } from '@/lib/errors/userMessage'
import { profileSaveBlocker } from '@/lib/profile-completion'
import { useProfileForm, type EntryListKey, type ProfileFormState } from '@/app/profile/hooks/useProfileForm'
import { MIXED_SAVE, STALE_PROFILE } from '@/app/profile/services/profileService'
import { useProfileData } from '@/app/profile/hooks/useProfileData'
import { PersonalInfoSection } from '@/app/profile/components/PersonalInfoSection'
import { YMRolesSection } from '@/app/profile/components/YMRolesSection'
import { YMProjectsSection } from '@/app/profile/components/YMProjectsSection'
import { useMemberMenu } from '@/hooks/use-member-menu'
import { useIsMobile } from '@/hooks/use-mobile'
import { EducationSection } from '@/app/profile/components/EducationSection'
import { SkillsChipSelector } from '@/app/profile/components/SkillsChipSelector'
import { SaveButton } from '@/app/profile/components/SaveButton'
import { ProfilePageSkeleton } from '@/app/profile/components/ProfilePageSkeleton'
import {
  UnsavedChangesModal,
  useUnsavedChangesWarning,
} from '@/app/profile/components/UnsavedChangesModal'

function saveMessage(error?: string) {
  if (error === STALE_PROFILE) return 'Your profile changed. Copy your edits, then reload before saving.'
  if (error === MIXED_SAVE) return 'Save the open entry first. Then save your other changes.'
  return toUserMessage(error, { action: 'save your profile' })
}

// Empty initial state for form (will be populated from Supabase)
const EMPTY_PROFILE_DATA: ProfileFormState = {
  googleEmail: '',
  phoneNumber: '',
  personalEmail: '',
  ethnicity: '',
  dateOfBirth: undefined,
  subregionId: '',
  neighborNetId: '',
  ymRoles: [],
  ymProjects: [],
  educationLevel: undefined,
  education: [],
  skills: [],
}

export default function ProfilePage() {
  const router = useRouter()
  const posthog = usePostHog()
  const [showUnsavedModal, setShowUnsavedModal] = useState(false)
  const [pendingNavigation, setPendingNavigation] = useState<string | null>(null)
  const [isInitialized, setIsInitialized] = useState(false)
  const [showLogOut, setShowLogOut] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const { user, signOut } = useAuth()
  const isMobile = useIsMobile()
  // Only a phone shows the Manage group, so only a phone loads it.
  const menu = useMemberMenu(user?.id, isMobile)

  // Fetch profile data from Supabase
  const { profileData, isLoading, error } = useProfileData()

  const {
    formData,
    originalData,
    hasChanges,
    changeCount,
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
  } = useProfileForm(EMPTY_PROFILE_DATA)

  // An entry with no role, project type or school cannot be saved.
  const saveBlocker = profileSaveBlocker(formData, originalData)

  // Wrapper for saveForm that throws on error (for FloatingSaveBar error handling)
  // One save at a time, for the save bar, an entry Save and a Remove. Two saves
  // together can write a row again after it was removed.
  const entrySaving = useRef(false)

  const handleSave = async (list?: EntryListKey) => {
    if (entrySaving.current) throw new Error('A save is in progress. Try again.')
    entrySaving.current = true
    let result: Awaited<ReturnType<typeof saveForm>>
    try {
      result = await saveForm(list)
    } finally {
      entrySaving.current = false
    }
    if (!result.success) {
      try {
        posthog?.captureException(new Error(result.error ?? 'Profile save failed'), { context: 'profile_save' })
        posthog?.capture('profile_save_failed', { error: result.error ?? 'unknown' })
      } catch { /* observability */ }
      if (!list && (result.error === STALE_PROFILE || result.error === MIXED_SAVE)) {
        toast.error(saveMessage(result.error))
      }
      throw new Error(result.error ?? 'save_profile_failed')
    } else {
      try {
        posthog?.capture('profile_saved', { change_count: changeCount })
      } catch { /* observability */ }
    }
  }

  // A role, a project or a school saves from its own Save button. While one is
  // open, the floating save bar stays away, so there is one Save in view.
  const [openEditors, setOpenEditors] = useState({ roles: false, projects: false, education: false })
  const entryOpen = openEditors.roles || openEditors.projects || openEditors.education
  const onRolesEditing = useCallback((v: boolean) => setOpenEditors((p) => ({ ...p, roles: v })), [])
  const onProjectsEditing = useCallback((v: boolean) => setOpenEditors((p) => ({ ...p, projects: v })), [])
  const onEducationEditing = useCallback((v: boolean) => setOpenEditors((p) => ({ ...p, education: v })), [])

  const handleEntrySave = async (list: EntryListKey): Promise<boolean> => {
    if (entrySaving.current) {
      toast.error('A save is in progress. Try again.')
      return false
    }
    if (saveBlocker) {
      toast.error(saveBlocker)
      return false
    }
    try {
      await handleSave(list)
      toast.success('Saved')
      return true
    } catch (error) {
      toast.error(saveMessage(error instanceof Error ? error.message : undefined))
      return false
    }
  }

  // Remove on a saved entry: the member confirmed, so remove it and save at once.
  const handleEntryRemove = async (list: EntryListKey, id: string): Promise<boolean> => {
    if (entrySaving.current) {
      toast.error('A save is in progress. Try again.')
      return false
    }
    const next = { ...formData, [list]: ((formData[list] ?? []) as { id: string }[]).filter((e) => e.id !== id) }
    const blocker = profileSaveBlocker(next, originalData)
    if (blocker) {
      toast.error(blocker)
      return false
    }
    entrySaving.current = true
    try {
      const result = await saveForm(list, id)
      if (!result.success) {
        toast.error(saveMessage(result.error))
        return false
      }
      toast.success('Removed')
      return true
    } finally {
      entrySaving.current = false
    }
  }

  // Update form when profile data is loaded
  useEffect(() => {
    if (profileData && !isInitialized) {
      setInitialData(profileData)
      setIsInitialized(true)
    }
  }, [profileData, isInitialized, setInitialData])

  // Handle browser-level navigation warning (beforeunload)
  useUnsavedChangesWarning(hasChanges)

  const handleNavigationAttempt = (href: string) => {
    if (hasChanges) {
      setPendingNavigation(href)
      setShowUnsavedModal(true)
    } else {
      router.push(href)
    }
  }

  // The phone bar, the side menu and the member menu ask here first, so a
  // member with unsaved changes gets the question and does not lose them.
  useNavigationGuard((href) => {
    if (!hasChanges) return true
    setPendingNavigation(href)
    setShowUnsavedModal(true)
    return false
  })

  const handleSaveAndLeave = async () => {
    if (saveBlocker) {
      setShowUnsavedModal(false)
      setPendingNavigation(null)
      toast.error(saveBlocker)
      return
    }
    const result = await saveForm()
    if (result.success) {
      try {
        posthog?.capture('profile_saved', { change_count: changeCount })
      } catch { /* observability */ }
      setShowUnsavedModal(false)
      if (pendingNavigation) {
        router.push(pendingNavigation)
      }
    } else {
      setShowUnsavedModal(false)
      setPendingNavigation(null)
      try {
        posthog?.captureException(new Error(result.error ?? 'Profile save failed'), { context: 'profile_save' })
        posthog?.capture('profile_save_failed', { error: result.error ?? 'unknown' })
      } catch { /* observability */ }
      toast.error(saveMessage(result.error))
    }
  }

  const handleDiscardAndLeave = () => {
    resetForm()
    setShowUnsavedModal(false)
    if (pendingNavigation) {
      router.push(pendingNavigation)
    }
  }

  const handleStay = () => {
    setShowUnsavedModal(false)
    setPendingNavigation(null)
  }

  const handleLogOut = async () => {
    setLoggingOut(true)
    try {
      // On success this does not return: the page loads Login.
      await signOut()
    } catch {
      setLoggingOut(false)
      setShowLogOut(false)
      toast.error('Log out did not work. Check your connection, then try again.')
    }
  }

  const fullName = `${profileData?.firstName ?? ''} ${profileData?.lastName ?? ''}`.trim()

  if (isLoading) {
    return <ProfilePageSkeleton />
  }

  return (
    <ProfileModeProvider isEditable={true}>
      <div>
      {/* The app shell gives the navigation. The page starts with the member. */}
      <header className="px-5 pt-6 md:px-8 md:pt-8">
        <div className="mx-auto flex max-w-2xl items-center gap-4">
          <MemberAvatar name={fullName} src={profileData?.avatarUrl} size="lg" />
          <PageHeader
            className="min-w-0"
            title={fullName || 'Your profile'}
            description={profileData?.googleEmail || undefined}
          />
        </div>
      </header>

      {/* Main Content */}
      <div className="px-5 py-8 pb-28 md:px-8">
        <div className="content-in mx-auto max-w-2xl space-y-12">
          {error && (
            <StateMessage
              kind="error"
              title="Your profile did not load"
              action={{ label: 'Try again', onClick: () => window.location.reload() }}
            >
              {error}
            </StateMessage>
          )}

          {/* Profile Sections - only show when loaded */}
          {!error && isInitialized && (
            <>
              <div>
                <PersonalInfoSection
                  phoneNumber={formData.phoneNumber}
                  personalEmail={formData.personalEmail}
                  googleEmail={formData.googleEmail}
                  ethnicity={formData.ethnicity}
                  dateOfBirth={formData.dateOfBirth}
                  onPhoneChange={(v) => updateField('phoneNumber', v)}
                  onPersonalEmailChange={(v) => updateField('personalEmail', v)}
                  onEthnicityChange={(v) => updateField('ethnicity', v)}
                  onDateOfBirthChange={(v) => updateField('dateOfBirth', v)}
                />
              </div>

              <div>
                <YMRolesSection
                  roles={formData.ymRoles ?? []}
                  onUpdateRole={updateRole}
                  onAddRole={addRole}
                  onRemoveRole={removeRole}
                  entrySave={{ saved: originalData.ymRoles ?? [], onSave: () => handleEntrySave('ymRoles'), onRevert: (id) => revertEntry('ymRoles', id), onRemove: (id) => handleEntryRemove('ymRoles', id) }}
                  onEditingChange={onRolesEditing}
                  blocked={openEditors.projects || openEditors.education}
                />
              </div>

              <div>
                <YMProjectsSection
                  projects={formData.ymProjects ?? []}
                  onUpdateProject={updateProject}
                  onAddProject={addProject}
                  onRemoveProject={removeProject}
                  entrySave={{ saved: originalData.ymProjects ?? [], onSave: () => handleEntrySave('ymProjects'), onRevert: (id) => revertEntry('ymProjects', id), onRemove: (id) => handleEntryRemove('ymProjects', id) }}
                  onEditingChange={onProjectsEditing}
                  blocked={openEditors.roles || openEditors.education}
                />
              </div>

              <div>
                <EducationSection
                  education={formData.education ?? []}
                  onUpdateEducation={updateEducation}
                  onAddEducation={addEducation}
                  onRemoveEducation={removeEducation}
                  entrySave={{ saved: originalData.education ?? [], onSave: () => handleEntrySave('education'), onRevert: (id) => revertEntry('education', id), onRemove: (id) => handleEntryRemove('education', id) }}
                  onEditingChange={onEducationEditing}
                  blocked={openEditors.roles || openEditors.projects}
                />
              </div>

              <div>
                <SkillsChipSelector
                  selectedSkills={formData.skills ?? []}
                  onToggle={toggleSkill}
                />
              </div>
            </>
          )}

          {/* A phone has no side menu, so these links are here. */}
          {isMobile && (menu.conferences.length > 0 || menu.isAdmin) && (
            <PageSection title="Manage">
              <RowList>
                {menu.conferences.map((c) => (
                  <ListRow
                    key={c.id}
                    title={c.name}
                    detail="Conference schedule"
                    onClick={() => handleNavigationAttempt(`/conferences/${c.id}`)}
                  />
                ))}
                {menu.isAdmin && (
                  <>
                    <ListRow
                      title="Admin: conferences"
                      detail="Schedules, attendees and feedback"
                      onClick={() => handleNavigationAttempt('/admin/conferences')}
                    />
                    <ListRow
                      title="Admin tools"
                      detail="User sync"
                      onClick={() => handleNavigationAttempt('/admin')}
                    />
                  </>
                )}
              </RowList>
            </PageSection>
          )}

          <PageSection title="Account">
            <RowList>
              <ListRow title="Share feedback" detail="Opens WhatsApp" href={FEEDBACK_URL} />
              <ListRow
                title="Design system"
                detail="Colours, type and components"
                // Through the guard, so unsaved edits are not lost without a question.
                onClick={() => handleNavigationAttempt('/design')}
              />
            </RowList>
            {/* On desktop, Log out is in the member menu of the side menu. */}
            <Button variant="destructive" className="mt-4 md:hidden" onClick={() => setShowLogOut(true)}>
              Log out
            </Button>
          </PageSection>
        </div>
      </div>

      <Dialog open={showLogOut} onOpenChange={setShowLogOut}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Log out?</DialogTitle>
            <DialogDescription>
              {hasChanges
                ? 'You have changes that are not saved. They will be lost.'
                : 'You will need to sign in with Google again.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowLogOut(false)}>
              Stay signed in
            </Button>
            <Button variant="destructive" disabled={loggingOut} onClick={handleLogOut}>
              {loggingOut ? 'Logging out' : 'Log out'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Floating Save Button */}
      <SaveButton
        hasChanges={hasChanges && !entryOpen}
        changeCount={changeCount}
        onSave={() => handleSave()}
        blockedReason={saveBlocker ?? undefined}
      />

      {/* Unsaved Changes Modal */}
      <UnsavedChangesModal
        isOpen={showUnsavedModal}
        onSaveAndLeave={handleSaveAndLeave}
        onDiscardAndLeave={handleDiscardAndLeave}
        onStay={handleStay}
        changeCount={changeCount}
      />
      </div>
    </ProfileModeProvider>
  )
}
