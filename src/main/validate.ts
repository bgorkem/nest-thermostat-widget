import { MAX_POLL_INTERVAL_SEC, MIN_POLL_INTERVAL_SEC } from '../shared/constants'
import type { EcoModeName, SettingsPatch, ThermostatModeName, WindowMode } from '../shared/types'

const PROJECT_ID = /^[A-Za-z0-9_-]{8,128}$/
const CLIENT_ID = /^[^\s]{10,220}$/
const SECRET = /^[^\s]{8,512}$/
const REFRESH_TOKEN = /^[^\s]{20,2048}$/
const MODES = new Set<ThermostatModeName>(['HEAT', 'COOL', 'HEATCOOL', 'OFF'])
const ECO = new Set<EcoModeName>(['OFF', 'MANUAL_ECO'])

export function requireProjectId(value: unknown, fallback = ''): string {
  const candidate = typeof value === 'string' && value.trim() ? value.trim() : fallback.trim()
  if (!candidate) throw new Error('Enter your Device Access project id.')
  if (!PROJECT_ID.test(candidate)) throw new Error('Project id looks wrong.')
  return candidate
}

export function requireClientId(value: unknown, fallback = ''): string {
  const candidate = typeof value === 'string' && value.trim() ? value.trim() : fallback.trim()
  if (!candidate) throw new Error('Enter your OAuth client id.')
  if (!CLIENT_ID.test(candidate)) throw new Error('OAuth client id looks wrong.')
  return candidate
}

export function requireClientSecret(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Enter the OAuth client secret.')
  const trimmed = value.trim()
  if (!SECRET.test(trimmed)) throw new Error('Client secret looks wrong.')
  return trimmed
}

export function optionalClientSecret(value: unknown): string | undefined {
  if (value === undefined || value === '') return undefined
  return requireClientSecret(value)
}

export function requireRefreshToken(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Enter a refresh token.')
  const trimmed = value.trim()
  if (!REFRESH_TOKEN.test(trimmed)) throw new Error('Refresh token looks wrong.')
  return trimmed
}

export function requireDirection(value: unknown): -1 | 1 {
  if (value === -1 || value === 1) return value
  throw new Error('Invalid setpoint step.')
}

export function requireMode(value: unknown): ThermostatModeName {
  if (typeof value === 'string' && MODES.has(value as ThermostatModeName)) return value as ThermostatModeName
  throw new Error('Unknown thermostat mode.')
}

export function requireEco(value: unknown): EcoModeName {
  if (typeof value === 'string' && ECO.has(value as EcoModeName)) return value as EcoModeName
  throw new Error('Unknown eco mode.')
}

export function requireDeviceId(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Unknown thermostat.')
  const trimmed = value.trim()
  if (trimmed.length < 1 || trimmed.length > 256 || /[\s/?#]/.test(trimmed)) {
    throw new Error('Unknown thermostat.')
  }
  return trimmed
}

export function requireWindowMode(value: unknown): WindowMode {
  if (value === 'normal' || value === 'floating' || value === 'desktop') return value
  throw new Error('Unknown window mode.')
}

export function requirePollInterval(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new Error('Poll interval must be a whole number of seconds.')
  }
  if (value < MIN_POLL_INTERVAL_SEC || value > MAX_POLL_INTERVAL_SEC) {
    throw new Error(
      `Poll interval must be between ${MIN_POLL_INTERVAL_SEC} and ${MAX_POLL_INTERVAL_SEC} seconds.`,
    )
  }
  return value
}

export function sanitizeSettingsPatch(patch: unknown): SettingsPatch {
  if (typeof patch !== 'object' || patch === null) throw new Error('Settings update was empty.')
  const record = patch as Record<string, unknown>
  const next: SettingsPatch = {}
  if ('projectId' in record) next.projectId = requireProjectId(record.projectId)
  if ('clientId' in record) next.clientId = requireClientId(record.clientId)
  if ('deviceId' in record) next.deviceId = requireDeviceId(record.deviceId)
  if ('pollIntervalSec' in record) next.pollIntervalSec = requirePollInterval(record.pollIntervalSec)
  if ('windowMode' in record) next.windowMode = requireWindowMode(record.windowMode)
  return next
}
