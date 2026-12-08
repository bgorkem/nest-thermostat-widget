import { afterEach, describe, expect, it, vi } from 'vitest'
import { TOKEN_ENDPOINT } from '../src/shared/constants'
import { AccessTokenStore, exchangeAuthorizationCode, RefreshTokenRejectedError } from '../src/main/sdm/token'

const refreshToken = '1//refresh-token-value-not-for-logs'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('AccessTokenStore', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('refreshes with the refresh token and reuses the access token until the skew window', async () => {
    let now = 1_000_000
    const fetchMock = vi.fn(async (_input: Parameters<typeof fetch>[0], _init?: RequestInit) =>
      jsonResponse(200, { access_token: 'access-1', expires_in: 3600, token_type: 'Bearer' }),
    )
    const store = new AccessTokenStore({
      fetch: fetchMock,
      clientId: 'client',
      clientSecret: 'secret',
      refreshToken,
      now: () => now,
      skewMs: 60_000,
    })

    await expect(store.getAccessToken()).resolves.toBe('access-1')
    now += 1_000
    await expect(store.getAccessToken()).resolves.toBe('access-1')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    now = 1_000_000 + 3_600_000 - 60_000
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { access_token: 'access-2', expires_in: 3600 }))
    await expect(store.getAccessToken()).resolves.toBe('access-2')
    expect(fetchMock).toHaveBeenCalledTimes(2)

    const [, init] = fetchMock.mock.calls[0] ?? []
    const body = init?.body instanceof URLSearchParams ? init.body : new URLSearchParams(String(init?.body ?? ''))
    expect(fetchMock.mock.calls[0]?.[0]).toBe(TOKEN_ENDPOINT)
    expect(body.get('grant_type')).toBe('refresh_token')
    expect(body.get('refresh_token')).toBe(refreshToken)
    expect(body.get('client_secret')).toBe('secret')
  })

  it('raises invalid_grant without echoing the refresh token', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(400, {
        error: 'invalid_grant',
        error_description: 'Token has been expired or revoked.',
      }),
    )
    const store = new AccessTokenStore({
      fetch: fetchMock,
      clientId: 'client',
      clientSecret: 'secret',
      refreshToken,
    })
    const error = await store.getAccessToken().catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(RefreshTokenRejectedError)
    expect(error).toMatchObject({ code: 'invalid_grant' })
    expect(String(error)).not.toContain(refreshToken)
    expect(String(error)).not.toContain('secret')
  })

  it('exchanges an authorization code for a refresh token', async () => {
    const fetchMock = vi.fn(async (_input: Parameters<typeof fetch>[0], _init?: RequestInit) =>
      jsonResponse(200, { access_token: 'access', refresh_token: 'new-refresh-token-value', expires_in: 3599 }),
    )
    const tokens = await exchangeAuthorizationCode({
      fetch: fetchMock,
      clientId: 'client',
      clientSecret: 'secret',
      code: 'auth-code',
      redirectUri: 'http://localhost:47831/callback',
    })
    expect(tokens.refreshToken).toBe('new-refresh-token-value')
    const body = new URLSearchParams(String(fetchMock.mock.calls[0]?.[1]?.body ?? ''))
    expect(body.get('grant_type')).toBe('authorization_code')
    expect(body.get('code')).toBe('auth-code')
    expect(body.get('redirect_uri')).toBe('http://localhost:47831/callback')
  })

  it('explains a missing refresh token without returning the access token', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, { access_token: 'ya29.secret-access', expires_in: 3600 }))
    await expect(
      exchangeAuthorizationCode({
        fetch: fetchMock,
        clientId: 'client',
        clientSecret: 'secret',
        code: 'auth-code',
        redirectUri: 'http://localhost:47831/callback',
      }),
    ).rejects.toThrow(/refresh token/)
  })
})
