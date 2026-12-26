import { useEffect, useState } from 'react'
import api from './api'

interface PublicConfig {
  /** Version of the published AGB/AVV; '' while they are drafts. */
  terms_version: string
  /** Real, paid orders are possible. */
  billing_live: boolean
  /** Both '' while Google sign-in is off. */
  google_client_id: string
  google_redirect_uri: string
}

/** Undefined while loading. */
export function usePublicConfig() {
  const [config, setConfig] = useState<PublicConfig>()
  useEffect(() => {
    let gone = false
    const set = (data?: Partial<PublicConfig>) => {
      if (!gone) setConfig({
        terms_version: data?.terms_version ?? '', billing_live: data?.billing_live ?? false,
        google_client_id: data?.google_client_id ?? '', google_redirect_uri: data?.google_redirect_uri ?? '',
      })
    }
    Promise.resolve(api.get('/auth/config/')).then((res) => set(res?.data)).catch(() => set())
    return () => { gone = true }
  }, [])
  return config
}

export const useTermsVersion = () => usePublicConfig()?.terms_version
