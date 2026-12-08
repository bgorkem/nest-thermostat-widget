import { describe, expect, it } from 'vitest'
import { ageLabel, formatCelsius, formatSetpoint, isStale } from '../src/shared/format'
import { errorMessage, redact } from '../src/main/redact'
import { requireClientSecret, requireRefreshToken } from '../src/main/validate'

describe('display formatting', () => {
  it('rounds temperatures to one decimal', () => {
    expect(formatCelsius(20.75)).toBe('20.8')
    expect(formatCelsius(21.05)).toBe('21.1')
    expect(formatCelsius(21)).toBe('21.0')
  })

  it('shows setpoints on the half-degree grid', () => {
    expect(formatSetpoint(20.9)).toBe('21')
    expect(formatSetpoint(21)).toBe('21')
    expect(formatSetpoint(21.24)).toBe('21')
    expect(formatSetpoint(21.25)).toBe('21.5')
    expect(formatSetpoint(21.5)).toBe('21.5')
  })

  it('marks a reading stale after two missed polls', () => {
    expect(isStale(1_000, 122_000, 60_000)).toBe(true)
    expect(isStale(1_000, 100_000, 60_000)).toBe(false)
    expect(ageLabel(0, 90_000)).toBe('2m ago')
  })
})

describe('secret handling', () => {
  it('redacts bearer tokens and form secrets', () => {
    const raw = 'Authorization Bearer ya29.abcd refresh_token=1//secret client_secret=GOCSPX-secret'
    const clean = redact(raw)
    expect(clean).not.toContain('ya29.abcd')
    expect(clean).not.toContain('1//secret')
    expect(clean).not.toContain('GOCSPX-secret')
    expect(errorMessage(new Error(raw))).not.toContain('GOCSPX-secret')
  })

  it('rejects whitespace in secrets instead of storing them', () => {
    expect(() => requireClientSecret('has space')).toThrow(/secret/)
    expect(() => requireRefreshToken('short')).toThrow(/token/)
  })
})
