'use client'

import { useParams, useSearchParams } from 'next/navigation'

import { PageHeader } from '@/components/layout/page-header'
import { MemberAvatar } from '@/components/member-avatar'
import { ProfileModeProvider } from '@/contexts/ProfileModeContext'
import { usePersonProfile } from '@/app/profile/hooks/usePersonProfile'
import { PersonalInfoSection } from '@/app/profile/components/PersonalInfoSection'
import { YMRolesSection } from '@/app/profile/components/YMRolesSection'
import { YMProjectsSection } from '@/app/profile/components/YMProjectsSection'
import { EducationSection } from '@/app/profile/components/EducationSection'
import { SkillsChipSelector } from '@/app/profile/components/SkillsChipSelector'
import { ProfileSkeleton } from './components/ProfileSkeleton'
import { ProfileNotFound } from './components/ProfileNotFound'
import { PersonFrame } from './components/PersonFrame'

export default function PersonProfilePage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const userId = params?.id as string

  // Get back URL from query params, fallback to /people
  const backUrl = searchParams.get('back') ?? '/people'

  const { personData, isLoading, error, notFound, refetch } = usePersonProfile(userId)

  if (isLoading) {
    return <ProfileSkeleton backUrl={backUrl} />
  }

  if (error && !notFound) {
    return <ProfileNotFound error={error} onRetry={refetch} />
  }

  if (!personData) {
    return <ProfileNotFound />
  }

  // Dummy handlers for read-only mode (won't be called)
  const noop = () => {}

  const fullName = `${personData.firstName ?? ''} ${personData.lastName ?? ''}`.trim()

  return (
    <ProfileModeProvider isEditable={false}>
      <PersonFrame backUrl={backUrl}>
        <div className="mt-2 flex items-center gap-4">
          <MemberAvatar name={fullName} src={personData.avatarUrl} size="lg" decorative />
          <PageHeader title={fullName || personData.googleEmail?.split('@')[0] || 'Profile'} />
        </div>

        <div className="content-in mt-8 space-y-12">
            <div>
              <PersonalInfoSection
                phoneNumber={personData.phoneNumber}
                personalEmail={personData.personalEmail}
                googleEmail={personData.googleEmail}
                ethnicity={personData.ethnicity}
                dateOfBirth={personData.dateOfBirth}
                onPhoneChange={noop}
                onPersonalEmailChange={noop}
                onEthnicityChange={noop}
                onDateOfBirthChange={noop}
              />
            </div>

            <div>
              <YMRolesSection
                roles={personData.ymRoles ?? []}
                onUpdateRole={noop}
                onAddRole={noop}
                onRemoveRole={noop}
              />
            </div>

            <div>
              <YMProjectsSection
                projects={personData.ymProjects ?? []}
                onUpdateProject={noop}
                onAddProject={noop}
                onRemoveProject={noop}
              />
            </div>

            <div>
              <EducationSection
                education={personData.education ?? []}
                onUpdateEducation={noop}
                onAddEducation={noop}
                onRemoveEducation={noop}
              />
            </div>

            <div>
              <SkillsChipSelector
                selectedSkills={personData.skills ?? []}
                onToggle={noop}
              />
            </div>
        </div>
      </PersonFrame>
    </ProfileModeProvider>
  )
}
