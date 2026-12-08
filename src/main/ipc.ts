import { ipcMain } from 'electron'
import { isRecord } from '../shared/guards'
import type { SaveTokenInput, SignInInput } from '../shared/types'
import type { NestController } from './controller'
import {
  requireDeviceId,
  requireDirection,
  requireEco,
  requireMode,
  sanitizeSettingsPatch,
} from './validate'

export function registerIpc(
  controller: NestController,
  actions: { hide: () => void; quit: () => void },
): void {
  ipcMain.handle('state:get', () => controller.getState())
  ipcMain.handle('setpoint:nudge', (_event, direction: unknown) => {
    controller.nudge(requireDirection(direction))
  })
  ipcMain.handle('mode:set', (_event, mode: unknown) => controller.setMode(requireMode(mode)))
  ipcMain.handle('eco:set', (_event, mode: unknown) => controller.setEco(requireEco(mode)))
  ipcMain.handle('poll:now', () => controller.refresh())
  ipcMain.handle('device:select', (_event, id: unknown) => {
    controller.selectDevice(requireDeviceId(id))
  })
  ipcMain.handle('auth:save-token', (_event, input: unknown) => controller.saveToken(readSaveToken(input)))
  ipcMain.handle('auth:sign-in', (_event, input: unknown) => controller.signIn(readSignIn(input)))
  ipcMain.handle('auth:cancel', () => {
    controller.cancelSignIn()
  })
  ipcMain.handle('auth:sign-out', () => {
    controller.signOut()
  })
  ipcMain.handle('settings:update', (_event, patch: unknown) => {
    controller.updateSettings(sanitizeSettingsPatch(patch))
  })
  ipcMain.handle('window:hide', () => {
    actions.hide()
  })
  ipcMain.handle('app:quit', () => {
    actions.quit()
  })
}

function readSaveToken(input: unknown): SaveTokenInput {
  if (!isRecord(input)) throw new Error('Sign-in details were incomplete.')
  if (typeof input.clientSecret !== 'string' || typeof input.refreshToken !== 'string') {
    throw new Error('Sign-in details were incomplete.')
  }
  return {
    clientSecret: input.clientSecret,
    refreshToken: input.refreshToken,
    ...(typeof input.clientId === 'string' ? { clientId: input.clientId } : {}),
    ...(typeof input.projectId === 'string' ? { projectId: input.projectId } : {}),
  }
}

function readSignIn(input: unknown): SignInInput {
  if (!isRecord(input)) throw new Error('Sign-in details were incomplete.')
  return {
    ...(typeof input.clientSecret === 'string' ? { clientSecret: input.clientSecret } : {}),
    ...(typeof input.clientId === 'string' ? { clientId: input.clientId } : {}),
    ...(typeof input.projectId === 'string' ? { projectId: input.projectId } : {}),
  }
}
