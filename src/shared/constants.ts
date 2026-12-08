export const DEFAULT_PROJECT_ID = '01b89564-a122-4435-a470-f1c6855cb8ac'
export const DEFAULT_CLIENT_ID =
  '137341263374-2460tia9aplqmfr4hnj3fd6hpu194abs.apps.googleusercontent.com'

export const SDM_SCOPE = 'https://www.googleapis.com/auth/sdm.service'
export const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'
export const SDM_API_BASE = 'https://smartdevicemanagement.googleapis.com/v1'
export const PARTNER_AUTH_HOST = 'https://nestservices.google.com'

export const OAUTH_REDIRECT_PORT = 47831
export const OAUTH_REDIRECT_PATH = '/callback'
export const OAUTH_PORT_ATTEMPTS = 10

export const DEFAULT_POLL_INTERVAL_SEC = 60
export const MIN_POLL_INTERVAL_SEC = 15
export const MAX_POLL_INTERVAL_SEC = 600
export const FOCUS_REFRESH_MIN_MS = 5_000

export const SETPOINT_STEP = 0.5
export const SETPOINT_MIN_C = 9
export const SETPOINT_MAX_C = 32
export const HEATCOOL_GAP_C = 1.5
export const SETPOINT_DEBOUNCE_MS = 400

export const WIDGET_WIDTH = 260
export const WIDGET_HEIGHT = 200
export const SETUP_WIDTH = 400
export const SETUP_HEIGHT = 620
export const REAUTH_WIDTH = 360
export const REAUTH_HEIGHT = 340

export const TRAIT = {
  info: 'sdm.devices.traits.Info',
  humidity: 'sdm.devices.traits.Humidity',
  connectivity: 'sdm.devices.traits.Connectivity',
  mode: 'sdm.devices.traits.ThermostatMode',
  eco: 'sdm.devices.traits.ThermostatEco',
  hvac: 'sdm.devices.traits.ThermostatHvac',
  setpoint: 'sdm.devices.traits.ThermostatTemperatureSetpoint',
  temperature: 'sdm.devices.traits.Temperature',
} as const

export const COMMAND = {
  setHeat: 'sdm.devices.commands.ThermostatTemperatureSetpoint.SetHeat',
  setCool: 'sdm.devices.commands.ThermostatTemperatureSetpoint.SetCool',
  setRange: 'sdm.devices.commands.ThermostatTemperatureSetpoint.SetRange',
  setMode: 'sdm.devices.commands.ThermostatMode.SetMode',
  setEco: 'sdm.devices.commands.ThermostatEco.SetMode',
} as const
