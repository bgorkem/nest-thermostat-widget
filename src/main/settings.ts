import { app } from 'electron'
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  DEFAULT_CLIENT_ID,
  DEFAULT_POLL_INTERVAL_SEC,
  DEFAULT_PROJECT_ID,
  MAX_POLL_INTERVAL_SEC,
  MIN_POLL_INTERVAL_SEC,
} from '../shared/constants'
import type { WindowMode } from '../shared/types'
import { isRecord } from '../shared/guards'

export interface StoredSettings {
  version: 1
  projectId: string
  clientId: string
  deviceId?: string
  pollIntervalSec: number
  windowMode: WindowMode
  bounds?: { x: number; y: number }
}

let cache: StoredSettings | null = null

export function loadSettings(): StoredSettings {
  if (!cache) cache = readFromDisk()
  return clone(cache)
}

export function updateSettings(patch: Partial<StoredSettings>): StoredSettings {
  const current = loadSettings()
  const next = normalize({ ...current, ...patch, version: 1 })
  cache = next
  writeToDisk(next)
  return clone(next)
}

export function defaultSettings(): StoredSettings {
  return {
    version: 1,
    projectId: DEFAULT_PROJECT_ID,
    clientId: DEFAULT_CLIENT_ID,
    pollIntervalSec: DEFAULT_POLL_INTERVAL_SEC,
    windowMode: 'desktop',
  }
}

function readFromDisk(): StoredSettings {
  const path = settingsPath()
  if (!existsSync(path)) return defaultSettings()
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'))
    return normalize(parsed)
  } catch {
    return defaultSettings()
  }
}

function writeToDisk(settings: StoredSettings): void {
  const path = settingsPath()
  mkdirSync(dirname(path), { recursive: true })
  const temporary = `${path}.tmp`
  writeFileSync(temporary, JSON.stringify(settings), { encoding: 'utf8', mode: 0o600 })
  try {
    chmodSync(temporary, 0o600)
  } catch {
    // Windows has no POSIX mode bits.
  }
  renameSync(temporary, path)
}

function settingsPath(): string {
  return join(app.getPath('userData'), 'settings.json')
}

function normalize(value: unknown): StoredSettings {
  const fallback = defaultSettings()
  if (!isRecord(value)) return fallback
  const windowMode = value.windowMode
  const poll = value.pollIntervalSec
  const bounds = isRecord(value.bounds) ? value.bounds : undefined
  const x = bounds && typeof bounds.x === 'number' ? bounds.x : undefined
  const y = bounds && typeof bounds.y === 'number' ? bounds.y : undefined
  return {
    version: 1,
    projectId:
      typeof value.projectId === 'string' && value.projectId.trim() ? value.projectId.trim() : fallback.projectId,
    clientId:
      typeof value.clientId === 'string' && value.clientId.trim() ? value.clientId.trim() : fallback.clientId,
    ...(typeof value.deviceId === 'string' && value.deviceId.trim() ? { deviceId: value.deviceId.trim() } : {}),
    pollIntervalSec:
      typeof poll === 'number' &&
      Number.isInteger(poll) &&
      poll >= MIN_POLL_INTERVAL_SEC &&
      poll <= MAX_POLL_INTERVAL_SEC
        ? poll
        : fallback.pollIntervalSec,
    windowMode: windowMode === 'normal' || windowMode === 'floating' || windowMode === 'desktop' ? windowMode : 'floating',
    ...(x !== undefined && y !== undefined && Number.isFinite(x) && Number.isFinite(y) ? { bounds: { x, y } } : {}),
  }
}

function clone(settings: StoredSettings): StoredSettings {
  return {
    ...settings,
    ...(settings.bounds ? { bounds: { ...settings.bounds } } : {}),
  }
}
