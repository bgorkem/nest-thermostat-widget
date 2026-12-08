import { describe, expect, it } from 'vitest'
import { canStoreCredentials } from '../src/main/secrets'

function storage(available: boolean, backend?: string) {
  return {
    isEncryptionAvailable: () => available,
    ...(backend === undefined
      ? {}
      : {
          getSelectedStorageBackend: () => backend,
        }),
  }
}

describe('canStoreCredentials', () => {
  it('accepts the macOS keychain without calling the Linux password-store helper', () => {
    const backend = () => {
      throw new TypeError('electron.safeStorage.getSelectedStorageBackend is not a function')
    }
    expect(
      canStoreCredentials('darwin', {
        isEncryptionAvailable: () => true,
        getSelectedStorageBackend: backend,
      }),
    ).toBe(true)
  })

  it('accepts Windows DPAPI without a Linux backend', () => {
    expect(canStoreCredentials('win32', storage(true))).toBe(true)
  })

  it('refuses the Linux plaintext backend', () => {
    expect(canStoreCredentials('linux', storage(true, 'basic_text'))).toBe(false)
  })

  it('accepts a Linux keyring', () => {
    expect(canStoreCredentials('linux', storage(true, 'gnome_libsecret'))).toBe(true)
  })

  it('refuses Linux when the backend cannot be read', () => {
    expect(canStoreCredentials('linux', storage(true))).toBe(false)
  })

  it('refuses when the OS cannot encrypt', () => {
    expect(canStoreCredentials('darwin', storage(false))).toBe(false)
    expect(canStoreCredentials('linux', storage(false, 'gnome_libsecret'))).toBe(false)
  })
})
