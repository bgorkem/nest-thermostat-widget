import type { CommandBody } from '../../shared/commands'
import { SDM_API_BASE } from '../../shared/constants'
import { parseDeviceList } from '../../shared/parse'
import type { ThermostatSnapshot } from '../../shared/types'
import { RefreshTokenRejectedError } from './token'
import { googleErrorCode, readJson, safeDescription } from './google'

const RESOURCE_NAME = /^enterprises\/[A-Za-z0-9_-]+\/devices\/[A-Za-z0-9._~+-]{1,256}$/

export class SdmClient {
  constructor(
    private readonly options: {
      fetch: typeof fetch
      projectId: string
      getAccessToken: () => Promise<string>
      forceRefresh: () => Promise<string>
    },
  ) {}

  async listThermostats(): Promise<ThermostatSnapshot[]> {
    const projectId = encodeURIComponent(this.options.projectId)
    const payload = await this.request('GET', `${SDM_API_BASE}/enterprises/${projectId}/devices`)
    return parseDeviceList(payload)
  }

  async execute(resourceName: string, body: CommandBody): Promise<void> {
    if (!RESOURCE_NAME.test(resourceName)) {
      throw new Error('Thermostat id was not a Smart Device Management resource name.')
    }
    await this.request('POST', `${SDM_API_BASE}/${resourceName}:executeCommand`, body)
  }

  private async request(method: 'GET' | 'POST', url: string, body?: CommandBody, allowRetry = true): Promise<unknown> {
    const token = await this.options.getAccessToken()
    let response: Response
    try {
      response = await this.options.fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      })
    } catch (error) {
      if (error instanceof RefreshTokenRejectedError) throw error
      throw new Error('Could not reach the Smart Device Management API.')
    }
    if (response.status === 401 && allowRetry) {
      await this.options.forceRefresh()
      return this.request(method, url, body, false)
    }
    const payload = await readJson(response)
    if (!response.ok) {
      const code = googleErrorCode(payload) ?? `http_${response.status}`
      const description = safeDescription(payload)
      throw new Error(description ? `Device request failed (${code}): ${description}` : `Device request failed (${code}).`)
    }
    return payload
  }
}
