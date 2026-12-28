'use client'

import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  MapPin,
  Plus,
} from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { ConferenceStatusBadge } from '../components/ConferenceStatusBadge'
import { TypeToConfirmDialog } from '../components/TypeToConfirmDialog'
import { deleteConference, publishConference } from '../client-actions'
import { ConferenceInfoForm } from './components/ConferenceInfoForm'
import { ScheduleEditor, type ScheduleEditorHandle } from './components/ScheduleEditor'
import { AttendeePicker } from './components/AttendeePicker'
import { AdminFeedbackTab } from './components/AdminFeedbackTab'
import type { ConferenceEditorView } from '../types'

interface Props {
  initialView: ConferenceEditorView
}

export function ConferenceEditor({ initialView }: Props) {
  const router = useRouter()
  const { conference, invitedCount, feedbackCount } = initialView
  const isDraft = conference.status === 'draft'

  const [publishPending, setPublishPending] = useState(false)
  const [publishOpen, setPublishOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deletePending, setDeletePending] = useState(false)
  const [tab, setTab] = useState('schedule')
  const scheduleRef = useRef<ScheduleEditorHandle>(null)
  // Header "Add session" is available on every tab, but ScheduleEditor is only
  // mounted on the Schedule tab. Setting this flag switches to Schedule and
  // triggers the create form once the editor commits.
  const [pendingCreate, setPendingCreate] = useState(false)

  useEffect(() => {
    if (!pendingCreate) return
    if (tab !== 'schedule') return
    // Ref is populated on the same commit ScheduleEditor mounts on, so it's
    // available by the time this effect runs.
    scheduleRef.current?.openCreate()
    setPendingCreate(false)
  }, [pendingCreate, tab])

  function handleAddSession() {
    if (tab === 'schedule') {
      scheduleRef.current?.openCreate()
      return
    }
    setPendingCreate(true)
    // Route through the shared tab-change path so any future origin-tab
    // dirty guard (Info form, Attendees) still runs. If the guard defers
    // the tab flip pendingCreate stays true and the effect fires only
    // after Schedule mounts.
    handleTabChange('schedule')
  }

  // Intercept tab changes so leaving the Schedule tab with an unsaved
  // session form triggers the same discard dialog as row clicks. The ref is
  // only populated while ScheduleEditor is mounted (i.e., while the schedule
  // tab is active), so it's null when switching from any other tab — in
  // which case there's nothing to guard.
  function handleTabChange(next: string) {
    if (next === tab) return
    const guard = scheduleRef.current?.attemptNav
    if (guard) guard(() => setTab(next))
    else setTab(next)
  }

  async function handlePublish() {
    if (publishPending) return
    setPublishPending(true)
    try {
      const result = await publishConference(conference.id)
      if (!result.success) {
        toast.error(result.error ?? 'Could not go live')
        return
      }
      toast.success('Conference is now live')
      setPublishOpen(false)
      router.refresh()
    } finally {
      setPublishPending(false)
    }
  }

  async function handleDelete() {
    if (deletePending) return
    setDeletePending(true)
    try {
      const result = await deleteConference(conference.id)
      if (!result.success) {
        toast.error(result.error ?? 'Could not delete')
        return
      }
      toast.success('Conference deleted')
      router.push('/admin/conferences')
      router.refresh()
    } finally {
      setDeletePending(false)
    }
  }

  return (
    // Lock to viewport on desktop so the schedule grid + tab scrollers stay
    // inside the viewport. Below md, fall back to natural document scroll —
    // AppShell renders a mobile header above us that would otherwise push
    // the bottom of the page off-screen.
    <div className="flex flex-col md:h-dvh md:overflow-hidden">
      <header className="shrink-0 border-b px-5 pb-5 pt-4 md:px-8 md:pt-8">
        <Link
          href="/admin/conferences"
          className="-ml-1 mb-2 inline-flex min-h-11 items-center gap-1 font-semibold text-muted-foreground transition-colors duration-200 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Icon icon={ChevronLeft} />
          All conferences
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="mb-1 flex flex-wrap items-center gap-3">
              <h1 className="text-[28px] font-bold leading-tight tracking-tight md:text-[32px]">
                {conference.name}
              </h1>
              <ConferenceStatusBadge
                status={conference.status}
                start_date={conference.start_date}
                end_date={conference.end_date}
              />
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-muted-foreground">
              {conference.location && (
                <span className="inline-flex items-center gap-1.5">
                  <Icon icon={MapPin} size="sm" />
                  {conference.location}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Icon icon={CalendarIcon} size="sm" />
                {formatHeaderDateRange(conference.start_date, conference.end_date)}
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="outline" onClick={handleAddSession}>
              <Icon icon={Plus} />
              Add session
            </Button>
            {isDraft && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      onClick={() => setPublishOpen(true)}
                      disabled={publishPending}
                    >
                      {publishPending ? 'Going live' : 'Go live'}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-[220px] text-center">
                    Opens this conference to all invited attendees. You cannot undo this.
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>
        </div>
      </header>

      <Tabs value={tab} onValueChange={handleTabChange} className="flex-1 flex flex-col min-h-0">
        <div className="shrink-0 px-5 pt-4 md:px-8">
          <TabsList>
            <TabsTrigger value="info">
              Info
            </TabsTrigger>
            <TabsTrigger value="schedule">
              Schedule
            </TabsTrigger>
            <TabsTrigger value="attendees">
              Attendees
              <span className="ml-1.5 text-muted-foreground tabular-nums">
                {invitedCount}
              </span>
            </TabsTrigger>
            <TabsTrigger value="feedback">
              Feedback
              {feedbackCount > 0 && (
                <span className="ml-1.5 text-muted-foreground tabular-nums">
                  {feedbackCount}
                </span>
              )}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="info" className="mt-0 min-h-0 flex-1 overflow-y-auto px-5 py-6 md:px-8">
          <ConferenceInfoForm
            conference={conference}
            onDeleteClick={() => setDeleteOpen(true)}
          />
        </TabsContent>
        <TabsContent value="schedule" className="flex-1 min-h-0 mt-0">
          <ScheduleEditor ref={scheduleRef} view={initialView} />
        </TabsContent>
        <TabsContent value="attendees" className="mt-0 min-h-0 flex-1 overflow-y-auto px-5 py-6 md:px-8">
          <AttendeePicker
            conferenceId={conference.id}
            people={initialView.attendees.people}
            filterCategories={initialView.attendees.filterCategories}
            invitedUserIds={initialView.attendees.invitedUserIds}
          />
        </TabsContent>
        <TabsContent value="feedback" className="mt-0 min-h-0 flex-1 overflow-y-auto px-5 py-6 md:px-8">
          <AdminFeedbackTab
            sessions={initialView.sessions}
            feedbackBySession={initialView.feedbackBySession}
            timezone={conference.timezone}
            totalResponses={feedbackCount}
          />
        </TabsContent>
      </Tabs>

      <TypeToConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this conference?"
        description={
          <>
            Permanently removes{' '}
            <span className="font-medium text-foreground">
              {conference.name}
            </span>
            , {initialView.sessions.length}{' '}
            {initialView.sessions.length === 1 ? 'session' : 'sessions'},{' '}
            {invitedCount} attendee{' '}
            {invitedCount === 1 ? 'invitation' : 'invitations'}, and all
            signups, check-ins and feedback. You cannot undo this.
          </>
        }
        confirmText={conference.name}
        confirmLabel="Delete conference"
        pendingLabel="Deleting"
        tone="destructive"
        pending={deletePending}
        onConfirm={handleDelete}
      />

      <TypeToConfirmDialog
        open={publishOpen}
        onOpenChange={setPublishOpen}
        title="Go live with this conference?"
        description={
          <>
            Once live,{' '}
            <span className="font-medium text-foreground">
              {conference.name}
            </span>{' '}
            becomes visible to all {invitedCount} invited attendee
            {invitedCount === 1 ? '' : 's'}. You cannot change it back to a
            draft.
          </>
        }
        confirmText={conference.name}
        confirmLabel="Go live"
        pendingLabel="Going live"
        tone="primary"
        pending={publishPending}
        onConfirm={handlePublish}
      />
    </div>
  )
}

function formatHeaderDateRange(startISO: string, endISO: string): string {
  const start = parseISO(startISO)
  const end = parseISO(endISO)
  if (startISO === endISO) return format(start, 'MMMM d, yyyy')
  if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
    return `${format(start, 'MMMM d')}–${format(end, 'd, yyyy')}`
  }
  return `${format(start, 'MMM d')} – ${format(end, 'MMM d, yyyy')}`
}
