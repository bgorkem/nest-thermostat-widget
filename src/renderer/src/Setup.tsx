import { useState, type ReactNode } from 'react'
import type { AppState } from '../../shared/types'
import { quiet } from './use-nest'

export function Setup({ state, reauth = false }: { state: AppState; reauth?: boolean }) {
  const [projectId, setProjectId] = useState(state.settings.projectId)
  const [clientId, setClientId] = useState(state.settings.clientId)
  const [clientSecret, setClientSecret] = useState('')
  const [refreshToken, setRefreshToken] = useState('')
  const [showSecret, setShowSecret] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const busy = Boolean(state.authBusy)
  const message = localError ?? state.authError

  if (reauth) {
    return (
      <main className={`panel compact platform-${state.platform}`}>
        <p className="eyebrow">Nest thermostat</p>
        <h1>Sign in again</h1>
        <p className="lede">
          {state.reauthMessage ??
            'Google rejected the saved refresh token. Sign in again to renew access.'}
        </p>
        {message ? <p className="form-error">{message}</p> : null}
        {state.authBusy ? <p className="busy">{state.authBusy}</p> : null}
        <button
          type="button"
          className="primary"
          disabled={busy || state.demo}
          onClick={() => quiet(() => window.nest.signIn({ clientId: state.settings.clientId, projectId: state.settings.projectId }))}
        >
          Re-authorise
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={() => quiet(() => window.nest.signOut())}>
          Paste a new token
        </button>
      </main>
    )
  }

  return (
    <main className={`panel platform-${state.platform}`}>
      <p className="eyebrow">Nest thermostat</p>
      <h1>Connect</h1>
      <p className="lede">
        Use your own Device Access project. The client secret and refresh token are encrypted with the operating system
        keychain.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
        }}
      >
        <Field
          label="Project ID"
          value={projectId}
          onChange={setProjectId}
          autoComplete="off"
          placeholder="Device Access UUID"
        />
        <Field
          label="OAuth client ID"
          value={clientId}
          onChange={setClientId}
          autoComplete="off"
          placeholder="….apps.googleusercontent.com"
        />
        <Field
          label="Client secret"
          value={clientSecret}
          onChange={setClientSecret}
          secret={!showSecret}
          autoComplete="off"
          trailing={
            <button type="button" className="text-button" onClick={() => setShowSecret((shown) => !shown)}>
              {showSecret ? 'Hide' : 'Show'}
            </button>
          }
        />
        <button
          type="button"
          className="primary"
          disabled={busy}
          onClick={() => {
            const missing = missingConnectFields(projectId, clientId, clientSecret)
            if (missing) {
              setLocalError(missing)
              return
            }
            setLocalError(null)
            quiet(() => window.nest.signIn({ clientSecret, clientId, projectId }))
          }}
        >
          Sign in with Google
        </button>
        <p className="or">or paste a refresh token</p>
        <Field
          label="Refresh token"
          value={refreshToken}
          onChange={setRefreshToken}
          secret
          autoComplete="off"
        />
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={() => {
            const missing = missingConnectFields(projectId, clientId, clientSecret, refreshToken)
            if (missing) {
              setLocalError(missing)
              return
            }
            setLocalError(null)
            quiet(async () => {
              await window.nest.saveToken({ clientSecret, refreshToken, clientId, projectId })
              setClientSecret('')
              setRefreshToken('')
            })
          }}
        >
          Save and connect
        </button>
      </form>
      {state.authBusy ? <p className="busy">{state.authBusy}</p> : null}
      {message ? <p className="form-error">{message}</p> : null}
      {busy ? (
        <button type="button" className="text-button cancel" onClick={() => quiet(() => window.nest.cancelSignIn())}>
          Cancel sign-in
        </button>
      ) : null}
      <p className="fine">
        Create your own project (see the README). Add <code>{state.redirectUri}</code> to that OAuth client. The consent
        screen must be In production, or Google expires refresh tokens after 7 days.
      </p>
    </main>
  )
}

function missingConnectFields(
  projectId: string,
  clientId: string,
  clientSecret: string,
  refreshToken?: string,
): string | null {
  if (!projectId.trim()) return 'Enter your Device Access project id.'
  if (!clientId.trim()) return 'Enter your OAuth client id.'
  if (!clientSecret.trim()) return 'Enter the OAuth client secret.'
  if (refreshToken !== undefined && !refreshToken.trim()) return 'Enter the client secret and refresh token.'
  return null
}

function Field({
  label,
  value,
  onChange,
  secret = false,
  autoComplete,
  placeholder,
  trailing,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  secret?: boolean
  autoComplete?: string
  placeholder?: string
  trailing?: ReactNode
}) {
  return (
    <label className="input">
      <span>{label}</span>
      <span className="input-row">
        <input
          value={value}
          type={secret ? 'password' : 'text'}
          autoComplete={autoComplete}
          placeholder={placeholder}
          spellCheck={false}
          onChange={(event) => onChange(event.target.value)}
        />
        {trailing}
      </span>
    </label>
  )
}
