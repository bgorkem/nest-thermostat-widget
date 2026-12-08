import { app, BrowserWindow, ipcMain } from 'electron'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { NestController } from './controller'
import { registerIpc } from './ipc'
import { errorMessage } from './redact'
import { createTray, updateTray, type TrayHandlers } from './tray'
import { applyWindowMode, createMainWindow, loadRenderer, syncWindowSize } from './window'

app.setName('Nest Thermostat')

if (process.platform === 'linux') {
  app.commandLine.appendSwitch('enable-transparent-visuals')
}
if (process.env.NEST_WIDGET_SCREENSHOT) {
  app.disableHardwareAcceleration()
  app.commandLine.appendSwitch('disable-gpu')
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  void boot()
}

let quitting = false

async function boot(): Promise<void> {
  await app.whenReady()
  if (process.platform === 'darwin') app.dock?.hide()

  const window = createMainWindow()
  const nest: { controller?: NestController } = {}
  const handlers: TrayHandlers = {
    onShow: () => showWindow(window),
    onHide: () => window.hide(),
    onQuit: () => {
      quitting = true
      app.quit()
    },
    onRefresh: () => {
      void nest.controller?.refresh()
    },
    onSignOut: () => {
      nest.controller?.signOut()
    },
    onSelectDevice: (id) => {
      nest.controller?.selectDevice(id)
    },
    onWindowMode: (mode) => {
      nest.controller?.updateSettings({ windowMode: mode })
    },
    onPoll: (seconds) => {
      nest.controller?.updateSettings({ pollIntervalSec: seconds })
    },
    isVisible: () => window.isVisible(),
  }

  const controller = new NestController((state) => {
    if (!window.isDestroyed()) {
      window.webContents.send('state:updated', state)
      syncWindowSize(window, state.phase, state.framed)
      applyWindowMode(window, state.settings.windowMode)
    }
    try {
      updateTray(state, handlers)
    } catch (error) {
      console.error(errorMessage(error))
    }
  })
  nest.controller = controller

  registerIpc(controller, {
    hide: () => window.hide(),
    quit: () => {
      quitting = true
      app.quit()
    },
  })

  try {
    createTray(handlers)
  } catch (error) {
    console.error(errorMessage(error))
  }

  window.on('close', (event) => {
    if (!quitting) {
      event.preventDefault()
      window.hide()
    }
  })
  window.on('focus', () => {
    void controller.refreshIfDue()
  })
  window.on('show', () => {
    void controller.refreshIfDue()
  })
  app.on('second-instance', () => showWindow(window))
  app.on('activate', () => showWindow(window))
  app.on('before-quit', () => {
    quitting = true
  })
  app.on('window-all-closed', () => {
    // The menu-bar / tray icon keeps the process alive.
  })

  const painted = waitForPaint()
  await controller.start()
  await loadRenderer(window)

  const screenshot = process.env.NEST_WIDGET_SCREENSHOT
  if (screenshot && process.env.NEST_WIDGET_DEMO === '1') {
    await capture(window, painted, screenshot)
    return
  }
  showWindow(window)
}

function showWindow(window: BrowserWindow): void {
  if (window.isDestroyed()) return
  window.show()
  window.focus()
}

function waitForPaint(): Promise<void> {
  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      resolve()
    }
    ipcMain.handle('ui:painted', () => {
      finish()
    })
    setTimeout(finish, 8_000)
  })
}

async function capture(window: BrowserWindow, painted: Promise<void>, file: string): Promise<void> {
  window.show()
  await painted
  await new Promise((resolve) => setTimeout(resolve, 300))
  const image = await window.webContents.capturePage()
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, image.toPNG())
  app.exit(0)
}
