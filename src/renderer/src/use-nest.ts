import { useEffect, useState } from 'react'
import type { AppState } from '../../shared/types'

export function useNestState(): AppState | null {
  const [state, setState] = useState<AppState | null>(null)

  useEffect(() => {
    let alive = true
    void window.nest.getState().then((next) => {
      if (alive) setState(next)
    })
    const stop = window.nest.onState((next) => setState(next))
    return () => {
      alive = false
      stop()
    }
  }, [])

  return state
}

export function quiet(action: () => Promise<void>): void {
  void action().catch(() => {
    // The main process publishes the failure on the widget state.
  })
}
