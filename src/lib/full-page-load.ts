/**
 * Leaves the current page with a full page load. All client state goes: the
 * member in memory, the router cache and each open dialog. Use it after a log
 * out. It is in its own file so that a test can replace it.
 */
export function fullPageLoad(url: string) {
  window.location.assign(url)
}
