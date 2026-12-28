# MedVel Doctor

The doctor app for MedVel (Expo SDK 58, expo-router, TypeScript). It covers requirements 4.1 to 4.13: login, home, patients, critical results, pending results, early warning, chat, consults, updates to referring doctors, insurance, follow-ups, emergency (ER) and operation theatre (OT).

## Run it

```bash
npm install
cp .env.example .env      # set EXPO_PUBLIC_API_URL to the API address
npx expo start
```

The API must include the `/doctor` routes and allow the `DOCTOR` role into the mobile apps. Both are on the `doctor-app-home` branch of `medvel-ai` and are not merged to `main` yet. Doctors need an authenticator app: the first sign-in on a new phone asks them to set one up.

Checks: `npm run typecheck` and `npm run lint`.

## Urgent alerts (critical results and early-warning scores)

Push does not work in Expo Go: use a development or production build on a real phone.

- **Android:** put the Firebase file `google-services.json` in this folder (not committed), or point `GOOGLE_SERVICES_JSON` at it, before building. The server needs the `FCM_*` settings. On the phone, open Me › Urgent alerts once and allow them to sound during Do Not Disturb.
- **iPhone:** the server needs the `APNS_*` settings and `APNS_DOCTOR_BUNDLE_ID`. Alerts are time-sensitive by default. To sound on silent, Apple must approve critical alerts for the app; then build with `IOS_CRITICAL_ALERTS=1` and set `APNS_DOCTOR_CRITICAL_ALERTS=true` on the server.
- **Phone calls:** the server places them when the `CRITICAL_CALL_*` settings are filled in. Without them the ward is asked to phone.
- **Before go-live:** set `CRITICAL_RESULTS_START_AT` on the server so older results do not alert. In the web app, under Critical Alerts › Settings, check the timings and choose the medical director and each ward's in-charge.
- **Rapid-response team:** choose it in the same settings. Until then, a NEWS2 score of 7 or more goes to the treating doctor only.
- **Android channels:** `urgent` passes Do Not Disturb (critical results, NEWS2 of 7 or more, ER consults and admissions); `updates` does not (NEWS2 of 5 or 6, results after discharge, flagged check-ins).

If the app was closed when an alert arrived, "Arrived on phone" is recorded when the app is next opened.

## Chat, consults, referring doctors and insurance

- **New build needed:** the camera and photo picker (`expo-image-picker`) is a native module. Build the app again before testing photos on a phone.
- **Consults:** an urgent or emergency consult that nobody has seen goes to the department's doctor on duty, then to its head and the medical director. This needs the duty roster, department heads and medical director to be filled in. The minutes are set in the web app under Critical Alerts › Settings.
- **Transfer of care:** the treating doctor changes only when the other doctor accepts. After that the previous doctor no longer sees the record, unless they are on the care team.
- **Referring doctors:** the server needs `EXTERNAL_REFERRAL_BASE_URL` (the public address of the web app) and the `REFERRAL_*` settings for SMS, WhatsApp and email. SMS is always needed, because the one-time code goes by SMS. What a link shows and how long it works are set in the web app under Referring Doctor Updates. Sharing the full record is off until the hospital turns it on (decision D-01).
- **Insurance queries:** the TPA desk logs them in the web app under Insurance / TPA Queries.

## Follow-ups, ER and OT

- **Messages to patients:** check-ins and medicine reminders use the same `REFERRAL_*` settings as referring doctors, and `EXTERNAL_REFERRAL_BASE_URL` for the check-in link. In India the SMS texts must be registered (DLT), and WhatsApp needs approved templates. Until this is set up, messages wait and the app says so.
- **Consent:** nothing is sent unless the patient's consent is recorded. The patient can stop the messages on the check-in page. Every message says it is not for emergencies.
- **Check-in questions:** an administrator edits them in the web app under Check-in Questions. The clinical lead must check the questions, the translations (Hindi, Telugu, Tamil, Kannada) and the limits that raise a flag before go-live.
- **Appointment times:** the free times run from 8:00 to 20:30, because MedVel does not hold doctors' consulting hours.
- **ER consults to a department** go to its doctor on duty, so the duty roster must be filled in. The alert shows triage and bay; vitals and notes show only inside the app.
- **OT readiness:** items the theatre has recorded are ticked by themselves. The rest are ticked in the app or in the OT schedule on the web nurse station.

## What is in it

| Area | Screens |
|---|---|
| Login and security | Sign-in with authenticator code, PIN and biometric lock, signed-in devices, privacy cover |
| Home | Counters compared with the same weekday last week, needs attention (critical results, consults, insurance queries, follow-ups, results after discharge), what changed since I last looked, my status (by hand or from the schedule) |
| Critical results | Urgent alert that opens the result with normal range, earlier values, ward, bed and diagnosis; "Seen – acting", "Seen – known/expected" and "Not my patient"; every step with its time; a list of open ones and the last 48 hours (Me › Critical results) |
| Early warning (NEWS2) | Score with trend on the patient, the list and the ER, points per sign, missing signs, "vitals overdue" after 8 hours, NEWS 5+ filter; alert screen with acknowledge; SpO₂ scale 2 and pregnancy ticks. Not used under 16 years or in pregnancy |
| Pending results | Tests and scans not reported yet, per patient and across my patients, with days pending |
| Results after discharge | In Follow-ups until marked reviewed, with the patient's phone number and an optional note |
| Patients | One list in ward and bed order: own, care team, consults and handed-over patients; filters by ward, gender, payer and "new since I looked"; search; emergency (break-glass) access |
| Patient record | Summary, vitals chart, labs with trend and normal range, radiology, medicines with each dose given, missed, held, due or not charted, doctor and nurse notes, documents, past visits |
| Chat | One-to-one and group chats with doctors, nurses, pharmacy, billing and the TPA desk, about a patient or not; photos and documents saved in the patient's record; read receipts; messages typed offline are sent later, once |
| Consults | Ask a doctor or department, or hand over the care; each stage with its time; opinion saved in the notes and as a visit for billing; my response times |
| Referring doctor updates | Who sent the patient in; secure links at admission, procedure and discharge, with the patient's consent; who opened them; stop sharing |
| Insurance | Payer, pre-authorisation and approved amount against the running bill; insurer queries with due time, answered with reports attached |
| Follow-ups | Book the review from the record or after discharge; missed, due today, upcoming and flagged patients; call, message, new time, "seen, fine"; the patient's answers, photo and home readings |
| OPD | Today's queue, marked new or follow-up |
| Emergency (ER) | Patients for me or my department with time in the ER, triage and status; "attending" and "patient seen" with response time; ER notes; ask for a consult or admission; accept an admission |
| Operation theatre (OT) | Today, next and last 7 days: theatre, time, procedure, anaesthetist, status and what is missing; readiness checks; operation notes |
| Writing | Case sheet in the hospital's format (copy findings from an earlier visit), quick note, progress note in the department's SOAP format, care plans |
| Orders to nurses | Investigations, medicines and monitoring, with what the ward has seen and done |
| Specialty records | Obstetric, growth, immunisation, dialysis, chemotherapy, anaesthesia, cardiology, IVF, nephrology, ICU, PICU. The server describes each form |
| Radiology images | DICOM images uploaded in MedVel or read from the hospital PACS: zoom, move through a series, CT windows. Not for primary reporting |
| Compare | This visit next to an earlier one |

## How it works

- `src/backend/types.ts` is the contract between the screens and a hospital system; `src/backend/medvel/adapter.ts` maps it onto the MedVel API.
- `src/data/useCachedLoad.ts` shows the saved copy first, then the server's. Reloads happen by themselves (back to the app, connection back, every 2 minutes on Home).
- Patient data saved on the phone is encrypted (`src/cache/offlineCache.ts`), expires after 24 hours, and is deleted on sign-out.
- "What changed" compares server events with when the doctor last opened each patient, kept on the phone (`src/data/seen.ts`) and on the server, so a second phone agrees.
- Messages waiting to be sent are encrypted on the phone (`src/data/chatOutbox.ts`). Photos taken in a chat are deleted from the phone once the hospital has them.
- Emergency access needs a reason, lasts 12 hours, and is recorded in the hospital's audit log.
- Note, case sheet and care plan formats come from the server (`/doctor/templates`). A hospital administrator changes them in the web app under Clinical templates.
- Medicine times are sent as morning-afternoon-evening-night, for example `1-0-0-1`, because the nurses' chart reads them by position.
- `EXPO_PUBLIC_BACKEND=preview npx expo start --web` runs the app with made-up patients and no server.
