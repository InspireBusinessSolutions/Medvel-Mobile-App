# MedVel Doctor

The doctor app for MedVel (Expo SDK 58, expo-router, TypeScript). This first build covers requirements 4.1 to 4.3: login and security, home and navigation, and patients with the patient record.

## Run it

```bash
npm install
cp .env.example .env      # set EXPO_PUBLIC_API_URL to the API address
npx expo start
```

The API must include the `/doctor` routes and allow the `DOCTOR` role into the mobile apps. Both changes are on the `doctor-app` branch of `medvel-ai` and are not merged yet. Doctors need an authenticator app: the first sign-in on a new phone asks them to set one up.

Checks: `npm run typecheck` and `npm run lint`.

## What is in it

| Area | Screens |
|---|---|
| Login and security | Sign-in with authenticator code, PIN and biometric lock, signed-in devices, privacy cover |
| Home | Counters compared with the same weekday last week, needs attention (critical results, results after discharge), what changed since I last looked |
| Patients | My in-patients with filters, search, emergency (break-glass) access |
| Patient record | Summary, vitals, labs with trend, radiology, medicines with doses given/missed/held, progress notes, documents, past visits |
| Writing | Case sheet (copy from a previous visit), progress note (SOAP or free text) |
| Compare | This visit next to an earlier one |

## How it works

- `src/backend/types.ts` is the contract between the screens and a hospital system; `src/backend/medvel/adapter.ts` maps it onto the MedVel API.
- `src/data/useCachedLoad.ts` shows the saved copy first, then the server's. Reloads happen by themselves (back to the app, connection back, every 2 minutes on Home).
- Patient data saved on the phone is encrypted (`src/cache/offlineCache.ts`), expires after 24 hours, and is deleted on sign-out.
- "What changed" compares server events with when the doctor last opened each patient, kept only on the phone (`src/data/seen.ts`).
- Emergency access needs a reason, lasts 12 hours, and is recorded in the hospital's audit log.
