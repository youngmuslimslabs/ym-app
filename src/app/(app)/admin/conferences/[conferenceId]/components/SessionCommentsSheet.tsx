'use client'

import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useIsMobile } from '@/hooks/use-mobile'
import { useBottomSheetDragToDismiss } from '@/hooks/use-bottom-sheet-drag'
import { useLastNonNull } from '@/hooks/use-last-non-null'
import { createClient } from '@/lib/supabase/client'
import { resolveEmbeddedName, type EmbeddedUserName } from '@/lib/name'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Icon } from '@/components/ui/icon'
import { StateMessage } from '@/components/ui/state-message'
import { decomposeTzIso } from '../../lib/datetime'
import type { AdminSession } from '../../types'

interface Props {
  session: AdminSession | null
  timezone: string
  onClose: () => void
}

interface CommentRow {
  id: string
  rating: number
  comment: string | null
  createdAt: string
  authorName: string
}

// Drill-down for one session's feedback. Read-only — admin cannot edit. Loaded
// once per open via the browser Supabase client (RLS lets admins read all
// session_feedback rows). Author names resolve at the query layer through the
// embedded users(first_name, last_name) — never a second client-side lookup.
export function SessionCommentsSheet({ session, timezone, onClose }: Props) {
  const isMobile = useIsMobile()
  const [comments, setComments] = useState<CommentRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Counts up to load the feedback again after a failed load.
  const [reloadKey, setReloadKey] = useState(0)

  const { sheetRef, dragHandleProps } = useBottomSheetDragToDismiss({
    onDismiss: onClose,
  })

  useEffect(() => {
    if (!session) return
    setComments(null)
    setError(null)
    let cancelled = false
    void loadComments(session.id).then((res) => {
      if (cancelled) return
      if (res.error) setError(res.error)
      else setComments(res.comments)
    })
    return () => {
      cancelled = true
    }
  }, [session, reloadKey])

  // Keep rendering the last session through the close animation instead of
  // swapping to an empty right-side placeholder mid-close (#57).
  const shown = useLastNonNull(session)
  if (!shown) return null

  const startWall = decomposeTzIso(shown.start_at, timezone)
  const side = isMobile ? 'bottom' : 'right'

  return (
    <Sheet open={session !== null} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        ref={isMobile ? sheetRef : undefined}
        side={side}
        className={cn(
          'flex flex-col p-0 gap-0',
          isMobile
            ? 'h-auto max-h-[90vh]'
            : 'w-full sm:max-w-lg'
        )}
      >
        {isMobile && (
          <div
            className="flex justify-center pt-2 pb-1 shrink-0 touch-none"
            {...dragHandleProps}
            aria-hidden="true"
          >
            <div className="h-1 w-10 bg-border" />
          </div>
        )}

        <SheetHeader className="space-y-1 border-b p-6 text-left">
          <SheetTitle className="pr-8 text-[22px] font-bold leading-tight tracking-tight">
            Feedback for {shown.title}
          </SheetTitle>
          <p className="text-sm text-muted-foreground">
            {formatDateLabel(startWall.date)} · {formatTime(startWall.time)}
            {shown.speaker ? ` · ${shown.speaker}` : ''}
          </p>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto">
          {error ? (
            <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />
          ) : comments === null ? (
            <LoadingState />
          ) : comments.length === 0 ? (
            <EmptyState />
          ) : (
            <ul className="divide-y">
              {comments.map((c) => (
                <CommentRowView key={c.id} comment={c} />
              ))}
            </ul>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function CommentRowView({ comment }: { comment: CommentRow }) {
  return (
    <li className="space-y-2 px-6 py-4">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1 truncate font-medium">
          {comment.authorName}
        </div>
        <RatingStars rating={comment.rating} />
        <div className="shrink-0 text-sm tabular-nums text-muted-foreground">
          {formatRelativeDate(comment.createdAt)}
        </div>
      </div>
      {comment.comment ? (
        <p className="whitespace-pre-wrap leading-relaxed">
          {comment.comment}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          Rating only, no comment.
        </p>
      )}
    </li>
  )
}

function RatingStars({ rating }: { rating: number }) {
  return (
    <div
      role="img"
      className="flex shrink-0 items-center gap-0.5"
      aria-label={`${rating} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon
          key={n}
          icon={Star}
          size="sm"
          className={
            n <= rating ? 'fill-primary text-primary' : 'text-border'
          }
        />
      ))}
    </div>
  )
}

function LoadingState() {
  return (
    <p role="status" className="px-6 py-6 text-muted-foreground">
      Loading feedback
    </p>
  )
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="px-6 py-6">
      <StateMessage kind="error" title="The feedback did not load" action={{ label: 'Try again', onClick: onRetry }}>
        {message}
      </StateMessage>
    </div>
  )
}

function EmptyState() {
  return (
    <div className="px-6 py-6">
      <StateMessage title="No responses yet">
        After attendees rate this session, their feedback shows here.
      </StateMessage>
    </div>
  )
}

// ---------------------------------------------------------------------------

function formatDateLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const dateObj = new Date(Date.UTC(y, m - 1, d))
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(dateObj)
}

function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  const period = h >= 12 ? 'PM' : 'AM'
  const display = ((h + 11) % 12) + 1
  return `${display}:${m.toString().padStart(2, '0')} ${period}`
}

// "2h ago", "3d ago", or fall back to a date for anything older than a week.
// Lets admins eyeball a freshness ordering without scanning timestamps.
function formatRelativeDate(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime()
  if (ms < 60_000) return 'just now'
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(new Date(iso))
}

async function loadComments(
  sessionId: string
): Promise<{ comments: CommentRow[]; error: null } | { comments: []; error: string }> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from('session_feedback')
    .select('id, rating, comment, created_at, users(first_name, last_name)')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: false })

  if (error) return { comments: [], error: error.message }

  type FeedbackRow = {
    id: string
    rating: number
    comment: string | null
    created_at: string
    users: EmbeddedUserName | EmbeddedUserName[] | null
  }
  const comments: CommentRow[] = ((data ?? []) as FeedbackRow[]).map((row) => ({
    id: row.id,
    rating: row.rating,
    comment: row.comment,
    createdAt: row.created_at,
    authorName: resolveEmbeddedName(row.users),
  }))

  return { comments, error: null }
}
