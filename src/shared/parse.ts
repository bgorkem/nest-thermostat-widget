import { TRAIT } from './constants'
import { isRecord } from './guards'
import type {
  ConnectivityStatus,
  EcoModeName,
  HvacStatus,
  ThermostatModeName,
  ThermostatSnapshot,
} from './types'

const MODES = new Set<ThermostatModeName>(['HEAT', 'COOL', 'HEATCOOL', 'OFF'])
const ECO_MODES = new Set<EcoModeName>(['OFF', 'MANUAL_ECO'])
const HVAC = new Set<HvacStatus>(['OFF', 'HEATING', 'COOLING'])

export class DeviceListError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DeviceListError'
  }
}

export function parseDeviceList(payload: unknown): ThermostatSnapshot[] {
  if (!isRecord(payload)) {
    throw new DeviceListError('Device list was not an object.')
  }
  if (payload.devices === undefined) return []
  if (!Array.isArray(payload.devices)) {
    throw new DeviceListError('Device list was malformed.')
  }
  const thermostats: ThermostatSnapshot[] = []
  for (const device of payload.devices) {
    const parsed = parseDevice(device)
    if (parsed) thermostats.push(parsed)
  }
  return thermostats
}

export function parseDevice(device: unknown): ThermostatSnapshot | null {
  if (!isRecord(device)) return null
  if (typeof device.name !== 'string' || device.name.length === 0) return null
  const traits = isRecord(device.traits) ? device.traits : {}
  const modeTrait = trait(traits, TRAIT.mode)
  const hasThermostat = modeTrait !== undefined || device.type === 'sdm.devices.types.THERMOSTAT'
  if (!hasThermostat) return null

  const setpoint = trait(traits, TRAIT.setpoint)
  const temperature = trait(traits, TRAIT.temperature)
  const humidity = trait(traits, TRAIT.humidity)
  const connectivity = trait(traits, TRAIT.connectivity)
  const hvac = trait(traits, TRAIT.hvac)
  const eco = trait(traits, TRAIT.eco)
  const info = trait(traits, TRAIT.info)

  const availableModes = stringList(modeTrait?.availableModes).filter(isMode)
  const modeValue = modeTrait?.mode
  const mode = isMode(modeValue) ? modeValue : (availableModes[0] ?? 'OFF')
  const availableEcoModes = stringList(eco?.availableModes).filter(isEco)
  const ecoValue = eco?.mode
  const ecoMode = isEco(ecoValue) ? ecoValue : 'OFF'
  const heatCelsius = finite(setpoint?.heatCelsius)
  const coolCelsius = finite(setpoint?.coolCelsius)
  const ambient = finite(temperature?.ambientTemperatureCelsius)
  const humidityPercent = finite(humidity?.ambientHumidityPercent)
  const hvacValue = hvac?.status
  const supportsHeat =
    availableModes.includes('HEAT') || availableModes.includes('HEATCOOL') || heatCelsius !== undefined
  const supportsCool =
    availableModes.includes('COOL') || availableModes.includes('HEATCOOL') || coolCelsius !== undefined
  const room = roomName(device)
  const customName = typeof info?.customName === 'string' ? info.customName.trim() : ''

  return {
    id: deviceId(device.name),
    resourceName: device.name,
    label: customName || room || 'Thermostat',
    ...(room ? { room } : {}),
    connectivity: connectivityStatus(connectivity?.status),
    ...(ambient !== undefined ? { ambientTemperatureCelsius: ambient } : {}),
    ...(humidityPercent !== undefined ? { ambientHumidityPercent: humidityPercent } : {}),
    hvacStatus: isHvac(hvacValue) ? hvacValue : 'OFF',
    mode,
    availableModes: availableModes.length > 0 ? availableModes : [mode],
    ecoMode,
    availableEcoModes: availableEcoModes.length > 0 ? availableEcoModes : ['OFF'],
    ...(heatCelsius !== undefined ? { heatCelsius } : {}),
    ...(coolCelsius !== undefined ? { coolCelsius } : {}),
    supportsHeat,
    supportsCool,
  }
}

function trait(traits: Record<string, unknown>, name: string): Record<string, unknown> | undefined {
  const value = traits[name]
  return isRecord(value) ? value : undefined
}

function deviceId(resourceName: string): string {
  const marker = '/devices/'
  const index = resourceName.lastIndexOf(marker)
  return index === -1 ? resourceName : resourceName.slice(index + marker.length)
}

function roomName(device: Record<string, unknown>): string | undefined {
  if (!Array.isArray(device.parentRelations)) return undefined
  for (const relation of device.parentRelations) {
    if (!isRecord(relation)) continue
    if (typeof relation.displayName !== 'string') continue
    const name = relation.displayName.trim()
    if (name) return name
  }
  return undefined
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string')
}

function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function isMode(value: unknown): value is ThermostatModeName {
  return typeof value === 'string' && MODES.has(value as ThermostatModeName)
}

function isEco(value: unknown): value is EcoModeName {
  return typeof value === 'string' && ECO_MODES.has(value as EcoModeName)
}

function isHvac(value: unknown): value is HvacStatus {
  return typeof value === 'string' && HVAC.has(value as HvacStatus)
}

function connectivityStatus(value: unknown): ConnectivityStatus {
  if (value === 'ONLINE' || value === 'OFFLINE') return value
  return 'UNKNOWN'
}
