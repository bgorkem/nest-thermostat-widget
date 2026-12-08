import { TOKEN_ENDPOINT } from '../../shared/constants'
import { isRecord } from '../../shared/guards'
import { googleErrorCode, readJson, safeDescription } from './google'

export class RefreshTokenRejectedError extends Error {
  readonly code = 'invalid_grant' as const

  constructor() {
    super('Google rejected the refresh token.')
    this.name = 'RefreshTokenRejectedError'
  }
}

export interface AccessTokenStoreOptions {
  fetch: typeof fetch
  clientId: string
  clientSecret: string
  refreshToken: string
  now?: () => number
  skewMs?: number
}

interface CachedToken {
  token: string
  expiresAtMs: number
}

export class AccessTokenStore {
  private current: CachedToken | undefined

  constructor(private readonly options: AccessTokenStoreOptions) {}

  clear(): void {
    this.current = undefined
  }

  async getAccessToken(): Promise<string> {
    const skew = this.options.skewMs ?? 60_000
    if (this.current && this.current.expiresAtMs - skew > this.now()) {
      return this.current.token
    }
    return this.refresh()
  }

  async forceRefresh(): Promise<string> {
    this.current = undefined
    return this.refresh()
  }

  private async refresh(): Promise<string> {
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: this.options.refreshToken,
      client_id: this.options.clientId,
      client_secret: this.options.clientSecret,
    })
    let response: Response
    try {
      response = await this.options.fetch(TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      })
    } catch {
      throw new Error('Could not reach Google to refresh access.')
    }
    const payload = await readJson(response)
    if (!response.ok) {
      if (googleErrorCode(payload) === 'invalid_grant') throw new RefreshTokenRejectedError()
      const description = safeDescription(payload)
      throw new Error(
        description
          ? `Token refresh failed (${response.status}): ${description}`
          : `Token refresh failed (${response.status}).`,
      )
    }
    if (!isRecord(payload) || typeof payload.access_token !== 'string' || payload.access_token.length === 0) {
      throw new Error('Token response did not include an access token.')
    }
    const expiresIn = typeof payload.expires_in === 'number' && payload.expires_in > 0 ? payload.expires_in : 3600
    this.current = {
      token: payload.access_token,
      expiresAtMs: this.now() + expiresIn * 1000,
    }
    return payload.access_token
  }

  private now(): number {
    return this.options.now ? this.options.now() : Date.now()
  }
}

export async function exchangeAuthorizationCode(options: {
  fetch: typeof fetch
  clientId: string
  clientSecret: string
  code: string
  redirectUri: string
}): Promise<{ refreshToken: string; accessToken: string; expiresIn: number }> {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: options.code,
    client_id: options.clientId,
    client_secret: options.clientSecret,
    redirect_uri: options.redirectUri,
  })
  let response: Response
  try {
    response = await options.fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    })
  } catch {
    throw new Error('Could not reach Google to finish sign-in.')
  }
  const payload = await readJson(response)
  if (!response.ok) {
    if (googleErrorCode(payload) === 'invalid_grant') {
      throw new Error('The sign-in code was rejected. Start the sign-in again.')
    }
    const description = safeDescription(payload)
    throw new Error(description ? `Sign-in failed: ${description}` : `Sign-in failed (${response.status}).`)
  }
  if (!isRecord(payload) || typeof payload.access_token !== 'string') {
    throw new Error('Sign-in did not return an access token.')
  }
  if (typeof payload.refresh_token !== 'string' || payload.refresh_token.length === 0) {
    throw new Error(
      'Google did not return a refresh token. Remove the app’s access in your Google Account and sign in again.',
    )
  }
  const expiresIn = typeof payload.expires_in === 'number' && payload.expires_in > 0 ? payload.expires_in : 3600
  return { refreshToken: payload.refresh_token, accessToken: payload.access_token, expiresIn }
}
