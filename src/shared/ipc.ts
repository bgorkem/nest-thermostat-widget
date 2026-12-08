import type {
  AppState,
  EcoModeName,
  SaveTokenInput,
  SettingsPatch,
  SignInInput,
  ThermostatModeName,
} from './types'

export interface NestBridge {
  getState(): Promise<AppState>
  onState(listener: (state: AppState) => void): () => void
  nudgeSetpoint(direction: -1 | 1): Promise<void>
  setMode(mode: ThermostatModeName): Promise<void>
  setEco(mode: EcoModeName): Promise<void>
  refresh(): Promise<void>
  selectDevice(id: string): Promise<void>
  saveToken(input: SaveTokenInput): Promise<void>
  signIn(input: SignInInput): Promise<void>
  cancelSignIn(): Promise<void>
  signOut(): Promise<void>
  updateSettings(patch: SettingsPatch): Promise<void>
  hide(): Promise<void>
  quit(): Promise<void>
  painted(): Promise<void>
}
