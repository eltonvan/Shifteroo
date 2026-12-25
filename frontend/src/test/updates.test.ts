import { beforeEach, expect, it, vi } from 'vitest'
import { reloadOnMissingFiles } from '../services/updates'

beforeEach(() => sessionStorage.clear())

it('reloads once when a file of the old version is gone, and does not loop', () => {
  const reload = vi.fn()
  const stop = reloadOnMissingFiles(reload)
  window.dispatchEvent(new Event('vite:preloadError'))
  window.dispatchEvent(new Event('vite:preloadError'))
  expect(reload).toHaveBeenCalledTimes(1)
  stop()
})
