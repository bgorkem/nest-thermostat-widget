import { describe, expect, it, vi } from 'vitest'
import { DebouncedCommand } from '../src/main/debounce'

describe('DebouncedCommand', () => {
  it('sends one command for a burst of updates', async () => {
    const sent: number[] = []
    const timers: Array<() => void> = []
    const queue = new DebouncedCommand<number>({
      delayMs: 400,
      send: async (value) => {
        sent.push(value)
      },
      schedule: (fn) => {
        timers.push(fn)
        return () => {
          const index = timers.indexOf(fn)
          if (index >= 0) timers.splice(index, 1)
        }
      },
    })

    queue.submit(21.55)
    queue.submit(22.05)
    queue.submit(22.55)
    expect(sent).toEqual([])
    expect(timers).toHaveLength(1)
    const flush = timers[0]
    expect(flush).toBeTypeOf('function')
    flush?.()
    await vi.waitFor(() => expect(sent).toEqual([22.55]))
  })

  it('drops the failed command so the caller can roll back', async () => {
    const errors: unknown[] = []
    let release: (() => void) | undefined
    const queue = new DebouncedCommand<string>({
      delayMs: 400,
      send: () =>
        new Promise((_resolve, reject) => {
          release = () => reject(new Error('nope'))
        }),
      schedule: (fn) => {
        fn()
        return () => {}
      },
      onError: (error) => errors.push(error),
    })
    queue.submit('21.5')
    release?.()
    await vi.waitFor(() => expect(errors).toHaveLength(1))
    expect(errors[0]).toMatchObject({ message: 'nope' })
  })

  it('sends a newer value submitted while a command is in flight', async () => {
    const sent: string[] = []
    let release: (() => void) | undefined
    const queued: Array<() => void> = []
    const queue = new DebouncedCommand<string>({
      delayMs: 10,
      send: (value) =>
        new Promise((resolve) => {
          sent.push(value)
          if (sent.length === 1) {
            release = () => resolve()
            return
          }
          resolve()
        }),
      schedule: (fn) => {
        queued.push(fn)
        return () => {
          const index = queued.indexOf(fn)
          if (index >= 0) queued.splice(index, 1)
        }
      },
    })
    queue.submit('first')
    queued.shift()?.()
    queue.submit('second')
    release?.()
    await Promise.resolve()
    expect(sent).toEqual(['first'])
    queued.shift()?.()
    await vi.waitFor(() => expect(sent).toEqual(['first', 'second']))
  })
})
