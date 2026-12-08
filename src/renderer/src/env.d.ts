import type { NestBridge } from '../../shared/ipc'

declare global {
  interface Window {
    nest: NestBridge
  }
}

export {}
