import { describe, expect, it } from 'vitest'
import { DEFAULT_CLIENT_ID, DEFAULT_PROJECT_ID, SDM_SCOPE } from '../src/shared/constants'
import { partnerConnectionUrl, redirectUri } from '../src/shared/oauth-url'

describe('partner connection url', () => {
  it('uses the Nest partner endpoint and offline consent', () => {
    const redirect = redirectUri(47831)
    const url = new URL(
      partnerConnectionUrl({
        projectId: DEFAULT_PROJECT_ID,
        clientId: DEFAULT_CLIENT_ID,
        redirectUri: redirect,
        state: 'state-token',
      }),
    )
    expect(url.origin).toBe('https://nestservices.google.com')
    expect(url.pathname).toBe(`/partnerconnections/${DEFAULT_PROJECT_ID}/auth`)
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:47831/callback')
    expect(url.searchParams.get('access_type')).toBe('offline')
    expect(url.searchParams.get('prompt')).toBe('consent')
    expect(url.searchParams.get('client_id')).toBe(DEFAULT_CLIENT_ID)
    expect(url.searchParams.get('response_type')).toBe('code')
    expect(url.searchParams.get('scope')).toBe(SDM_SCOPE)
    expect(url.searchParams.get('state')).toBe('state-token')
  })
})
