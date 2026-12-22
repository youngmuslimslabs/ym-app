// The sidebar badge only refetches on focus (throttled). After anything that
// changes the pending-request count, tell it to refresh straight away.
export const ROLE_REQUESTS_CHANGED = 'role-requests-changed'

export function notifyRoleRequestsChanged(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ROLE_REQUESTS_CHANGED))
}
