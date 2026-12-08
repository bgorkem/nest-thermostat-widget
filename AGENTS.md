# Agent notes

Personal desktop widget for one Google Nest thermostat. It is an Electron window, not a macOS WidgetKit extension. WidgetKit cannot hold the OAuth refresh token, the keychain secret, or live setpoint commands, and Electron’s `desktop` window type does not receive clicks.

## Layout

- `src/shared` parses SDM traits and builds commands. No Electron, no network.
- `src/main/sdm` refreshes access tokens and calls the Smart Device Management API. Inject `fetch` in tests.
- `src/main/controller.ts` owns polling, debounce, and optimistic updates. The renderer never sees tokens.
- `src/preload` is the typed IPC bridge. `contextIsolation` is on and `nodeIntegration` is off.
- `src/renderer` is the widget. Keep it free of Node and of secrets.

## Secrets

The client secret and refresh token go through `safeStorage` into `credentials.bin` under `userData`. That file is ciphertext. The OS holds the key (Keychain, DPAPI, or libsecret). If the backend is `basic_text`, refuse to save. Do not log tokens, authorization codes, or request bodies. Project id and OAuth client id are not secrets; the defaults live in `src/shared/constants.ts`.

## Demo

`NEST_WIDGET_DEMO=1` serves an in-memory Downstairs thermostat (and an Upstairs cool device). `NEST_WIDGET_DEMO_STATE` is `normal`, `heating`, `offline`, `setup`, or `reauth`. `NEST_WIDGET_SCREENSHOT=/path.png` captures the window and quits. It only works in demo mode.

## Checks

`npm test`, `npm run lint`, and `npm run typecheck` should pass before a change is done. A macOS dmg has to be built on a Mac (`npm run dist:mac`). This environment can compile with `npm run build`.
