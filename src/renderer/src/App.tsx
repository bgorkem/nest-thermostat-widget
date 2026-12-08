import { useEffect } from 'react'
import type { AppState } from '../../shared/types'
import { Setup } from './Setup'
import { useNestState } from './use-nest'
import { Widget } from './Widget'

export function App() {
  const state = useNestState()

  useEffect(() => {
    if (!state) return
    const frame = requestAnimationFrame(() => {
      void window.nest.painted()
    })
    return () => cancelAnimationFrame(frame)
  }, [state])

  const body = renderBody(state)
  if (state?.framed) return <div className="desktop">{body}</div>
  return body
}

function renderBody(state: AppState | null) {
  if (!state || state.phase === 'loading') {
    return (
      <main className="shell">
        <p className="loading">Connecting</p>
      </main>
    )
  }
  if (state.phase === 'setup') return <Setup state={state} />
  if (state.phase === 'reauth') return <Setup state={state} reauth />
  if (state.phase === 'error' && !state.snapshot) return <Problem state={state} />
  return <Widget state={state} />
}

function Problem({ state }: { state: AppState }) {
  return (
    <main className={`shell platform-${state.platform}`}>
      <header className="top">
        <p className="room-name">Nest</p>
      </header>
      <div className="readout">
        <p className="problem-title">Can’t reach the thermostat</p>
        <p className="problem-copy">{state.error ?? 'Something went wrong.'}</p>
      </div>
      <button type="button" className="primary" onClick={() => void window.nest.refresh()}>
        Try again
      </button>
    </main>
  )
}
