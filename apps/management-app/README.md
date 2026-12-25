# Medvel Management (mobile)

## Running the application

### 1. Requirements

- Node.js (LTS) and npm
- The Medvel API running and reachable from the phone (`medvel-ai/apps/api`, all migrations applied)
- An Android phone or iPhone. On the phone, install **Expo Go** for a quick start, or make a development build (step 5).

### 2. Install

```bash
npm install
```

### 3. Point the app at the API

```bash
cp .env.example .env
```

In `.env`, set `EXPO_PUBLIC_API_URL` to the API address, with no trailing slash:

| Where the API runs | Address |
|---|---|
| Your computer, app on a real phone (same Wi-Fi) | `http://<computer's LAN IP>:4000` (not `localhost`) |
| Your computer, Android emulator | `http://10.0.2.2:4000` |
| Your computer, iOS simulator | `http://localhost:4000` |
| Deployed (Netlify) | `https://<your-medvel-site>/api` |

To start the API on your computer, run `npm run dev` in `medvel-ai/apps/api`.

`EXPO_PUBLIC_*` values are built into the app: never put secrets in `.env`. After changing `.env`, restart the dev server.

### 4. Start

```bash
npx expo start
```

Scan the QR code with Expo Go (Android) or the Camera app (iPhone).

Expo Go is fine for trying the app, but lock-screen push alerts need a real build (step 5). Alerts still show in the app's Notifications screen.

### 5. Development build or test build (optional)

Builds are made in the cloud with EAS, so no Android Studio or Xcode is needed:

```bash
# Development build: install it on the phone, then run `npx expo start --dev-client`
npx eas-cli@latest build --profile development --platform android   # or ios

# Test APK to share with testers
npx eas-cli@latest build --profile preview --platform android

# Store build: needs an https:// API address
npx eas-cli@latest build --profile production --platform android    # or ios
```

iPhone builds need an Apple Developer account. Register each test iPhone first with `npx eas-cli@latest device:create`.

`ios/` and `android/` are generated. Configure native behaviour in `app.json`, `app.config.js` and `plugins/`, never by hand.

### 6. Sign in

1. On first launch, create a six-digit app PIN.
2. Sign in with the **hospital code**, your username and password.
3. On a new phone, enter the code from your authenticator app.

Only users with a management role (Management Level 1–4) or Super Admin can sign in.

For the demo hospital, the hospital code is `demo`. The users are:

| Level | Usernames |
|---|---|
| 1 | `md`, `city_head` |
| 2 | `med_director` |
| 3 | `ceo` |
| 4 | `hod_cardiology`, `hod_surgery` |

The password is the one set when the demo was seeded.

### 7. Lock-screen alerts (optional)

**Android**

1. Put Firebase's `google-services.json` (package `com.medvel.management`) in the project root. It is git-ignored. For EAS builds, upload it instead as the file environment variable `GOOGLE_SERVICES_JSON`.
2. On the API, set `FCM_PROJECT_ID`, `FCM_SERVICE_ACCOUNT_EMAIL` and `FCM_SERVICE_ACCOUNT_PRIVATE_KEY`.

**iPhone**

On the API, set `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY` and `APNS_BUNDLE_ID=com.medvel.management`. Add `APNS_PRODUCTION=true` for TestFlight and App Store builds only.

## Checks before committing

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint
```

## Troubleshooting

- **"Can't reach Medvel"** on a real phone:
  - The phone and computer must be on the same Wi-Fi.
  - Use the computer's LAN IP, not `localhost`.
  - Allow port 4000 through the computer's firewall.
- **"Secure server address needed"**: release builds refuse `http://` addresses. Use the `https://` API address.
- **Changed `.env` but nothing changed**: restart with `npx expo start --clear`.
- **Package version warnings**: run `npx expo install --fix`.
