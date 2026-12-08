import { describe, expect, it } from 'vitest'
import { listenForAuthCode } from '../src/main/oauth-server'

describe('loopback sign-in', () => {
  it('returns the authorization code and does not echo it in the page', async () => {
    const listener = await listenForAuthCode({ preferredPort: 0, state: 'expected', timeoutMs: 2_000 })
    const response = await fetch(`http://127.0.0.1:${listener.port}/callback?code=secret-code&state=expected`)
    const html = await response.text()
    await expect(listener.code).resolves.toBe('secret-code')
    expect(html).not.toContain('secret-code')
    expect(html).toContain('close this tab')
  })

  it('rejects a redirect whose state does not match', async () => {
    const listener = await listenForAuthCode({ preferredPort: 0, state: 'expected', timeoutMs: 2_000 })
    const pending = listener.code
    await fetch(`http://127.0.0.1:${listener.port}/callback?code=secret-code&state=nope`)
    await expect(pending).rejects.toThrow(/did not match/)
  })

  it('times out', async () => {
    const listener = await listenForAuthCode({ preferredPort: 0, state: 'expected', timeoutMs: 30 })
    await expect(listener.code).rejects.toThrow(/timed out/)
  })
})
