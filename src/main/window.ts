import { BrowserWindow, screen, type Rectangle } from 'electron'
import { join } from 'node:path'
import {
  REAUTH_HEIGHT,
  REAUTH_WIDTH,
  SETUP_HEIGHT,
  SETUP_WIDTH,
  WIDGET_HEIGHT,
  WIDGET_WIDTH,
} from '../shared/constants'
import type { Phase, WindowMode } from '../shared/types'
import { loadSettings, updateSettings } from './settings'

export function createMainWindow(): BrowserWindow {
  const settings = loadSettings()
  const position = visiblePosition(settings.bounds)
  const window = new BrowserWindow({
    width: WIDGET_WIDTH,
    height: WIDGET_HEIGHT,
    ...(position ? { x: position.x, y: position.y } : {}),
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: true,
    backgroundColor: '#00000000',
    title: 'Nest Thermostat',
    acceptFirstMouse: true,
    ...(process.platform === 'darwin'
      ? { vibrancy: 'under-window' as const, visualEffectState: 'active' as const, roundedCorners: true }
      : {}),
    ...(process.platform === 'win32' ? { backgroundMaterial: 'acrylic' as const } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  })

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => {
    event.preventDefault()
  })

  let moveTimer: NodeJS.Timeout | undefined
  window.on('moved', () => {
    clearTimeout(moveTimer)
    moveTimer = setTimeout(() => {
      const bounds = window.getBounds()
      updateSettings({ bounds: { x: bounds.x, y: bounds.y } })
    }, 200)
  })

  applyWindowMode(window, settings.windowMode)
  return window
}

export function applyWindowMode(window: BrowserWindow, mode: WindowMode): void {
  if (window.isDestroyed()) return
  if (mode === 'floating') {
    window.setAlwaysOnTop(true, 'floating')
    window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    return
  }
  window.setAlwaysOnTop(false)
  // Electron's macOS/Linux `desktop` window type does not receive mouse events,
  // so the setpoint buttons would be dead. "Desktop" keeps the widget on every
  // Space at normal level, where other windows can cover it and clicks still land.
  window.setVisibleOnAllWorkspaces(mode === 'desktop', { visibleOnFullScreen: false })
}

export function syncWindowSize(window: BrowserWindow, phase: Phase, framed: boolean): void {
  if (window.isDestroyed()) return
  const target = targetSize(phase, framed)
  const bounds = window.getBounds()
  if (bounds.width === target.width && bounds.height === target.height) return
  const display = screen.getDisplayMatching(bounds)
  const maxX = display.workArea.x + display.workArea.width - target.width - 8
  const maxY = display.workArea.y + display.workArea.height - target.height - 8
  const x = Math.max(display.workArea.x + 8, Math.min(bounds.x, maxX))
  const y = Math.max(display.workArea.y + 8, Math.min(bounds.y, maxY))
  window.setBounds({ x, y, width: target.width, height: target.height })
}

export async function loadRenderer(window: BrowserWindow): Promise<void> {
  const devUrl = process.env.ELECTRON_RENDERER_URL
  if (devUrl) {
    await window.loadURL(devUrl)
    return
  }
  await window.loadFile(join(__dirname, '../renderer/index.html'))
}

function targetSize(phase: Phase, framed: boolean): { width: number; height: number } {
  if (framed) {
    if (phase === 'setup') return { width: 760, height: 820 }
    if (phase === 'reauth') return { width: 720, height: 640 }
    return { width: 640, height: 420 }
  }
  if (phase === 'setup') return { width: SETUP_WIDTH, height: SETUP_HEIGHT }
  if (phase === 'reauth') return { width: REAUTH_WIDTH, height: REAUTH_HEIGHT }
  return { width: WIDGET_WIDTH, height: WIDGET_HEIGHT }
}

function visiblePosition(bounds: { x: number; y: number } | undefined): { x: number; y: number } | undefined {
  if (!bounds) return undefined
  const fits = screen.getAllDisplays().some((display) => containsPoint(display.workArea, bounds))
  return fits ? bounds : undefined
}

function containsPoint(area: Rectangle, point: { x: number; y: number }): boolean {
  return (
    point.x >= area.x - 20 &&
    point.x < area.x + area.width - 40 &&
    point.y >= area.y - 20 &&
    point.y < area.y + area.height - 40
  )
}
