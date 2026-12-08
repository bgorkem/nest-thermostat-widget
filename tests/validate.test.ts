import { describe, expect, it } from 'vitest'
import { requireClientId, requireProjectId } from '../src/main/validate'

describe('requireProjectId', () => {
  it('requires a Device Access project id instead of a built-in default', () => {
    expect(() => requireProjectId('')).toThrow(/project id/)
    expect(() => requireProjectId(undefined)).toThrow(/project id/)
    expect(requireProjectId('  abcdefgh  ')).toBe('abcdefgh')
    expect(requireProjectId('', 'abcdefgh-1234')).toBe('abcdefgh-1234')
  })
})

describe('requireClientId', () => {
  it('requires an OAuth client id instead of a built-in default', () => {
    expect(() => requireClientId('')).toThrow(/client id/)
    expect(() => requireClientId(undefined)).toThrow(/client id/)
    expect(requireClientId('1234567890-abc.apps.googleusercontent.com')).toBe(
      '1234567890-abc.apps.googleusercontent.com',
    )
  })
})
