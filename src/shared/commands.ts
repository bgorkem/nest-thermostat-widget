import {
  COMMAND,
  HEATCOOL_GAP_C,
  SETPOINT_MAX_C,
  SETPOINT_MIN_C,
  SETPOINT_STEP,
} from './constants'
import type { ConnectivityStatus, EcoModeName, ThermostatModeName } from './types'

export interface CommandBody {
  command: string
  params: Record<string, string | number>
}

export interface SetpointPlan {
  command: CommandBody
  heatCelsius?: number
  coolCelsius?: number
}

export function roundHundredths(value: number): number {
  return Math.round(value * 100) / 100
}

export function clampSetpoint(value: number): number {
  const rounded = roundHundredths(value)
  return Math.min(SETPOINT_MAX_C, Math.max(SETPOINT_MIN_C, rounded))
}

export function stepSetpoint(current: number, direction: -1 | 1): number {
  const hundredths = Math.round(current * 100) + direction * SETPOINT_STEP * 100
  const clamped = Math.min(SETPOINT_MAX_C * 100, Math.max(SETPOINT_MIN_C * 100, hundredths))
  return clamped / 100
}

export function buildSetHeat(celsius: number): CommandBody {
  return {
    command: COMMAND.setHeat,
    params: { heatCelsius: clampSetpoint(celsius) },
  }
}

export function buildSetCool(celsius: number): CommandBody {
  return {
    command: COMMAND.setCool,
    params: { coolCelsius: clampSetpoint(celsius) },
  }
}

export function buildSetRange(heatCelsius: number, coolCelsius: number): CommandBody {
  let heat = clampSetpoint(heatCelsius)
  let cool = clampSetpoint(coolCelsius)
  if (cool - heat < HEATCOOL_GAP_C) {
    cool = clampSetpoint(heat + HEATCOOL_GAP_C)
    if (cool - heat < HEATCOOL_GAP_C) {
      heat = clampSetpoint(cool - HEATCOOL_GAP_C)
    }
  }
  return {
    command: COMMAND.setRange,
    params: { heatCelsius: heat, coolCelsius: cool },
  }
}

export function buildSetMode(mode: ThermostatModeName): CommandBody {
  return {
    command: COMMAND.setMode,
    params: { mode },
  }
}

export function buildSetEco(mode: EcoModeName): CommandBody {
  return {
    command: COMMAND.setEco,
    params: { mode },
  }
}

export function planSetpointStep(input: {
  mode: ThermostatModeName
  ecoMode: EcoModeName
  connectivity: ConnectivityStatus
  heatCelsius?: number
  coolCelsius?: number
  direction: -1 | 1
}): SetpointPlan | null {
  if (input.connectivity === 'OFFLINE') return null
  if (input.ecoMode === 'MANUAL_ECO') return null
  if (input.mode === 'OFF') return null

  if (input.mode === 'COOL') {
    const coolCelsius = stepSetpoint(input.coolCelsius ?? 24, input.direction)
    return { command: buildSetCool(coolCelsius), coolCelsius }
  }

  if (input.mode === 'HEATCOOL') {
    const heatCurrent = input.heatCelsius ?? 20
    const coolCurrent = input.coolCelsius ?? clampSetpoint(heatCurrent + HEATCOOL_GAP_C)
    let heatCelsius = stepSetpoint(heatCurrent, input.direction)
    let coolCelsius = coolCurrent
    if (coolCelsius - heatCelsius < HEATCOOL_GAP_C) {
      if (input.direction > 0) coolCelsius = clampSetpoint(heatCelsius + HEATCOOL_GAP_C)
      else heatCelsius = clampSetpoint(coolCelsius - HEATCOOL_GAP_C)
    }
    const command = buildSetRange(heatCelsius, coolCelsius)
    return {
      command,
      heatCelsius: Number(command.params.heatCelsius),
      coolCelsius: Number(command.params.coolCelsius),
    }
  }

  const heatCelsius = stepSetpoint(input.heatCelsius ?? 20, input.direction)
  return { command: buildSetHeat(heatCelsius), heatCelsius }
}
