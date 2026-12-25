import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'

declare global {
  interface Window {
    google?: any
  }
}

type SocialLoginProps = {
  onSuccess?: () => void
  /** Consent given in the sign-up form; the server only needs it for new accounts. */
  acceptTerms?: boolean
}

export default function SocialLogin({ onSuccess, acceptTerms = false }: SocialLoginProps) {
  const { loginWithGoogle } = useAuth()
  const googleBtnRef = useRef<HTMLDivElement>(null)
  const consent = useRef(acceptTerms)
  consent.current = acceptTerms
  const [error, setError] = useState<string | null>(null)

  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID

  const [scriptReady, setScriptReady] = useState(Boolean(window.google))

  // Google's script is only fetched where Google sign-in is switched on, so that visitors
  // elsewhere do not contact Google at all.
  useEffect(() => {
    if (!clientId || scriptReady) return
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = () => setScriptReady(true)
    document.head.appendChild(script)
  }, [clientId, scriptReady])

  useEffect(() => {
    if (!clientId || !scriptReady || !googleBtnRef.current || !window.google) return
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: (resp: any) => {
        loginWithGoogle(resp.credential, consent.current)
          .then(() => onSuccess?.())
          .catch((err) => setError(err?.response?.data?.detail || 'Google-Anmeldung fehlgeschlagen.'))
      },
    })
    window.google.accounts.id.renderButton(googleBtnRef.current, {
      theme: 'outline',
      size: 'large',
      type: 'standard',
      text: 'continue_with',
      shape: 'pill',
      width: 220,
    })
  }, [clientId, onSuccess, scriptReady])

  if (!clientId) return null
  return (
    <div className="w-full">
      <div className="relative my-4">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-hairline" />
        </div>
        <div className="relative flex justify-center text-xs">
          <span className="bg-white px-3 text-muted">oder</span>
        </div>
      </div>
      <div ref={googleBtnRef} className="flex justify-center" />
      {error && <p className="text-red-500 text-sm mt-2 text-center">{error}</p>}
    </div>
  )
}
