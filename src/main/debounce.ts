export class DebouncedCommand<T> {
  private pending: T | undefined
  private cancelTimer: (() => void) | undefined
  private sending = false
  private rerun = false

  constructor(
    private readonly options: {
      delayMs: number
      send: (value: T) => Promise<void>
      schedule: (fn: () => void, ms: number) => () => void
      onError?: (error: unknown) => void
    },
  ) {}

  submit(value: T): void {
    this.pending = value
    this.arm()
  }

  reset(): void {
    this.cancelTimer?.()
    this.cancelTimer = undefined
    this.pending = undefined
  }

  private arm(): void {
    this.cancelTimer?.()
    this.cancelTimer = this.options.schedule(() => {
      this.cancelTimer = undefined
      void this.flush()
    }, this.options.delayMs)
  }

  private async flush(): Promise<void> {
    if (this.pending === undefined) return
    if (this.sending) {
      this.rerun = true
      return
    }
    const value = this.pending
    this.sending = true
    try {
      await this.options.send(value)
      if (this.pending === value) this.pending = undefined
    } catch (error) {
      if (this.pending === value) this.pending = undefined
      this.cancelTimer?.()
      this.cancelTimer = undefined
      this.rerun = false
      this.options.onError?.(error)
    } finally {
      this.sending = false
    }
    if (this.pending !== undefined && (this.rerun || this.cancelTimer === undefined)) {
      this.rerun = false
      if (this.cancelTimer === undefined) this.arm()
    }
  }
}
