const KEY = 'reloaded-for-update'
const PAUSE_MS = 60_000

/**
 * A page that was open during an update asks for files of the old version, which are gone. Loading
 * the page again gets the new version. At most once a minute, so a real fault cannot loop.
 */
export function reloadOnMissingFiles(reload = () => window.location.reload()) {
  const onMissing = (event: Event) => {
    const last = Number(sessionStorage.getItem(KEY) ?? 0)
    if (Date.now() - last < PAUSE_MS) return
    sessionStorage.setItem(KEY, String(Date.now()))
    event.preventDefault()
    reload()
  }
  window.addEventListener('vite:preloadError', onMissing)
  return () => window.removeEventListener('vite:preloadError', onMissing)
}
