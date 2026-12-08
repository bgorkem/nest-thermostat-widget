import { isRecord } from '../../shared/guards'

export async function readJson(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return {}
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new Error('Google returned a response that was not JSON.')
  }
}

export function googleErrorCode(payload: unknown): string | undefined {
  if (!isRecord(payload)) return undefined
  if (typeof payload.error === 'string' && payload.error.trim()) return payload.error.trim()
  if (isRecord(payload.error) && typeof payload.error.status === 'string' && payload.error.status.trim()) {
    return payload.error.status.trim()
  }
  return undefined
}

export function safeDescription(payload: unknown): string | undefined {
  if (!isRecord(payload)) return undefined
  const raw = descriptionText(payload)
  if (!raw) return undefined
  const trimmed = raw.trim().replace(/\s+/g, ' ').slice(0, 180)
  if (!trimmed) return undefined
  if (/ya29\.|1\/\/|refresh_token|client_secret|access_token|bearer\s/i.test(trimmed)) return undefined
  return trimmed
}

function descriptionText(payload: Record<string, unknown>): string | undefined {
  if (typeof payload.error_description === 'string') return payload.error_description
  if (isRecord(payload.error) && typeof payload.error.message === 'string') return payload.error.message
  return undefined
}
