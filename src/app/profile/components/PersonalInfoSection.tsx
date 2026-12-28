'use client'

import { PageSection } from '@/components/layout/page-header'
import { DetailRow, DetailRows } from './DetailRows'
import { InlineEditField } from './InlineEditField'
import { useProfileMode } from '@/contexts/ProfileModeContext'
import { format } from 'date-fns'
import { formatPhoneNumber, isValidPhone, isValidEmail } from '@/lib/validation'
import { Label } from '@/components/ui/label'
import { SearchableCombobox } from '@/components/searchable-combobox'
import { NATIONALITY_OPTIONS } from '@/lib/constants/nationalities'

// Nationality uses the shared ~190-entry list (single source of truth) via a
// searchable combobox with free entry — the same field the Part-1 onboarding
// flow uses. Values are the demonyms themselves (e.g. 'Pakistani'), stored
// verbatim in the users.ethnicity TEXT column (no DB rename; label only).

interface PersonalInfoSectionProps {
  phoneNumber?: string
  personalEmail?: string
  googleEmail?: string
  ethnicity?: string
  dateOfBirth?: Date
  onPhoneChange: (value: string) => void
  onPersonalEmailChange: (value: string) => void
  onEthnicityChange: (value: string) => void
  onDateOfBirthChange: (value: Date | undefined) => void
}

export function PersonalInfoSection({
  phoneNumber = '',
  personalEmail = '',
  googleEmail,
  ethnicity = '',
  dateOfBirth,
  onPhoneChange,
  onPersonalEmailChange,
  onEthnicityChange,
  onDateOfBirthChange,
}: PersonalInfoSectionProps) {
  const { isEditable } = useProfileMode()

  return (
    <PageSection
      title="Personal information"
      description={isEditable ? 'Your contact details and personal info' : 'Contact details and personal info'}
    >
      {isEditable ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <InlineEditField
            type="tel"
            label="Phone number"
            value={phoneNumber}
            onChange={onPhoneChange}
            placeholder="(555) 123-4567"
            formatter={formatPhoneNumber}
            validator={isValidPhone}
            errorMessage="Enter a 10-digit phone number."
          />

          <InlineEditField
            type="email"
            label="Personal email"
            value={personalEmail}
            onChange={onPersonalEmailChange}
            placeholder="you@example.com"
            validator={isValidEmail}
            errorMessage="Enter a valid email address, like you@example.com."
          />

          {googleEmail && (
            <InlineEditField type="email" label="YM email" value={googleEmail} onChange={() => {}} disabled />
          )}

          <div className="flex min-w-0 flex-col gap-2">
            <Label>Nationality</Label>
            <SearchableCombobox
              options={NATIONALITY_OPTIONS}
              value={
                ethnicity
                  ? NATIONALITY_OPTIONS.some((o) => o.value === ethnicity)
                    ? { type: 'existing', value: ethnicity, label: ethnicity }
                    : { type: 'custom', value: ethnicity }
                  : undefined
              }
              onChange={(v) => onEthnicityChange(v?.value ?? '')}
              placeholder="Select your nationality"
              searchPlaceholder="Search nationalities…"
              allowCustom
              // Show the full ~191-nationality list (scrollable) rather than the
              // default 50-item cap, which truncated the un-searched list at "D".
              maxDisplayed={NATIONALITY_OPTIONS.length}
            />
          </div>

          <InlineEditField
            type="date"
            label="Date of birth"
            value={dateOfBirth}
            onChange={onDateOfBirthChange}
            placeholder="Select date"
          />
        </div>
      ) : (
        <DetailRows>
          <DetailRow
            label="Phone number"
            value={phoneNumber}
            href={phoneNumber ? `tel:${phoneNumber.replace(/[^+\d]/g, '')}` : undefined}
          />
          <DetailRow
            label="Personal email"
            value={personalEmail}
            href={personalEmail ? `mailto:${personalEmail}` : undefined}
          />
          {googleEmail && <DetailRow label="YM email" value={googleEmail} href={`mailto:${googleEmail}`} />}
          <DetailRow label="Nationality" value={ethnicity} />
          <DetailRow label="Date of birth" value={dateOfBirth ? format(dateOfBirth, 'MMMM d, yyyy') : ''} />
        </DetailRows>
      )}
    </PageSection>
  )
}
