import { describe, expect, it, vi } from 'vitest'
import { COMMAND } from '../src/shared/constants'
import { SdmClient } from '../src/main/sdm/client'
import { RefreshTokenRejectedError } from '../src/main/sdm/token'

const device = {
  name: 'enterprises/project/devices/therm-1',
  type: 'sdm.devices.types.THERMOSTAT',
  traits: {
    'sdm.devices.traits.ThermostatMode': { mode: 'HEAT', availableModes: ['HEAT', 'OFF'] },
    'sdm.devices.traits.Temperature': { ambientTemperatureCelsius: 20.75 },
    'sdm.devices.traits.ThermostatTemperatureSetpoint': { heatCelsius: 21 },
  },
  parentRelations: [{ displayName: 'Downstairs' }],
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('SdmClient', () => {
  it('lists thermostats with a bearer token', async () => {
    const fetchMock = vi.fn(async (_input: Parameters<typeof fetch>[0], _init?: RequestInit) => json(200, { devices: [device] }))
    const client = new SdmClient({
      fetch: fetchMock,
      projectId: 'project',
      getAccessToken: async () => 'access-token',
      forceRefresh: async () => 'refreshed',
    })
    const devices = await client.listThermostats()
    expect(devices[0]?.room).toBe('Downstairs')
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://smartdevicemanagement.googleapis.com/v1/enterprises/project/devices',
    )
    const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers)
    expect(headers.get('Authorization')).toBe('Bearer access-token')
  })

  it('posts a heat setpoint command to the device resource', async () => {
    const fetchMock = vi.fn(async (_input: Parameters<typeof fetch>[0], _init?: RequestInit) => json(200, {}))
    const client = new SdmClient({
      fetch: fetchMock,
      projectId: 'project',
      getAccessToken: async () => 'access-token',
      forceRefresh: async () => 'refreshed',
    })
    await client.execute('enterprises/project/devices/therm-1', {
      command: COMMAND.setHeat,
      params: { heatCelsius: 21.5 },
    })
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://smartdevicemanagement.googleapis.com/v1/enterprises/project/devices/therm-1:executeCommand',
    )
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      command: COMMAND.setHeat,
      params: { heatCelsius: 21.5 },
    })
  })

  it('refreshes once after a 401 and retries', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(401, { error: { code: 401, status: 'UNAUTHENTICATED', message: 'bad' } }))
      .mockResolvedValueOnce(json(200, { devices: [device] }))
    const forceRefresh = vi.fn(async () => 'refreshed-token')
    let current = 'stale-token'
    const client = new SdmClient({
      fetch: fetchMock,
      projectId: 'project',
      getAccessToken: async () => current,
      forceRefresh: async () => {
        current = await forceRefresh()
        return current
      },
    })
    const devices = await client.listThermostats()
    expect(devices).toHaveLength(1)
    expect(forceRefresh).toHaveBeenCalledTimes(1)
    const headers = new Headers(fetchMock.mock.calls[1]?.[1]?.headers)
    expect(headers.get('Authorization')).toBe('Bearer refreshed-token')
  })

  it('does not loop when the retry is also unauthorized', async () => {
    const fetchMock = vi.fn(async () => json(401, { error: { status: 'UNAUTHENTICATED', message: 'still bad' } }))
    const client = new SdmClient({
      fetch: fetchMock,
      projectId: 'project',
      getAccessToken: async () => 'stale',
      forceRefresh: async () => 'still-stale',
    })
    await expect(client.listThermostats()).rejects.toThrow(/UNAUTHENTICATED/)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('surfaces an invalid refresh token from the token refresh', async () => {
    const client = new SdmClient({
      fetch: vi.fn(),
      projectId: 'project',
      getAccessToken: async () => {
        throw new RefreshTokenRejectedError()
      },
      forceRefresh: async () => 'unused',
    })
    await expect(client.listThermostats()).rejects.toBeInstanceOf(RefreshTokenRejectedError)
  })

  it('rejects a resource name that could change the request path', async () => {
    const fetchMock = vi.fn()
    const client = new SdmClient({
      fetch: fetchMock,
      projectId: 'project',
      getAccessToken: async () => 'token',
      forceRefresh: async () => 'token',
    })
    await expect(
      client.execute('enterprises/project/devices/../../other', {
        command: COMMAND.setMode,
        params: { mode: 'OFF' },
      }),
    ).rejects.toThrow(/resource name/)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
