const BEARER = /Bearer\s+[A-Za-z0-9._~+/-]+=*/gi
const FORM_SECRET = /(refresh_token|client_secret|access_token|code)=([^&\s]+)/gi

export function redact(value: string): string {
  return value.replace(BEARER, 'Bearer [redacted]').replace(FORM_SECRET, '$1=[redacted]')
}

export function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : 'Something went wrong.'
  const clean = redact(message).replace(/\s+/g, ' ').trim()
  if (!clean) return 'Something went wrong.'
  if (clean.length > 240) return `${clean.slice(0, 237)}...`
  return clean
}
