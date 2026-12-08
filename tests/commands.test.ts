import { describe, expect, it } from 'vitest'
import {
  buildSetCool,
  buildSetEco,
  buildSetHeat,
  buildSetMode,
  planSetpointStep,
  stepSetpoint,
} from '../src/shared/commands'
import { COMMAND } from '../src/shared/constants'

describe('thermostat commands', () => {
  it('builds SetHeat, SetMode and SetEco payloads', () => {
    expect(buildSetHeat(21.05)).toEqual({
      command: COMMAND.setHeat,
      params: { heatCelsius: 21 },
    })
    expect(buildSetMode('HEAT')).toEqual({
      command: COMMAND.setMode,
      params: { mode: 'HEAT' },
    })
    expect(buildSetEco('MANUAL_ECO')).toEqual({
      command: COMMAND.setEco,
      params: { mode: 'MANUAL_ECO' },
    })
    expect(buildSetCool(24)).toEqual({
      command: COMMAND.setCool,
      params: { coolCelsius: 24 },
    })
  })

  it('snaps to half degrees before stepping', () => {
    expect(stepSetpoint(20.9, 1)).toBe(21.5)
    expect(stepSetpoint(20.9, -1)).toBe(20.5)
    expect(stepSetpoint(21, 1)).toBe(21.5)
    expect(stepSetpoint(21.5, 1)).toBe(22)
  })

  it('steps a heat setpoint by 0.5°C on the half-degree grid', () => {
    let heat = 20.9
    for (let count = 0; count < 3; count += 1) {
      const plan = planSetpointStep({
        mode: 'HEAT',
        ecoMode: 'OFF',
        connectivity: 'ONLINE',
        heatCelsius: heat,
        direction: 1,
      })
      heat = plan?.heatCelsius ?? heat
    }
    expect(heat).toBe(22.5)
    expect(stepSetpoint(22.5, -1)).toBe(22)
  })

  it('sends one heat target for the whole burst', () => {
    const plan = planSetpointStep({
      mode: 'HEAT',
      ecoMode: 'OFF',
      connectivity: 'ONLINE',
      heatCelsius: 22.4,
      direction: 1,
    })
    expect(plan?.command).toEqual({
      command: COMMAND.setHeat,
      params: { heatCelsius: 23 },
    })
  })

  it('clamps to the supported range', () => {
    expect(stepSetpoint(32, 1)).toBe(32)
    expect(stepSetpoint(9, -1)).toBe(9)
    expect(buildSetHeat(100).params.heatCelsius).toBe(32)
  })

  it('refuses setpoint changes while off, offline, or in eco', () => {
    const base = { mode: 'HEAT' as const, ecoMode: 'OFF' as const, connectivity: 'ONLINE' as const, heatCelsius: 21, direction: 1 as const }
    expect(planSetpointStep({ ...base, mode: 'OFF' })).toBeNull()
    expect(planSetpointStep({ ...base, connectivity: 'OFFLINE' })).toBeNull()
    expect(planSetpointStep({ ...base, ecoMode: 'MANUAL_ECO' })).toBeNull()
  })

  it('steps cool mode with SetCool', () => {
    const plan = planSetpointStep({
      mode: 'COOL',
      ecoMode: 'OFF',
      connectivity: 'ONLINE',
      coolCelsius: 24,
      direction: -1,
    })
    expect(plan).toEqual({
      command: { command: COMMAND.setCool, params: { coolCelsius: 23.5 } },
      coolCelsius: 23.5,
    })
  })

  it('keeps a gap between heat and cool in heat-cool mode', () => {
    const plan = planSetpointStep({
      mode: 'HEATCOOL',
      ecoMode: 'OFF',
      connectivity: 'ONLINE',
      heatCelsius: 22,
      coolCelsius: 23,
      direction: 1,
    })
    expect(plan?.command.command).toBe(COMMAND.setRange)
    expect(plan?.heatCelsius).toBe(22.5)
    expect(plan?.coolCelsius).toBe(24)
    expect((plan?.coolCelsius ?? 0) - (plan?.heatCelsius ?? 0)).toBeGreaterThanOrEqual(1.5)
  })
})
