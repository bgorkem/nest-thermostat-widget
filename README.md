# Nest Thermostat

A small desktop widget for a Google Nest thermostat. It shows the room temperature, humidity, HVAC state, mode, eco, connectivity and heat setpoint, and it can change the setpoint, mode and eco mode.

It is a frameless window, about 260×200, with rounded corners. On macOS it uses the system vibrancy material. It is not a Notification Centre widget: those are WidgetKit extensions, and a WidgetKit process cannot hold this sign-in or send live thermostat commands. Electron’s true desktop-level window also cannot receive clicks, so **Desktop** mode keeps the widget on every Space at a normal level, where other windows can cover it and the buttons still work. **On top** uses the floating window level.

## Set up your own Google project

This app does not ship a project id, OAuth client id, or client secret. Each person creates a **Device Access** project and pastes those values into the Connect screen. Google charges a one-time **US$5** Device Access fee.

Use a consumer Google account (`gmail.com`). Workspace accounts cannot register. Use the same account that owns the Nest thermostat.

### 1. Register for Device Access

1. Open the [Device Access Console](https://console.nest.google.com/device-access).
2. Accept the terms and pay the registration fee. You cannot create a project until this is done.

### 2. Google Cloud: enable the API and create OAuth credentials

1. Open the [Google Cloud Console](https://console.cloud.google.com/) and create a project (or pick one you already have).
2. Enable the [Smart Device Management API](https://console.cloud.google.com/apis/library/smartdevicemanagement.googleapis.com).
3. Go to **APIs & Services → OAuth consent screen**.
   - User type: **External**.
   - App name and support email can be anything you will recognise.
   - Add the scope `https://www.googleapis.com/auth/sdm.service`.
   - If the publishing status is **Testing**, add your Gmail as a test user.
   - Prefer **In production**. Testing-mode refresh tokens expire after 7 days and the widget will ask you to sign in again. Personal use does not need Google’s OAuth verification; the “unverified app” warning is expected.
4. Go to **APIs & Services → Credentials → Create credentials → OAuth client ID**.
   - Application type: **Web application** (Device Access does not accept a Desktop client).
   - Authorized redirect URIs, add:

     `http://localhost:47831/callback`

     If that port is busy the app tries the next ports up to `47840` and shows the exact URI. Add that URI too, or free port 47831.
5. Copy the **Client ID** and **Client secret**. The client secret is a secret; do not commit it or paste it into issues.

Google’s own “Enable the API” button often pre-fills `https://www.google.com` as the redirect URI. That is for the copy-paste auth example. This widget needs the localhost URI above.

### 3. Create a Device Access project

1. Return to the [Device Access Console](https://console.nest.google.com/device-access) and create a project.
2. Give it a name and paste the **OAuth client ID** from step 2. An OAuth client id can only be used with one Device Access project.
3. Disable events. This widget polls; it does not use Pub/Sub.
4. Copy the **Project ID**. It is a UUID such as `32c4c2bc-fe0d-461b-b51c-f3885afff2f0`. That is the Device Access project id, not the Google Cloud project id.

### 4. Connect the widget

```bash
npm install
npm run dev
```

On the Connect screen enter:

- **Project ID** — Device Access UUID from step 3
- **OAuth client ID** — from step 2
- **Client secret** — from step 2

Click **Sign in with Google**. The system browser opens Partner Connections Manager. Choose the home and the thermostat, allow access, and wait for the redirect back to localhost.

The client secret and refresh token are encrypted with the OS keychain (macOS Keychain, Windows DPAPI, Linux libsecret). Only ciphertext is stored. The app will not fall back to a plaintext file, and it does not write secrets to logs. Project id and client id stay in local `settings.json` under the app’s user-data folder; they are not part of this repository.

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

After the Google project exists:

- **Sign in with Google.** The system browser opens the Nest partner connection. The app listens on `http://localhost:47831/callback`, exchanges the code, and stores the refresh token.
- **Paste a refresh token** together with your client secret, project id, and client id.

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

## License

MIT. See [LICENSE](LICENSE).

## Acknowledgments

This project was built with [Grok Build](https://grok.com) (formerly Cursor).
