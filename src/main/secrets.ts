import { app, safeStorage } from 'electron'
import { chmodSync, existsSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export interface StoredCredentials {
  clientSecret: string
  refreshToken: string
}

const FILE_NAME = 'credentials.bin'

/**
 * Ciphertext lives in the app's user-data folder. The encryption key is held
 * by the OS (Keychain, DPAPI, or libsecret). The plaintext is never written.
 * On Linux the basic_text backend is a plaintext fallback, so it is refused.
 * getSelectedStorageBackend exists only on Linux; calling it on macOS throws.
 */
export function encryptionAvailable(): boolean {
  return canStoreCredentials(process.platform, safeStorage)
}

export function canStoreCredentials(
  platform: NodeJS.Platform,
  storage: {
    isEncryptionAvailable: () => boolean
    getSelectedStorageBackend?: () => string
  },
): boolean {
  if (!storage.isEncryptionAvailable()) return false
  if (platform !== 'linux') return true
  const backend = storage.getSelectedStorageBackend?.()
  return backend !== undefined && backend !== 'basic_text'
}

export function loadCredentials(): StoredCredentials | null {
  const path = credentialsPath()
  if (!existsSync(path)) return null
  assertEncryption()
  let parsed: unknown
  try {
    parsed = JSON.parse(safeStorage.decryptString(readFileSync(path))) as unknown
  } catch {
    throw new Error('Saved credentials could not be decrypted. Sign in again.')
  }
  if (!isCredential(parsed)) throw new Error('Saved credentials were unreadable. Sign in again.')
  return parsed
}

export function saveCredentials(credentials: StoredCredentials): void {
  assertEncryption()
  const encrypted = safeStorage.encryptString(
    JSON.stringify({
      clientSecret: credentials.clientSecret,
      refreshToken: credentials.refreshToken,
    }),
  )
  const path = credentialsPath()
  const temporary = `${path}.tmp`
  writeFileSync(temporary, encrypted, { mode: 0o600 })
  try {
    chmodSync(temporary, 0o600)
  } catch {
    // Windows has no POSIX mode bits.
  }
  renameSync(temporary, path)
}

export function clearCredentials(): void {
  const path = credentialsPath()
  if (existsSync(path)) unlinkSync(path)
}

function credentialsPath(): string {
  return join(app.getPath('userData'), FILE_NAME)
}

function assertEncryption(): void {
  if (!encryptionAvailable()) {
    throw new Error('OS keychain encryption is unavailable. Credentials were not stored.')
  }
}

function isCredential(value: unknown): value is StoredCredentials {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.clientSecret === 'string' &&
    record.clientSecret.length > 0 &&
    typeof record.refreshToken === 'string' &&
    record.refreshToken.length > 0
  )
}
