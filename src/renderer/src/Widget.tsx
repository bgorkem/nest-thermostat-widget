import { useEffect, useState } from 'react'
import { ageLabel, formatCelsius, formatHumidity, formatSetpoint } from '../../shared/format'
import type { AppState, EcoModeName, ThermostatModeName, WindowMode } from '../../shared/types'
import { quiet } from './use-nest'

const POLL_OPTIONS = [
  { seconds: 30, label: '30s' },
  { seconds: 60, label: '60s' },
  { seconds: 120, label: '2m' },
  { seconds: 300, label: '5m' },
]

export function Widget({ state }: { state: AppState }) {
  const [sheet, setSheet] = useState(false)
  const [, setTick] = useState(0)
  const snapshot = state.snapshot

  useEffect(() => {
    const timer = setInterval(() => setTick((value) => value + 1), 30_000)
    return () => clearInterval(timer)
  }, [])

  if (!snapshot) {
    return (
      <main className={`shell platform-${state.platform}`}>
        <p className="loading">No thermostat</p>
      </main>
    )
  }

  const mode = state.optimistic?.mode ?? snapshot.mode
  const eco = state.optimistic?.ecoMode ?? snapshot.ecoMode
  const heat = state.optimistic?.heatCelsius ?? snapshot.heatCelsius
  const cool = state.optimistic?.coolCelsius ?? snapshot.coolCelsius
  const setpoint = mode === 'COOL' ? cool : heat
  const adjustable =
    snapshot.connectivity !== 'OFFLINE' && eco !== 'MANUAL_ECO' && mode !== 'OFF' && !state.pending.mode && !state.pending.eco
  const hvacClass =
    snapshot.hvacStatus === 'HEATING' ? 'is-heating' : snapshot.hvacStatus === 'COOLING' ? 'is-cooling' : ''
  const room = snapshot.room ?? snapshot.label
  const note = statusNote(state, mode, eco)
  const connection = connectionLabel(state)

  return (
    <main className={`shell platform-${state.platform} ${hvacClass} ${state.offline ? 'is-offline' : ''}`}>
      <header className="top">
        <div className="identity">
          {state.devices.length > 1 ? (
            <button type="button" className="room-name room-button" onClick={() => cycleDevice(state)}>
              {room}
            </button>
          ) : (
            <p className="room-name">{room}</p>
          )}
          {state.demo ? <span className="demo-tag">Demo</span> : null}
        </div>
        <div className="top-actions">
          <span className={`conn conn-${connection.kind}`}>
            <i />
            {connection.label}
          </span>
          <button
            type="button"
            className="icon-button"
            aria-label={sheet ? 'Close settings' : 'Settings'}
            aria-expanded={sheet}
            onClick={() => setSheet((open) => !open)}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </header>

      <div className="readout">
        <p className="ambient">
          <span className="value">
            {snapshot.ambientTemperatureCelsius === undefined ? '—' : formatCelsius(snapshot.ambientTemperatureCelsius)}
          </span>
          <span className="unit">°C</span>
        </p>
        <p className="meta">
          <span className={`hvac hvac-${snapshot.hvacStatus.toLowerCase()}`}>{snapshot.hvacStatus}</span>
          <span className="sep" aria-hidden="true">
            ·
          </span>
          <span>
            {snapshot.ambientHumidityPercent === undefined
              ? '— humidity'
              : `${formatHumidity(snapshot.ambientHumidityPercent)}% humidity`}
          </span>
        </p>
        <p className={`note ${note.kind}`}>{note.text || '\u00a0'}</p>
      </div>

      <div className={`stepper ${state.pending.setpoint ? 'is-pending' : ''}`}>
        <button type="button" aria-label="Decrease setpoint" disabled={!adjustable} onClick={() => quiet(() => window.nest.nudgeSetpoint(-1))}>
          −
        </button>
        <p className="setpoint" title={setpoint === undefined ? undefined : `${formatSetpoint(setpoint)} °C`}>
          <span>{setpoint === undefined ? '—' : formatSetpoint(setpoint)}</span>
          <small>{mode === 'COOL' ? 'cool' : 'heat'}</small>
        </p>
        <button type="button" aria-label="Increase setpoint" disabled={!adjustable} onClick={() => quiet(() => window.nest.nudgeSetpoint(1))}>
          +
        </button>
      </div>

      <div className="toggles">
        <button
          type="button"
          className={`toggle mode-${mode.toLowerCase()}`}
          disabled={state.offline || state.pending.mode}
          onClick={() => quiet(() => window.nest.setMode(nextMode(mode, snapshot.availableModes)))}
        >
          {mode === 'HEATCOOL' ? 'HEAT·COOL' : mode}
        </button>
        {snapshot.availableEcoModes.includes('MANUAL_ECO') ? (
          <button
            type="button"
            className={`toggle eco ${eco === 'MANUAL_ECO' ? 'is-on' : ''}`}
            aria-pressed={eco === 'MANUAL_ECO'}
            disabled={state.offline || state.pending.eco}
            onClick={() => quiet(() => window.nest.setEco(eco === 'MANUAL_ECO' ? 'OFF' : 'MANUAL_ECO'))}
          >
            Eco {eco === 'MANUAL_ECO' ? 'on' : 'off'}
          </button>
        ) : null}
      </div>

      {sheet ? <Sheet state={state} onClose={() => setSheet(false)} /> : null}
    </main>
  )
}

function Sheet({ state, onClose }: { state: AppState; onClose: () => void }) {
  return (
    <div className="sheet">
      <div className="sheet-head">
        <p>Widget</p>
        <button type="button" onClick={onClose}>
          Done
        </button>
      </div>
      <Segment
        label="Window"
        value={state.settings.windowMode}
        options={[
          { id: 'normal', label: 'Normal' },
          { id: 'floating', label: 'On top' },
          { id: 'desktop', label: 'Desktop' },
        ]}
        onChange={(mode) => quiet(() => window.nest.updateSettings({ windowMode: mode as WindowMode }))}
      />
      <Segment
        label="Refresh"
        value={String(state.settings.pollIntervalSec)}
        options={POLL_OPTIONS.map((option) => ({ id: String(option.seconds), label: option.label }))}
        onChange={(seconds) => quiet(() => window.nest.updateSettings({ pollIntervalSec: Number(seconds) }))}
      />
      {state.devices.length > 1 ? (
        <Segment
          label="Room"
          value={state.settings.deviceId ?? state.devices[0]?.id ?? ''}
          options={state.devices.map((device) => ({ id: device.id, label: device.room ?? device.label }))}
          onChange={(id) => quiet(() => window.nest.selectDevice(id))}
        />
      ) : null}
      <div className="sheet-links">
        <button type="button" onClick={() => quiet(() => window.nest.hide())}>
          Hide
        </button>
        {state.demo ? <span>Demo data</span> : (
          <button type="button" onClick={() => quiet(() => window.nest.signOut())}>
            Sign out
          </button>
        )}
      </div>
    </div>
  )
}

function Segment({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: Array<{ id: string; label: string }>
  onChange: (id: string) => void
}) {
  return (
    <div className="field">
      <p>{label}</p>
      <div className="segment" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={option.id === value}
            onClick={() => onChange(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function cycleDevice(state: AppState): void {
  if (state.devices.length < 2) return
  const current = state.settings.deviceId ?? state.devices[0]?.id
  const index = state.devices.findIndex((device) => device.id === current)
  const next = state.devices[(index + 1) % state.devices.length]
  if (next) quiet(() => window.nest.selectDevice(next.id))
}

function nextMode(current: ThermostatModeName, available: ThermostatModeName[]): ThermostatModeName {
  if (available.includes('HEAT') && available.includes('OFF') && available.length === 2) {
    return current === 'HEAT' ? 'OFF' : 'HEAT'
  }
  const index = available.indexOf(current)
  return available[(index + 1) % available.length] ?? current
}

function connectionLabel(state: AppState): { label: string; kind: string } {
  if (state.offline) return { label: 'Offline', kind: 'offline' }
  if (state.phase === 'ready' && state.error) return { label: 'Error', kind: 'bad' }
  if (state.stale && state.readingAt) return { label: ageLabel(state.readingAt, Date.now()), kind: 'stale' }
  return { label: 'Online', kind: 'ok' }
}

function statusNote(state: AppState, mode: ThermostatModeName, eco: EcoModeName): { text: string; kind: string } {
  if (state.offline) return { text: 'Showing the last reading', kind: 'muted' }
  if (eco === 'MANUAL_ECO') return { text: 'Eco is holding the temperature', kind: 'eco' }
  if (mode === 'OFF') return { text: 'Heat is off', kind: 'muted' }
  if (state.error) return { text: state.error, kind: 'bad' }
  if (state.stale) return { text: 'Reading is out of date', kind: 'stale' }
  return { text: '', kind: 'muted' }
}
