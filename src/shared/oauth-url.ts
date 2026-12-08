import {
  OAUTH_REDIRECT_PATH,
  PARTNER_AUTH_HOST,
  SDM_SCOPE,
} from './constants'

export function redirectUri(port: number): string {
  return `http://localhost:${port}${OAUTH_REDIRECT_PATH}`
}

export function documentedRedirectUri(port: number): string {
  return redirectUri(port)
}

export function partnerConnectionUrl(options: {
  projectId: string
  clientId: string
  redirectUri: string
  state: string
}): string {
  const url = new URL(
    `${PARTNER_AUTH_HOST}/partnerconnections/${encodeURIComponent(options.projectId)}/auth`,
  )
  url.searchParams.set('redirect_uri', options.redirectUri)
  url.searchParams.set('access_type', 'offline')
  url.searchParams.set('prompt', 'consent')
  url.searchParams.set('client_id', options.clientId)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', SDM_SCOPE)
  url.searchParams.set('state', options.state)
  return url.toString()
}
