import { useEffect, useState } from 'react'
import api from './api'

/** Version of the published AGB/AVV; '' while they are drafts, undefined while loading. */
export function useTermsVersion() {
  const [version, setVersion] = useState<string>()
  useEffect(() => {
    let gone = false
    Promise.resolve(api.get('/auth/config/'))
      .then((res) => { if (!gone) setVersion(res?.data?.terms_version ?? '') })
      .catch(() => { if (!gone) setVersion('') })
    return () => { gone = true }
  }, [])
  return version
}
