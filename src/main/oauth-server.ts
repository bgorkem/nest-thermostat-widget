import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { OAUTH_PORT_ATTEMPTS, OAUTH_REDIRECT_PATH } from '../shared/constants'
import { redirectUri } from '../shared/oauth-url'

export class AuthCancelledError extends Error {
  constructor() {
    super('Sign-in cancelled.')
    this.name = 'AuthCancelledError'
  }
}

export interface OAuthListener {
  port: number
  redirectUri: string
  code: Promise<string>
  cancel: () => void
}

export async function listenForAuthCode(options: {
  preferredPort: number
  state: string
  timeoutMs: number
}): Promise<OAuthListener> {
  let settled = false
  const clock: { timer?: NodeJS.Timeout } = {}
  let resolveCode: (code: string) => void = () => {}
  let rejectCode: (error: Error) => void = () => {}
  const code = new Promise<string>((resolve, reject) => {
    resolveCode = resolve
    rejectCode = reject
  })
  // The promise is handed to the caller, which always handles it.
  code.catch(() => {})

  const finish = (error: Error | undefined, authCode?: string) => {
    if (settled) return
    settled = true
    clearTimeout(clock.timer)
    server.close()
    if (error) rejectCode(error)
    else if (authCode) resolveCode(authCode)
  }

  const server = createServer((request, response) => {
    handleRequest(request, response, options.state, finish)
  })

  const port = await bindLoopback(server, options.preferredPort)
  clock.timer = setTimeout(() => {
    finish(new Error('Sign-in timed out. Try again.'))
  }, options.timeoutMs)

  return {
    port,
    redirectUri: redirectUri(port),
    code,
    cancel: () => finish(new AuthCancelledError()),
  }
}

function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
  expectedState: string,
  finish: (error: Error | undefined, authCode?: string) => void,
): void {
  const urlText = request.url ?? ''
  if (urlText.length > 2048) {
    respond(response, 414, page('That sign-in redirect was too long.', true))
    request.destroy()
    return
  }
  let url: URL
  try {
    url = new URL(urlText, 'http://localhost')
  } catch {
    respond(response, 400, page('The sign-in redirect could not be read.', true))
    return
  }
  if (url.pathname !== OAUTH_REDIRECT_PATH) {
    respond(response, 404, page('Not found.', true))
    return
  }
  const oauthError = url.searchParams.get('error')
  const state = url.searchParams.get('state')
  const authCode = url.searchParams.get('code')
  if (oauthError) {
    respond(response, 400, page('Google did not grant access. You can close this tab.', true))
    finish(new Error('Google did not grant access.'))
    return
  }
  if (!state || state !== expectedState || !authCode) {
    respond(response, 400, page('The sign-in redirect did not match this app. You can close this tab.', true))
    finish(new Error('Sign-in redirect did not match this app.'))
    return
  }
  respond(response, 200, page('Nest is connected. You can close this tab and return to the widget.', false))
  finish(undefined, authCode)
}

async function bindLoopback(server: Server, preferredPort: number): Promise<number> {
  const ports =
    preferredPort === 0
      ? [0]
      : Array.from({ length: OAUTH_PORT_ATTEMPTS }, (_, index) => preferredPort + index)
  let lastError: unknown
  for (const port of ports) {
    try {
      await new Promise<void>((resolve, reject) => {
        const onError = (error: Error) => {
          server.off('listening', onListening)
          reject(error)
        }
        const onListening = () => {
          server.off('error', onError)
          resolve()
        }
        server.once('error', onError)
        server.once('listening', onListening)
        server.listen(port, '127.0.0.1')
      })
      const address = server.address()
      if (!address || typeof address === 'string') throw new Error('Sign-in server has no port.')
      return address.port
    } catch (error) {
      lastError = error
      const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : ''
      if (code !== 'EADDRINUSE') break
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Could not open the sign-in redirect.')
}

function respond(response: ServerResponse, status: number, html: string): void {
  response.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
  })
  response.end(html)
}

function page(message: string, failed: boolean): string {
  const title = failed ? 'Nest sign-in' : 'Connected'
  const safe = message
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
</head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;font-family:-apple-system,BlinkMacSystemFont,sans-serif;background:#f4f1ec;color:#1d1d1f">
  <main style="max-width:28rem;padding:32px;text-align:center">
    <h1 style="font-weight:560;font-size:22px">${title}</h1>
    <p>${safe}</p>
  </main>
</body>
</html>`
}
