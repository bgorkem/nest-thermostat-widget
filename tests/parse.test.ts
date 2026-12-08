import { describe, expect, it } from 'vitest'
import { parseDeviceList } from '../src/shared/parse'

const downstairs = {
  name: 'enterprises/01b89564-a122-4435-a470-f1c6855cb8ac/devices/DEVICE_ID',
  type: 'sdm.devices.types.THERMOSTAT',
  traits: {
    'sdm.devices.traits.Info': { customName: '' },
    'sdm.devices.traits.Humidity': { ambientHumidityPercent: 49 },
    'sdm.devices.traits.Connectivity': { status: 'ONLINE' },
    'sdm.devices.traits.Fan': { timerMode: 'OFF' },
    'sdm.devices.traits.ThermostatMode': {
      mode: 'HEAT',
      availableModes: ['HEAT', 'OFF'],
    },
    'sdm.devices.traits.ThermostatEco': {
      availableModes: ['OFF', 'MANUAL_ECO'],
      mode: 'OFF',
      heatCelsius: 12.36,
      coolCelsius: 28.5,
    },
    'sdm.devices.traits.ThermostatHvac': { status: 'HEATING' },
    'sdm.devices.traits.ThermostatTemperatureSetpoint': { heatCelsius: 21.05 },
    'sdm.devices.traits.Temperature': { ambientTemperatureCelsius: 20.75 },
  },
  parentRelations: [
    {
      parent: 'enterprises/01b89564-a122-4435-a470-f1c6855cb8ac/structures/s/rooms/r',
      displayName: 'Downstairs',
    },
  ],
}

describe('parseDeviceList', () => {
  it('reads the heat-only thermostat traits and ignores eco setpoints', () => {
    const [device] = parseDeviceList({ devices: [downstairs] })
    expect(device).toMatchObject({
      id: 'DEVICE_ID',
      label: 'Downstairs',
      room: 'Downstairs',
      connectivity: 'ONLINE',
      ambientTemperatureCelsius: 20.75,
      ambientHumidityPercent: 49,
      hvacStatus: 'HEATING',
      mode: 'HEAT',
      availableModes: ['HEAT', 'OFF'],
      ecoMode: 'OFF',
      availableEcoModes: ['OFF', 'MANUAL_ECO'],
      heatCelsius: 21.05,
      supportsHeat: true,
      supportsCool: false,
    })
    expect(device?.coolCelsius).toBeUndefined()
  })

  it('keeps cool and heat-cool setpoints when those modes exist', () => {
    const [device] = parseDeviceList({
      devices: [
        {
          name: 'enterprises/p/devices/upstairs',
          type: 'sdm.devices.types.THERMOSTAT',
          traits: {
            'sdm.devices.traits.ThermostatMode': {
              mode: 'HEATCOOL',
              availableModes: ['HEAT', 'COOL', 'HEATCOOL', 'OFF'],
            },
            'sdm.devices.traits.ThermostatTemperatureSetpoint': {
              heatCelsius: 18,
              coolCelsius: 24.5,
            },
            'sdm.devices.traits.ThermostatHvac': { status: 'COOLING' },
            'sdm.devices.traits.Connectivity': { status: 'OFFLINE' },
          },
          parentRelations: [{ displayName: 'Upstairs' }],
        },
      ],
    })
    expect(device).toMatchObject({
      room: 'Upstairs',
      mode: 'HEATCOOL',
      hvacStatus: 'COOLING',
      connectivity: 'OFFLINE',
      heatCelsius: 18,
      coolCelsius: 24.5,
      supportsHeat: true,
      supportsCool: true,
    })
  })

  it('skips cameras and other non-thermostats', () => {
    const devices = parseDeviceList({
      devices: [
        { name: 'enterprises/p/devices/cam', type: 'sdm.devices.types.CAMERA', traits: {} },
        { name: 'enterprises/p/devices/bell', type: 'sdm.devices.types.DOORBELL', traits: {} },
        downstairs,
      ],
    })
    expect(devices.map((device) => device.id)).toEqual(['DEVICE_ID'])
  })

  it('rejects a malformed device list', () => {
    expect(() => parseDeviceList({ devices: {} })).toThrow(/malformed/)
    expect(parseDeviceList({})).toEqual([])
  })

  it('prefers a custom name over the room', () => {
    const [device] = parseDeviceList({
      devices: [
        {
          ...downstairs,
          traits: {
            ...downstairs.traits,
            'sdm.devices.traits.Info': { customName: 'Hall' },
          },
        },
      ],
    })
    expect(device?.label).toBe('Hall')
    expect(device?.room).toBe('Downstairs')
  })
})
