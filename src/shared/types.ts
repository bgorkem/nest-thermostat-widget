export type ThermostatModeName = 'HEAT' | 'COOL' | 'HEATCOOL' | 'OFF'
export type EcoModeName = 'OFF' | 'MANUAL_ECO'
export type HvacStatus = 'OFF' | 'HEATING' | 'COOLING'
export type ConnectivityStatus = 'ONLINE' | 'OFFLINE' | 'UNKNOWN'
export type WindowMode = 'normal' | 'floating' | 'desktop'
export type Phase = 'loading' | 'setup' | 'reauth' | 'ready' | 'error'
export type DemoScene = 'normal' | 'heating' | 'offline' | 'setup' | 'reauth'

export interface ThermostatSnapshot {
  id: string
  resourceName: string
  label: string
  room?: string
  connectivity: ConnectivityStatus
  ambientTemperatureCelsius?: number
  ambientHumidityPercent?: number
  hvacStatus: HvacStatus
  mode: ThermostatModeName
  availableModes: ThermostatModeName[]
  ecoMode: EcoModeName
  availableEcoModes: EcoModeName[]
  heatCelsius?: number
  coolCelsius?: number
  supportsHeat: boolean
  supportsCool: boolean
}

export interface PublicSettings {
  projectId: string
  clientId: string
  deviceId?: string
  pollIntervalSec: number
  windowMode: WindowMode
}

export interface OptimisticOverlay {
  heatCelsius?: number
  coolCelsius?: number
  mode?: ThermostatModeName
  ecoMode?: EcoModeName
}

export interface DeviceSummary {
  id: string
  label: string
  room?: string
}

export interface AppState {
  phase: Phase
  demo: boolean
  framed: boolean
  platform: string
  settings: PublicSettings
  devices: DeviceSummary[]
  snapshot?: ThermostatSnapshot
  readingAt?: number
  stale: boolean
  offline: boolean
  error?: string
  reauthMessage?: string
  pending: {
    setpoint: boolean
    mode: boolean
    eco: boolean
  }
  optimistic?: OptimisticOverlay
  authBusy?: string
  authError?: string
  redirectUri: string
}

export interface SaveTokenInput {
  clientSecret: string
  refreshToken: string
  clientId?: string
  projectId?: string
}

export interface SignInInput {
  clientSecret?: string
  clientId?: string
  projectId?: string
}

export interface SettingsPatch {
  projectId?: string
  clientId?: string
  deviceId?: string
  pollIntervalSec?: number
  windowMode?: WindowMode
}
