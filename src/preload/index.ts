import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { NestBridge } from '../shared/ipc'
import type { AppState, EcoModeName, SaveTokenInput, SettingsPatch, SignInInput, ThermostatModeName } from '../shared/types'

const api: NestBridge = {
  getState: () => ipcRenderer.invoke('state:get'),
  onState: (listener) => {
    const wrapped = (_event: IpcRendererEvent, state: AppState) => listener(state)
    ipcRenderer.on('state:updated', wrapped)
    return () => ipcRenderer.removeListener('state:updated', wrapped)
  },
  nudgeSetpoint: (direction: -1 | 1) => ipcRenderer.invoke('setpoint:nudge', direction),
  setMode: (mode: ThermostatModeName) => ipcRenderer.invoke('mode:set', mode),
  setEco: (mode: EcoModeName) => ipcRenderer.invoke('eco:set', mode),
  refresh: () => ipcRenderer.invoke('poll:now'),
  selectDevice: (id: string) => ipcRenderer.invoke('device:select', id),
  saveToken: (input: SaveTokenInput) => ipcRenderer.invoke('auth:save-token', input),
  signIn: (input: SignInInput) => ipcRenderer.invoke('auth:sign-in', input),
  cancelSignIn: () => ipcRenderer.invoke('auth:cancel'),
  signOut: () => ipcRenderer.invoke('auth:sign-out'),
  updateSettings: (patch: SettingsPatch) => ipcRenderer.invoke('settings:update', patch),
  hide: () => ipcRenderer.invoke('window:hide'),
  quit: () => ipcRenderer.invoke('app:quit'),
  painted: () => ipcRenderer.invoke('ui:painted'),
}

contextBridge.exposeInMainWorld('nest', api)
