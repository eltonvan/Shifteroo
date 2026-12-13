// Cloudflare Turnstile. Shown only when the server has keys configured.
import { useEffect, useRef, useState } from 'react'
import api from '../services/api'

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

declare global {
  interface Window {
    turnstile?: { render: (el: HTMLElement, options: object) => string; remove: (id: string) => void }
  }
}

function loadScript() {
  return new Promise<void>((resolve, reject) => {
    if (window.turnstile) return resolve()
    let script = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`)
    if (!script) {
      script = document.createElement('script')
      script.src = SCRIPT
      document.head.appendChild(script)
    }
    script.addEventListener('load', () => resolve())
    script.addEventListener('error', () => { script!.remove(); reject() })
  })
}

/** `onToken` receives the proof to send along, or '' when it has expired. */
export default function Captcha({ onToken }: { onToken: (token: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const report = useRef(onToken)
  report.current = onToken
  const [siteKey, setSiteKey] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    Promise.resolve(api.get('/auth/config/'))
      .then((res) => setSiteKey(res?.data?.turnstile_site_key ?? ''))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!siteKey) return
    let id: string | undefined
    let gone = false
    loadScript()
      .then(() => {
        if (gone || !box.current) return
        id = window.turnstile!.render(box.current, {
          sitekey: siteKey,
          callback: (token: string) => report.current(token),
          'expired-callback': () => report.current(''),
          'error-callback': () => report.current(''),
        })
      })
      .catch(() => setFailed(true))
    return () => {
      gone = true
      if (id) window.turnstile?.remove(id)
    }
  }, [siteKey])

  if (failed) return <p role="alert" className="text-sm text-red-700">Sicherheitsprüfung konnte nicht geladen werden.</p>
  return siteKey ? <div ref={box} /> : null
}
