import { COMMAND } from '../shared/constants'
import type { CommandBody } from '../shared/commands'
import type { DemoScene, ThermostatSnapshot } from '../shared/types'

export function readDemoScene(env: NodeJS.ProcessEnv = process.env): DemoScene | undefined {
  if (env.NEST_WIDGET_DEMO !== '1') return undefined
  const raw = env.NEST_WIDGET_DEMO_STATE ?? 'normal'
  if (raw === 'heating' || raw === 'offline' || raw === 'setup' || raw === 'reauth' || raw === 'normal') {
    return raw
  }
  return 'normal'
}

export function createDemoDevices(scene: DemoScene): ThermostatSnapshot[] {
  const offline = scene === 'offline'
  const heating = scene === 'heating'
  const downstairs: ThermostatSnapshot = {
    id: 'demo-downstairs',
    resourceName: 'enterprises/demo/devices/demo-downstairs',
    label: 'Downstairs',
    room: 'Downstairs',
    connectivity: offline ? 'OFFLINE' : 'ONLINE',
    ambientTemperatureCelsius: 20.75,
    ambientHumidityPercent: 49,
    hvacStatus: !offline && heating ? 'HEATING' : 'OFF',
    mode: 'HEAT',
    availableModes: ['HEAT', 'OFF'],
    ecoMode: 'OFF',
    availableEcoModes: ['OFF', 'MANUAL_ECO'],
    heatCelsius: 21.05,
    supportsHeat: true,
    supportsCool: false,
  }
  const upstairs: ThermostatSnapshot = {
    id: 'demo-upstairs',
    resourceName: 'enterprises/demo/devices/demo-upstairs',
    label: 'Upstairs',
    room: 'Upstairs',
    connectivity: 'ONLINE',
    ambientTemperatureCelsius: 23.4,
    ambientHumidityPercent: 41,
    hvacStatus: 'OFF',
    mode: 'COOL',
    availableModes: ['HEAT', 'COOL', 'HEATCOOL', 'OFF'],
    ecoMode: 'OFF',
    availableEcoModes: ['OFF', 'MANUAL_ECO'],
    heatCelsius: 18,
    coolCelsius: 24,
    supportsHeat: true,
    supportsCool: true,
  }
  return [downstairs, upstairs]
}

export class DemoFleet {
  constructor(private devices: ThermostatSnapshot[]) {}

  list(): ThermostatSnapshot[] {
    return this.devices.map((device) => ({
      ...device,
      availableModes: [...device.availableModes],
      availableEcoModes: [...device.availableEcoModes],
    }))
  }

  execute(resourceName: string, body: CommandBody): void {
    const device = this.devices.find((item) => item.resourceName === resourceName)
    if (!device) throw new Error('Demo thermostat was not found.')
    if (device.connectivity === 'OFFLINE') throw new Error('Thermostat is offline.')

    switch (body.command) {
      case COMMAND.setHeat: {
        if (device.mode !== 'HEAT' && device.mode !== 'HEATCOOL') {
          throw new Error('Heat setpoint needs heat mode.')
        }
        if (device.ecoMode === 'MANUAL_ECO') throw new Error('Turn eco off before changing the setpoint.')
        device.heatCelsius = numberParam(body.params.heatCelsius)
        this.syncHvac(device)
        return
      }
      case COMMAND.setCool: {
        if (device.mode !== 'COOL' && device.mode !== 'HEATCOOL') {
          throw new Error('Cool setpoint needs cool mode.')
        }
        if (device.ecoMode === 'MANUAL_ECO') throw new Error('Turn eco off before changing the setpoint.')
        device.coolCelsius = numberParam(body.params.coolCelsius)
        this.syncHvac(device)
        return
      }
      case COMMAND.setRange: {
        if (device.mode !== 'HEATCOOL') throw new Error('A range needs heat-cool mode.')
        if (device.ecoMode === 'MANUAL_ECO') throw new Error('Turn eco off before changing the setpoint.')
        device.heatCelsius = numberParam(body.params.heatCelsius)
        device.coolCelsius = numberParam(body.params.coolCelsius)
        this.syncHvac(device)
        return
      }
      case COMMAND.setMode: {
        const mode = body.params.mode
        if (mode !== 'HEAT' && mode !== 'COOL' && mode !== 'HEATCOOL' && mode !== 'OFF') {
          throw new Error('Unknown thermostat mode.')
        }
        if (!device.availableModes.includes(mode)) throw new Error('That mode is not available.')
        device.mode = mode
        this.syncHvac(device)
        return
      }
      case COMMAND.setEco: {
        const mode = body.params.mode
        if (mode !== 'OFF' && mode !== 'MANUAL_ECO') throw new Error('Unknown eco mode.')
        if (!device.availableEcoModes.includes(mode)) throw new Error('Eco is not available.')
        device.ecoMode = mode
        this.syncHvac(device)
        return
      }
      default:
        throw new Error('Unsupported thermostat command.')
    }
  }

  private syncHvac(device: ThermostatSnapshot): void {
    if (device.connectivity === 'OFFLINE' || device.mode === 'OFF' || device.ecoMode === 'MANUAL_ECO') {
      device.hvacStatus = 'OFF'
      return
    }
    const ambient = device.ambientTemperatureCelsius
    if (ambient === undefined) {
      device.hvacStatus = 'OFF'
      return
    }
    if ((device.mode === 'HEAT' || device.mode === 'HEATCOOL') && device.heatCelsius !== undefined) {
      device.hvacStatus = device.heatCelsius > ambient + 0.2 ? 'HEATING' : 'OFF'
      if (device.hvacStatus === 'HEATING') return
    }
    if ((device.mode === 'COOL' || device.mode === 'HEATCOOL') && device.coolCelsius !== undefined) {
      device.hvacStatus = device.coolCelsius < ambient - 0.2 ? 'COOLING' : 'OFF'
      return
    }
    device.hvacStatus = 'OFF'
  }
}

function numberParam(value: string | number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Setpoint was not a number.')
  return value
}
