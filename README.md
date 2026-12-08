# Nest Thermostat

A small desktop widget for a Google Nest thermostat. It shows the room temperature, humidity, HVAC state, mode, eco, connectivity and heat setpoint, and it can change the setpoint, mode and eco mode.

It is a frameless window, about 260×200, with rounded corners. On macOS it uses the system vibrancy material. It is not a Notification Centre widget: those are WidgetKit extensions, and a WidgetKit process cannot hold this sign-in or send live thermostat commands. Electron’s true desktop-level window also cannot receive clicks, so **Desktop** mode keeps the widget on every Space at a normal level, where other windows can cover it and the buttons still work. **On top** uses the floating window level.

## Google Cloud

1. Use a [Device Access](https://developers.google.com/nest/device-access) project. The Smart Device Management API must be enabled. The default project id is `01b89564-a122-4435-a470-f1c6855cb8ac`.
2. Create an OAuth client (Web application) and add this authorized redirect URI:

   `http://localhost:47831/callback`

   If that port is busy the app tries the next ports up to `47840` and shows the exact URI. Register that URI too, or free port 47831.
3. Publish the OAuth consent screen to **In production**. While it is in Testing, Google expires refresh tokens after 7 days and the widget asks you to sign in again.
4. The Google account has to complete the Nest partner connection. **Sign in with Google** opens it.

The OAuth client id may be shared. The client secret and the refresh token are secrets. The app encrypts them with the OS keychain (macOS Keychain, Windows DPAPI, Linux libsecret) and stores only the ciphertext. It will not fall back to a plaintext file, and it does not write the secrets to logs.

## Run it on a Mac

```bash
npm install
npm run demo          # widget with fake data, no Google account
npm run dev           # your thermostat; first launch is the setup screen
npm test
npm run lint
npm run typecheck
npm run build         # compile
npm run dist:mac      # DMG. Run this on macOS.
```

Windows and Linux use the same npm scripts. Packaging:

```bash
npm run dist:win      # NSIS installer
npm run dist:linux    # AppImage
```

A DMG has to be built on macOS. `npm run build` only compiles; it does not produce the installer.

### Demo states

`NEST_WIDGET_DEMO=1` skips Google and serves a heat-only Downstairs thermostat plus an Upstairs thermostat that also cools. The npm scripts set the variable for you:

```bash
npm run demo            # idle, mode HEAT
npm run demo:heating    # HVAC HEATING
npm run demo:offline
npm run demo:setup
npm run demo:reauth
```

`NEST_WIDGET_DEMO_STATE` accepts `normal`, `heating`, `offline`, `setup`, or `reauth`.

### First launch

Two ways to connect:

- **Sign in with Google.** The system browser opens the Nest partner connection. The app listens on `http://localhost:47831/callback`, exchanges the code, and stores the refresh token.
- **Paste a refresh token** together with the client secret.

After that, the access token is refreshed before it expires and again if a call returns 401. `invalid_grant` (revoked token, or the 7-day Testing expiry) opens a re-authorise screen.

The setpoint buttons step by 0.5°C. Several clicks within 400ms become one `SetHeat` command. The number moves immediately and returns to the last confirmed value if the command fails. Polling is every 60 seconds (30s, 2 min and 5 min are in the menu). Focusing the window refreshes as well.

If more than one thermostat is returned, the room name cycles through them. The tray / menu-bar icon can show, hide or quit, and it holds the window level and the poll interval.

## API

Reads `GET https://smartdevicemanagement.googleapis.com/v1/enterprises/{projectId}/devices`.

Commands are `POST .../devices/{deviceId}:executeCommand`:

- `sdm.devices.commands.ThermostatTemperatureSetpoint.SetHeat` with `{ heatCelsius }`
- `sdm.devices.commands.ThermostatMode.SetMode`
- `sdm.devices.commands.ThermostatEco.SetMode`

Cool and heat-cool devices get `SetCool` or `SetRange`. The UI is aimed at a heat-only thermostat.

## Screenshots

Demo mode, captured from the running window:

![Idle](docs/screenshots/widget-normal.png)

![Heating](docs/screenshots/widget-heating.png)

![Offline](docs/screenshots/widget-offline.png)

![Setup](docs/screenshots/widget-setup.png)
