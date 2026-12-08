import { randomBytes } from 'node:crypto'
import { shell } from 'electron'
import { buildSetEco, buildSetMode, type CommandBody, type SetpointPlan } from '../shared/commands'
import { planSetpointStep } from '../shared/commands'
import { FOCUS_REFRESH_MIN_MS, OAUTH_REDIRECT_PORT, SETPOINT_DEBOUNCE_MS } from '../shared/constants'
import { isStale } from '../shared/format'
import { redirectUri as formatRedirectUri, partnerConnectionUrl } from '../shared/oauth-url'
import type {
  AppState,
  EcoModeName,
  OptimisticOverlay,
  PublicSettings,
  SaveTokenInput,
  SettingsPatch,
  SignInInput,
  ThermostatModeName,
  ThermostatSnapshot,
} from '../shared/types'
import { DebouncedCommand } from './debounce'
import { createDemoDevices, DemoFleet, readDemoScene } from './demo'
import { AuthCancelledError, listenForAuthCode, type OAuthListener } from './oauth-server'
import { errorMessage } from './redact'
import { SdmClient } from './sdm/client'
import { AccessTokenStore, exchangeAuthorizationCode, RefreshTokenRejectedError } from './sdm/token'
import { clearCredentials, loadCredentials, saveCredentials, type StoredCredentials } from './secrets'
import { loadSettings, updateSettings, type StoredSettings } from './settings'
import {
  optionalClientSecret,
  requireClientId,
  requireClientSecret,
  requireProjectId,
  requireRefreshToken,
} from './validate'

interface QueuedSetpoint {
  plan: SetpointPlan
  generation: number
}

export class NestController {
  private stored: StoredSettings
  private credentials: StoredCredentials | null = null
  private readonly demoScene = readDemoScene()
  private demo: DemoFleet | null = null
  private tokens: AccessTokenStore | null = null
  private client: SdmClient | null = null
  private snapshots: ThermostatSnapshot[] = []
  private readingAt: number | undefined
  private phase: AppState['phase'] = 'loading'
  private failure: string | undefined
  private commandError: string | undefined
  private fetchError: string | undefined
  private reauthMessage: string | undefined
  private optimistic: OptimisticOverlay = {}
  private pending = { setpoint: false, mode: false, eco: false }
  private authBusy: string | undefined
  private authError: string | undefined
  private lastFetchFailed = false
  private pollTimer: NodeJS.Timeout | undefined
  private oauth: OAuthListener | undefined
  private setpointGeneration = 0
  private session = 0
  private refreshSeq = 0
  private readonly framed = Boolean(process.env.NEST_WIDGET_SCREENSHOT)
  private readonly setpointQueue: DebouncedCommand<QueuedSetpoint>

  constructor(private readonly onChange: (state: AppState) => void) {
    this.stored = loadSettings()
    this.setpointQueue = new DebouncedCommand({
      delayMs: SETPOINT_DEBOUNCE_MS,
      schedule: (fn, ms) => {
        const timer = setTimeout(fn, ms)
        return () => clearTimeout(timer)
      },
      send: (item) => this.sendSetpoint(item),
    })
  }

  async start(): Promise<void> {
    if (this.demoScene === 'setup') {
      this.stored = { ...this.stored, projectId: '', clientId: '' }
      this.phase = 'setup'
      this.publish()
      return
    }
    if (this.demoScene === 'reauth') {
      this.phase = 'reauth'
      this.reauthMessage =
        'Google rejected the refresh token. Access was revoked, or a Testing-mode consent screen expired it after 7 days.'
      this.publish()
      return
    }
    if (this.demoScene) {
      this.demo = new DemoFleet(createDemoDevices(this.demoScene))
      this.snapshots = this.demo.list()
      this.readingAt = Date.now()
      this.phase = 'ready'
      this.ensureSelection()
      this.publish()
      this.schedulePoll()
      return
    }

    try {
      this.credentials = loadCredentials()
    } catch (error) {
      this.phase = 'error'
      this.failure = errorMessage(error)
      this.publish()
      return
    }
    if (!this.credentials) {
      this.phase = 'setup'
      this.publish()
      return
    }
    this.bindClient(this.credentials)
    this.publish()
    await this.refresh()
    this.schedulePoll()
  }

  getState(): AppState {
    const snapshot = this.selected()
    const intervalMs = this.stored.pollIntervalSec * 1000
    const settings: PublicSettings = {
      projectId: this.stored.projectId,
      clientId: this.stored.clientId,
      pollIntervalSec: this.stored.pollIntervalSec,
      windowMode: this.stored.windowMode,
      ...(this.stored.deviceId ? { deviceId: this.stored.deviceId } : {}),
    }
    const error =
      this.phase === 'error' ? this.failure : (this.commandError ?? (this.lastFetchFailed ? this.fetchError : undefined))
    return {
      phase: this.phase,
      demo: this.demoScene !== undefined,
      framed: this.framed,
      platform: process.platform,
      settings,
      devices: this.snapshots.map((device) => ({
        id: device.id,
        label: device.label,
        ...(device.room ? { room: device.room } : {}),
      })),
      ...(snapshot ? { snapshot } : {}),
      ...(this.readingAt !== undefined ? { readingAt: this.readingAt } : {}),
      stale: this.lastFetchFailed || isStale(this.readingAt, Date.now(), intervalMs),
      offline: snapshot?.connectivity === 'OFFLINE',
      ...(error ? { error } : {}),
      ...(this.reauthMessage ? { reauthMessage: this.reauthMessage } : {}),
      pending: { ...this.pending },
      ...(hasOverlay(this.optimistic) ? { optimistic: { ...this.optimistic } } : {}),
      ...(this.authBusy ? { authBusy: this.authBusy } : {}),
      ...(this.authError ? { authError: this.authError } : {}),
      redirectUri: this.oauth?.redirectUri ?? formatRedirectUri(OAUTH_REDIRECT_PORT),
    }
  }

  nudge(direction: -1 | 1): void {
    const snapshot = this.selected()
    if (!snapshot || this.phase !== 'ready') return
    const plan = planSetpointStep({
      mode: this.optimistic.mode ?? snapshot.mode,
      ecoMode: this.optimistic.ecoMode ?? snapshot.ecoMode,
      connectivity: snapshot.connectivity,
      heatCelsius: this.optimistic.heatCelsius ?? snapshot.heatCelsius,
      coolCelsius: this.optimistic.coolCelsius ?? snapshot.coolCelsius,
      direction,
    })
    if (!plan) return
    this.setpointGeneration += 1
    if (plan.heatCelsius !== undefined) this.optimistic.heatCelsius = plan.heatCelsius
    if (plan.coolCelsius !== undefined) this.optimistic.coolCelsius = plan.coolCelsius
    this.pending.setpoint = true
    this.commandError = undefined
    this.publish()
    this.setpointQueue.submit({ plan, generation: this.setpointGeneration })
  }

  async setMode(mode: ThermostatModeName): Promise<void> {
    const snapshot = this.selected()
    if (!snapshot || this.phase !== 'ready') return
    if (snapshot.connectivity === 'OFFLINE') {
      this.commandError = 'Thermostat is offline.'
      this.publish()
      return
    }
    if (!snapshot.availableModes.includes(mode)) {
      this.commandError = 'That mode is not available.'
      this.publish()
      return
    }
    if ((this.optimistic.mode ?? snapshot.mode) === mode) return
    this.cancelSetpoint()
    this.optimistic.mode = mode
    this.pending.mode = true
    this.commandError = undefined
    this.publish()
    try {
      await this.execute(buildSetMode(mode))
      this.patchSelected({ mode })
      if (this.optimistic.mode === mode) delete this.optimistic.mode
      this.commandError = undefined
      this.publish()
      await this.refresh()
    } catch (error) {
      if (this.optimistic.mode === mode) delete this.optimistic.mode
      this.commandError = errorMessage(error)
    } finally {
      this.pending.mode = false
      this.publish()
    }
  }

  async setEco(mode: EcoModeName): Promise<void> {
    const snapshot = this.selected()
    if (!snapshot || this.phase !== 'ready') return
    if (snapshot.connectivity === 'OFFLINE') {
      this.commandError = 'Thermostat is offline.'
      this.publish()
      return
    }
    if (!snapshot.availableEcoModes.includes(mode)) {
      this.commandError = 'Eco is not available on this thermostat.'
      this.publish()
      return
    }
    if ((this.optimistic.ecoMode ?? snapshot.ecoMode) === mode) return
    this.cancelSetpoint()
    this.optimistic.ecoMode = mode
    this.pending.eco = true
    this.commandError = undefined
    this.publish()
    try {
      await this.execute(buildSetEco(mode))
      this.patchSelected({ ecoMode: mode })
      if (this.optimistic.ecoMode === mode) delete this.optimistic.ecoMode
      this.commandError = undefined
      this.publish()
      await this.refresh()
    } catch (error) {
      if (this.optimistic.ecoMode === mode) delete this.optimistic.ecoMode
      this.commandError = errorMessage(error)
    } finally {
      this.pending.eco = false
      this.publish()
    }
  }

  async refresh(): Promise<void> {
    if (this.demoScene === 'setup' || this.demoScene === 'reauth') return
    const session = this.session
    const seq = ++this.refreshSeq
    if (this.demo) {
      this.snapshots = this.demo.list()
      this.readingAt = Date.now()
      this.lastFetchFailed = false
      this.fetchError = undefined
      this.phase = 'ready'
      this.ensureSelection()
      this.publish()
      return
    }
    if (!this.client) {
      this.phase = 'setup'
      this.publish()
      return
    }
    try {
      const list = await this.client.listThermostats()
      if (session !== this.session || seq !== this.refreshSeq) return
      this.snapshots = list
      this.readingAt = Date.now()
      this.lastFetchFailed = false
      this.fetchError = undefined
      if (list.length === 0) {
        this.phase = 'error'
        this.failure = 'No thermostats were returned for this account.'
      } else {
        this.phase = 'ready'
        this.failure = undefined
        this.ensureSelection()
      }
    } catch (error) {
      if (session !== this.session || seq !== this.refreshSeq) return
      if (error instanceof RefreshTokenRejectedError) {
        this.phase = 'reauth'
        this.reauthMessage =
          'Google rejected the refresh token. Sign in again to renew access. A consent screen left in Testing expires refresh tokens after 7 days.'
        this.tokens?.clear()
        this.publish()
        return
      }
      const message = errorMessage(error)
      if (this.snapshots.length > 0) {
        this.lastFetchFailed = true
        this.fetchError = message
        this.phase = 'ready'
      } else {
        this.phase = 'error'
        this.failure = message
      }
    }
    this.publish()
  }

  async refreshIfDue(): Promise<void> {
    if (this.phase !== 'ready') return
    const age = this.readingAt === undefined ? Number.POSITIVE_INFINITY : Date.now() - this.readingAt
    if (age < FOCUS_REFRESH_MIN_MS) return
    await this.refresh()
  }

  selectDevice(id: string): void {
    if (!this.snapshots.some((device) => device.id === id)) return
    this.cancelSetpoint()
    this.optimistic = {}
    this.stored = this.demoScene ? { ...this.stored, deviceId: id } : updateSettings({ deviceId: id })
    this.publish()
  }

  async saveToken(input: SaveTokenInput): Promise<void> {
    if (this.demoScene) {
      this.authError = 'Demo mode does not connect to Google.'
      this.publish()
      return
    }
    const clientSecret = requireClientSecret(input.clientSecret)
    const refreshToken = requireRefreshToken(input.refreshToken)
    const projectId = requireProjectId(input.projectId, this.stored.projectId)
    const clientId = requireClientId(input.clientId, this.stored.clientId)
    this.session += 1
    this.stored = updateSettings({ projectId, clientId, deviceId: undefined })
    const credentials = { clientSecret, refreshToken }
    saveCredentials(credentials)
    this.credentials = credentials
    this.bindClient(credentials)
    this.authError = undefined
    this.failure = undefined
    this.phase = 'loading'
    this.publish()
    await this.refresh()
    this.schedulePoll()
  }

  async signIn(input: SignInInput): Promise<void> {
    if (this.demoScene) {
      this.authError = 'Demo mode does not connect to Google.'
      this.publish()
      return
    }
    const clientSecret = optionalClientSecret(input.clientSecret) ?? this.credentials?.clientSecret
    if (!clientSecret) {
      this.authError = 'Enter the OAuth client secret first.'
      this.publish()
      return
    }
    const projectId = requireProjectId(input.projectId, this.stored.projectId)
    const clientId = requireClientId(input.clientId, this.stored.clientId)
    this.stored = updateSettings({ projectId, clientId })
    this.oauth?.cancel()
    const state = randomBytes(16).toString('hex')
    this.authError = undefined
    this.authBusy = 'Waiting for Google in your browser…'
    this.publish()

    let listener: OAuthListener
    try {
      listener = await listenForAuthCode({
        preferredPort: OAUTH_REDIRECT_PORT,
        state,
        timeoutMs: 5 * 60 * 1000,
      })
    } catch (error) {
      this.authBusy = undefined
      this.authError = errorMessage(error)
      this.publish()
      return
    }
    this.oauth = listener
    this.authBusy =
      listener.port === OAUTH_REDIRECT_PORT
        ? 'Waiting for Google in your browser…'
        : `Waiting for Google. If the page fails, add ${listener.redirectUri} to the OAuth client.`
    this.publish()

    try {
      await shell.openExternal(
        partnerConnectionUrl({
          projectId,
          clientId,
          redirectUri: listener.redirectUri,
          state,
        }),
      )
      const authCode = await listener.code
      this.authBusy = 'Finishing sign-in…'
      this.publish()
      const tokens = await exchangeAuthorizationCode({
        fetch: globalThis.fetch,
        clientId,
        clientSecret,
        code: authCode,
        redirectUri: listener.redirectUri,
      })
      const credentials = { clientSecret, refreshToken: tokens.refreshToken }
      saveCredentials(credentials)
      this.credentials = credentials
      this.session += 1
      this.bindClient(credentials)
      this.authBusy = undefined
      this.authError = undefined
      this.oauth = undefined
      await this.refresh()
      this.schedulePoll()
    } catch (error) {
      this.authBusy = undefined
      this.oauth = undefined
      if (!(error instanceof AuthCancelledError)) this.authError = errorMessage(error)
      this.publish()
    }
  }

  cancelSignIn(): void {
    this.oauth?.cancel()
    this.oauth = undefined
    this.authBusy = undefined
    this.publish()
  }

  signOut(): void {
    if (this.demoScene) return
    this.session += 1
    if (this.pollTimer) clearTimeout(this.pollTimer)
    this.pollTimer = undefined
    this.cancelSetpoint()
    this.oauth?.cancel()
    this.oauth = undefined
    this.tokens?.clear()
    this.tokens = null
    this.client = null
    this.credentials = null
    try {
      clearCredentials()
    } catch (error) {
      console.error(errorMessage(error))
    }
    this.snapshots = []
    this.readingAt = undefined
    this.optimistic = {}
    this.pending = { setpoint: false, mode: false, eco: false }
    this.failure = undefined
    this.commandError = undefined
    this.fetchError = undefined
    this.authError = undefined
    this.authBusy = undefined
    this.reauthMessage = undefined
    this.lastFetchFailed = false
    this.phase = 'setup'
    this.publish()
  }

  updateSettings(patch: SettingsPatch): void {
    const { deviceId: _deviceId, ...rest } = patch
    this.stored = updateSettings(rest)
    if (patch.deviceId) this.selectDevice(patch.deviceId)
    if (patch.pollIntervalSec !== undefined) this.schedulePoll()
    this.publish()
  }

  private async sendSetpoint(item: QueuedSetpoint): Promise<void> {
    try {
      await this.execute(item.plan.command)
      this.applyPlan(item.plan)
      if (this.setpointGeneration === item.generation) {
        delete this.optimistic.heatCelsius
        delete this.optimistic.coolCelsius
        this.pending.setpoint = false
        this.commandError = undefined
      }
      this.publish()
      await this.refresh()
    } catch (error) {
      if (this.setpointGeneration !== item.generation) return
      delete this.optimistic.heatCelsius
      delete this.optimistic.coolCelsius
      this.pending.setpoint = false
      this.commandError = errorMessage(error)
      this.publish()
    }
  }

  private cancelSetpoint(): void {
    this.setpointGeneration += 1
    this.setpointQueue.reset()
    delete this.optimistic.heatCelsius
    delete this.optimistic.coolCelsius
    this.pending.setpoint = false
  }

  private async execute(body: CommandBody): Promise<void> {
    const snapshot = this.selected()
    if (!snapshot) throw new Error('No thermostat selected.')
    if (snapshot.connectivity === 'OFFLINE') throw new Error('Thermostat is offline.')
    if (this.demo) {
      this.demo.execute(snapshot.resourceName, body)
      this.snapshots = this.demo.list()
      this.readingAt = Date.now()
      return
    }
    if (!this.client) throw new Error('Not signed in.')
    await this.client.execute(snapshot.resourceName, body)
  }

  private bindClient(credentials: StoredCredentials): void {
    const tokens = new AccessTokenStore({
      fetch: globalThis.fetch,
      clientId: this.stored.clientId,
      clientSecret: credentials.clientSecret,
      refreshToken: credentials.refreshToken,
    })
    this.tokens = tokens
    this.client = new SdmClient({
      fetch: globalThis.fetch,
      projectId: this.stored.projectId,
      getAccessToken: () => tokens.getAccessToken(),
      forceRefresh: () => tokens.forceRefresh(),
    })
  }

  private schedulePoll(): void {
    if (this.pollTimer) clearTimeout(this.pollTimer)
    this.pollTimer = undefined
    if (this.demoScene === 'setup' || this.demoScene === 'reauth') return
    if (!this.demo && !this.client) return
    this.pollTimer = setTimeout(() => {
      void this.refresh().finally(() => this.schedulePoll())
    }, this.stored.pollIntervalSec * 1000)
  }

  private ensureSelection(): void {
    if (this.snapshots.length === 0) return
    if (this.snapshots.some((device) => device.id === this.stored.deviceId)) return
    const id = this.snapshots[0]?.id
    if (!id) return
    this.stored = this.demoScene ? { ...this.stored, deviceId: id } : updateSettings({ deviceId: id })
  }

  private selected(): ThermostatSnapshot | undefined {
    return this.snapshots.find((device) => device.id === this.stored.deviceId) ?? this.snapshots[0]
  }

  private patchSelected(patch: Partial<ThermostatSnapshot>): void {
    const id = this.selected()?.id
    if (!id) return
    this.snapshots = this.snapshots.map((device) => (device.id === id ? { ...device, ...patch } : device))
  }

  private applyPlan(plan: SetpointPlan): void {
    this.patchSelected({
      ...(plan.heatCelsius !== undefined ? { heatCelsius: plan.heatCelsius } : {}),
      ...(plan.coolCelsius !== undefined ? { coolCelsius: plan.coolCelsius } : {}),
    })
  }

  private publish(): void {
    this.onChange(this.getState())
  }
}

function hasOverlay(overlay: OptimisticOverlay): boolean {
  return (
    overlay.heatCelsius !== undefined ||
    overlay.coolCelsius !== undefined ||
    overlay.mode !== undefined ||
    overlay.ecoMode !== undefined
  )
}
