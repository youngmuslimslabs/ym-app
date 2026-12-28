let leaving = false

/**
 * True after `fullPageLoad` started. A `beforeunload` guard reads it, so the
 * browser does not ask "Leave site?" for a move that the app itself began.
 */
export function isLeavingPage() {
  return leaving
}

/**
 * Leaves the current page with a full page load. All client state goes: the
 * member in memory, the router cache and each open dialog. Use it after a log
 * out. It is in its own file so that a test can replace it.
 */
export function fullPageLoad(url: string) {
  leaving = true
  window.location.assign(url)
}
