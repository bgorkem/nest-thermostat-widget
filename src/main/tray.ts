import { app, Menu, nativeImage, Tray } from 'electron'
import { join } from 'node:path'
import { formatCelsius } from '../shared/format'
import type { AppState, WindowMode } from '../shared/types'

export interface TrayHandlers {
  onShow: () => void
  onHide: () => void
  onQuit: () => void
  onRefresh: () => void
  onSignOut: () => void
  onSelectDevice: (id: string) => void
  onWindowMode: (mode: WindowMode) => void
  onPoll: (seconds: number) => void
  isVisible: () => boolean
}

const POLL_OPTIONS = [
  { seconds: 30, label: '30 seconds' },
  { seconds: 60, label: '60 seconds' },
  { seconds: 120, label: '2 minutes' },
  { seconds: 300, label: '5 minutes' },
]

let tray: Tray | undefined

export function createTray(handlers: TrayHandlers): void {
  tray = new Tray(trayImage())
  tray.setToolTip('Nest Thermostat')
  if (process.platform !== 'darwin') {
    tray.on('click', () => {
      if (handlers.isVisible()) handlers.onHide()
      else handlers.onShow()
    })
  }
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Show', click: handlers.onShow },
      { label: 'Quit', click: handlers.onQuit },
    ]),
  )
}

export function updateTray(state: AppState, handlers: TrayHandlers): void {
  if (!tray) return
  const temperature = state.snapshot?.ambientTemperatureCelsius
  const room = state.snapshot?.room ?? state.snapshot?.label
  tray.setToolTip(temperature !== undefined && room ? `${room} · ${formatCelsius(temperature)}°C` : 'Nest Thermostat')
  const visible = handlers.isVisible()
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: visible ? 'Hide' : 'Show', click: visible ? handlers.onHide : handlers.onShow },
      { label: 'Refresh', enabled: state.phase === 'ready' || state.phase === 'error', click: handlers.onRefresh },
      { type: 'separator' },
      {
        label: 'Window',
        submenu: [
          radio('Normal', state.settings.windowMode === 'normal', () => handlers.onWindowMode('normal')),
          radio('Always on top', state.settings.windowMode === 'floating', () => handlers.onWindowMode('floating')),
          radio('Desktop', state.settings.windowMode === 'desktop', () => handlers.onWindowMode('desktop')),
        ],
      },
      {
        label: 'Poll interval',
        submenu: POLL_OPTIONS.map((option) =>
          radio(option.label, state.settings.pollIntervalSec === option.seconds, () => handlers.onPoll(option.seconds)),
        ),
      },
      ...(state.devices.length > 1
        ? [
            {
              label: 'Thermostat',
              submenu: state.devices.map((device) =>
                radio(device.room ?? device.label, state.settings.deviceId === device.id, () =>
                  handlers.onSelectDevice(device.id),
                ),
              ),
            },
          ]
        : []),
      { type: 'separator' },
      { label: 'Sign out', enabled: !state.demo && state.phase !== 'setup', click: handlers.onSignOut },
      { label: 'Quit', click: handlers.onQuit },
    ]),
  )
}

function radio(label: string, checked: boolean, click: () => void) {
  return { label, type: 'radio' as const, checked, click }
}

function trayImage() {
  const file = process.platform === 'darwin' ? 'trayTemplate.png' : 'tray.png'
  const path = app.isPackaged ? join(process.resourcesPath, file) : join(app.getAppPath(), 'build', file)
  const image = nativeImage.createFromPath(path)
  if (process.platform === 'darwin') image.setTemplateImage(true)
  return image
}
