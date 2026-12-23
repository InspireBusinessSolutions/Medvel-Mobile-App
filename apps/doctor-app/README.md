# MedVel Doctor

The doctor app for MedVel (Expo SDK 58, expo-router, TypeScript). It covers requirements 4.1 to 4.4: login and security, home and navigation, patients with the patient record, and critical results (acknowledge, then escalate).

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
| Critical results | Push to the lock screen (no patient details), list and detail with earlier values and who was told, "Seen – acting", "Seen – known/expected" (with a reason), "Not my patient" (pass it on) |

## How it works

- `src/backend/types.ts` is the contract between the screens and a hospital system; `src/backend/medvel/adapter.ts` maps it onto the MedVel API.
- `src/data/useCachedLoad.ts` shows the saved copy first, then the server's. Reloads happen by themselves (back to the app, connection back, every 2 minutes on Home).
- Patient data saved on the phone is encrypted (`src/cache/offlineCache.ts`), expires after 24 hours, and is deleted on sign-out.
- "What changed" compares server events with when the doctor last opened each patient, kept only on the phone (`src/data/seen.ts`).
- Emergency access needs a reason, lasts 12 hours, and is recorded in the hospital's audit log.
- Critical results are raised by the API the moment the lab enters a value flagged critical (the same flag the web shows in red). Not acknowledged: a second alert at 10 minutes, the head of department at 20, the department's duty doctor and the medical director at 30 (hospital settings can change the timings). A doctor who is sent a result can open that patient for 24 hours.

## Push alerts

Critical results reach the lock screen through Firebase (Android) and Apple push (iPhone), on the Android channel `urgent`. They need a development or store build, not Expo Go.

- Android: put Firebase's `google-services.json` for `com.medvel.doctor` at the project root (it is git-ignored) or set `GOOGLE_SERVICES_JSON` to its path (an EAS file secret).
- iPhone: the API uses the same Apple key as the management app, with topic `APNS_DOCTOR_BUNDLE_ID` (default `com.medvel.doctor`).

Without push, critical results still show on Home, in Notifications and under Critical results.
