// Sign in with Google by redirect. Nothing is loaded from Google and nothing is sent there
// before somebody clicks the button.
const KEY = 'google-login'
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'

interface Started {
  state: string
  code_verifier: string
  sign_up: boolean
  accept_terms: boolean
}

/** What the server needs to finish the sign-in. */
export type GoogleReturn = Omit<Started, 'state'> & { code: string }

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)))

/** Remembers the attempt in this tab and returns the address at Google to go to. */
export async function startGoogle(
  config: { google_client_id: string; google_redirect_uri: string }, signUp: boolean, acceptTerms: boolean,
) {
  const started: Started = { state: random(), code_verifier: random(), sign_up: signUp, accept_terms: acceptTerms }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(started.code_verifier))
  sessionStorage.setItem(KEY, JSON.stringify(started))
  return `${AUTH_URL}?${new URLSearchParams({
    client_id: config.google_client_id,
    redirect_uri: config.google_redirect_uri,
    response_type: 'code',
    scope: 'openid email profile',
    state: started.state,
    code_challenge: base64url(new Uint8Array(digest)),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  })}`
}

/** The answer from Google, or null if it does not belong to an attempt started in this tab. Works once. */
export function finishGoogle(search: string): GoogleReturn | 'cancelled' | null {
  const saved = sessionStorage.getItem(KEY)
  sessionStorage.removeItem(KEY)
  const params = new URLSearchParams(search)
  if (!saved) return null
  const { state, ...started } = JSON.parse(saved) as Started
  if (params.get('state') !== state) return null
  if (params.get('error') === 'access_denied') return 'cancelled'
  const code = params.get('code')
  return code ? { ...started, code } : null
}
