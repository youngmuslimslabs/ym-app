import { ListRow, RowList } from '@/components/ui/list-row'
import { format, parseISO } from 'date-fns'
import { ConferenceStatusBadge } from './ConferenceStatusBadge'
import type { AdminConferenceRow } from '../types'

interface Props {
  rows: AdminConferenceRow[]
  /** False in a list where each row has the same status, such as Past. */
  showStatus?: boolean
}

export function AdminConferencesTable({ rows, showStatus = true }: Props) {
  if (rows.length === 0) return null

  return (
    <RowList>
      {rows.map((row) => (
        <ListRow
          key={row.id}
          href={`/admin/conferences/${row.id}`}
          title={
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {row.name}
              {showStatus && (
                <ConferenceStatusBadge status={row.status} start_date={row.start_date} end_date={row.end_date} />
              )}
            </span>
          }
          detail={[
            row.location,
            formatDateRange(row.start_date, row.end_date),
            formatRelativeWindow(row.start_date, row.end_date),
            `${row.invitedCount.toLocaleString()} invited`,
          ]
            .filter(Boolean)
            .join(', ')}
        />
      ))}
    </RowList>
  )
}

function formatDateRange(startISO: string, endISO: string): string {
  const start = parseISO(startISO)
  const end = parseISO(endISO)
  if (startISO === endISO) return format(start, 'MMM d, yyyy')
  if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
    return `${format(start, 'MMM d')}–${format(end, 'd, yyyy')}`
  }
  return `${format(start, 'MMM d')} – ${format(end, 'MMM d, yyyy')}`
}

function formatRelativeWindow(startISO: string, endISO: string): string {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const start = parseISO(startISO)
  const end = parseISO(endISO)
  const dayMs = 24 * 60 * 60 * 1000
  if (start.getTime() > today.getTime()) {
    const days = Math.round((start.getTime() - today.getTime()) / dayMs)
    if (days === 0) return 'Today'
    if (days === 1) return 'Tomorrow'
    if (days < 31) return `In ${days} days`
    const months = Math.round(days / 30)
    return months === 1 ? 'In 1 month' : `In ${months} months`
  }
  if (end.getTime() >= today.getTime()) return 'Happening now'
  const days = Math.round((today.getTime() - end.getTime()) / dayMs)
  if (days < 31) return `${days} days ago`
  const months = Math.round(days / 30)
  if (months < 12) return months === 1 ? '1 month ago' : `${months} months ago`
  const years = Math.round(months / 12)
  return years === 1 ? '1 year ago' : `${years} years ago`
}
