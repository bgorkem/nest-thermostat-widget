import { describe, expect, it } from 'vitest'
import { buildSetHeat, buildSetMode } from '../src/shared/commands'
import { createDemoDevices, DemoFleet } from '../src/main/demo'

describe('demo fleet', () => {
  it('matches the downstairs heat-only sample', () => {
    const [downstairs] = createDemoDevices('heating')
    expect(downstairs).toMatchObject({
      room: 'Downstairs',
      ambientTemperatureCelsius: 20.75,
      ambientHumidityPercent: 49,
      hvacStatus: 'HEATING',
      mode: 'HEAT',
      heatCelsius: 21.05,
      connectivity: 'ONLINE',
    })
  })

  it('applies one heat command and rejects control while offline', () => {
    const fleet = new DemoFleet(createDemoDevices('normal'))
    const device = fleet.list()[0]
    expect(device).toBeDefined()
    if (!device) return
    fleet.execute(device.resourceName, buildSetHeat(21.55))
    expect(fleet.list()[0]?.heatCelsius).toBe(21.55)
    expect(fleet.list()[0]?.hvacStatus).toBe('HEATING')

    const offline = new DemoFleet(createDemoDevices('offline'))
    const downstairs = offline.list()[0]
    expect(downstairs?.connectivity).toBe('OFFLINE')
    expect(() => {
      if (!downstairs) throw new Error('missing')
      offline.execute(downstairs.resourceName, buildSetMode('OFF'))
    }).toThrow(/offline/)
  })
})
