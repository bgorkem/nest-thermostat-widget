import { roundToHalfDegree } from './commands'

export function formatCelsius(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return (Math.round(value * 10) / 10).toFixed(1)
}

export function formatSetpoint(value: number): string {
  if (!Number.isFinite(value)) return '—'
  const snapped = roundToHalfDegree(value)
  return Number.isInteger(snapped) ? String(snapped) : snapped.toFixed(1)
}

export function formatHumidity(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return String(Math.round(value))
}

export function ageLabel(readingAt: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - readingAt) / 1000))
  if (seconds < 45) return 'Just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  return `${hours}h ago`
}

export function isStale(readingAt: number | undefined, now: number, intervalMs: number): boolean {
  if (readingAt === undefined) return false
  return now - readingAt > intervalMs * 2
}
