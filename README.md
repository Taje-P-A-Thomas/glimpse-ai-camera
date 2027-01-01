# Glimpse · AI camera (concept app)

![CI](https://github.com/Taje-P-A-Thomas/glimpse-ai-camera/actions/workflows/ci.yml/badge.svg)

Point your phone at a **receipt, a menu or a plant** and Claude explains it: line items and bill splitting, translated dishes with dietary flags, or the plant's name, health and care guide. One React Native codebase for **Android, iPhone and web**.
Concept project. Designed and Developed by Tajé Pierre André Thomas. Bundled sample photos (made-up businesses) work without an API key. Sign in (or tap **Try the demo account**) and every scan is saved to your account on Glimpse's own server, with search, filters and text export.

## Screenshots

From the live web version, December 2026.

| Home | Menu result |
|---|---|
| ![Home: scan a receipt, menu or plant, or try a sample](docs/screenshots/home.jpg) | ![Menu result: translated dishes with dietary tags and a pick from Claude](docs/screenshots/menu-result.jpg) |
| Home: scan a receipt, menu or plant, or try a sample | Menu result: translated dishes with dietary tags and a pick from Claude |

| Sign in | Owner view |
|---|---|
| ![Account: keep every scan with a free account or a private demo](docs/screenshots/sign-in.jpg) | ![Owner view (read-only demo): free AI scans used, limit hits and saved scans](docs/screenshots/owner-view.jpg) |
| Account: keep every scan with a free account or a private demo | Owner view (read-only demo): free AI scans used, limit hits and saved scans |

On a phone:

| Home | Receipt | Menu | Plant |
|---|---|---|---|
| ![Home](docs/screenshots/01-home.png) | ![Receipt](docs/screenshots/02-receipt.png) | ![Menu](docs/screenshots/03-menu.png) | ![Plant](docs/screenshots/04-plant.png) |

## Features
- **Design:** Rounded lens style with a new aperture logo. New app icon, splash screen and web icon to match (Dec 2026).
- **Motion:** screens slide in, lists and cards ease in one after another, and buttons spring under your finger.
- **Accessibility:** every text colour meets WCAG AA contrast, every input, switch and photo has a label a screen reader can read, tap targets are at least 32 points, and no text is smaller than 11 points. Checked with axe-core during development.
- **Live camera** (expo-camera) with a frame guide per mode, torch, and a photo-library fallback
- **Three AI modes**, each with its own JSON schema so results always render as clean cards:
  - Receipt: merchant, category, line items, subtotal, tax, tip, total, and a **split-the-bill** stepper
  - Menu: dishes translated to English with plain descriptions, spice level, dietary tags you can filter by, and a recommendation
  - Plant: identification with confidence, health check, care guide (light, water, soil, temperature, humidity), pet safety
- **Follow-up questions** about the same photo ("Which dishes are mild for kids?")
- Scanning animation, haptics, history of recent scans with thumbnails, share and delete
- **Samples** with pre-computed results so anyone can try it without a key
- **Accounts**: email and password sign-up and sign-in, or one tap into a **private demo account** that starts with the three samples and is removed after a day. Sessions last 30 days.
- **Saved history on the server**: each scan's AI result JSON, follow-up questions and a small thumbnail (about 100 KB at most, or no image), up to 200 per account. Works offline: changes wait on the phone and save when the server is back.
- **Search and filter** the whole history (merchants, items, dishes, plant names) by type, 20 a page
- **Export as text**: any scan as plain text to copy or download, made on the device, with nothing shared or sent
- **Daily limits in Postgres**: the free web scans are counted across every server instance, per visitor and per signed-in account (5 a day each, 60 a day for everyone); the in-memory limits still apply on top, so there are never more paid AI calls than before
- **Owner view**: hosted scans and limit hits per day (14 days), today's use against the daily ceiling, saved scans by type, accounts; read-only for demo accounts

## How it uses Claude
- Official TypeScript SDK (`@anthropic-ai/sdk`) on the device, model `claude-opus-5-5`
- Photo resized to 1280px JPEG (expo-image-manipulator) and sent as a base64 image block
- **Structured outputs** (`output_config.format` with a JSON schema per mode) so the app never has to guess the shape of the answer
- Low effort for fast replies, server-side refusal fallback turned on, refusals and errors turned into friendly messages
- The API key is the user's own, entered in Settings and stored in the iOS Keychain / Android Keystore (expo-secure-store). A public release would move the call to a small backend so no key lives on the phone.

## Tech
| Layer | Choice |
|---|---|
| App | React Native 0.88, Expo SDK 58, TypeScript (strict) |
| Navigation | Expo Router (stack with full-screen camera and modal settings) |
| AI | Claude via @anthropic-ai/sdk, JSON-schema structured outputs, vision |
| Native APIs | expo-camera, expo-image-picker, expo-image-manipulator, expo-secure-store, expo-haptics |
| Storage | AsyncStorage (recent scans and the upload outbox), SecureStore (API key) |
| Server | Vercel functions (`api/`, `server/`, plain JS with JSDoc), `pg` driver, Postgres on Neon |
| Security | scrypt passwords with per-user salts, hashed 30-day session tokens, per-IP rate limit, account-scoped queries, hashed IPs in the usage log |
| Builds | GitHub Actions APK workflow, EAS profiles, static web export |

## Architecture
```
Home ──► Scan (camera / library) ──► prepare(): resize + base64
                                       │
                                       ▼
                     analyse(mode) ── Claude (image + mode prompt + JSON schema)
                                       │  typed result          (web without a key: POST /api/analyze)
                                       ▼
                     Result: ReceiptView | MenuView | PlantView  ──► askAbout() follow-ups
                                       │
                                       ▼  signed in: saved through an outbox (offline-first)
 App (phone or web) ── HTTPS, Bearer token ──► api/auth.js     sign-up, sign-in, demo, sign-out
   src/lib/api.ts                              api/scans.js    list, search, save, delete
                                               api/analyze.js  hosted AI scans + daily limits
                                               api/admin.js    owner view
                                               api/health.js   database there? free scans left
                                                     │  server/*.js (pg pool, rules, SQL)
                                                     ▼
                                               Postgres (Neon)
```
- The web app calls its own site (`/api/...`); the phone apps call the live site, https://glimpse-ai-camera.vercel.app.
- Every call has a timeout. If the server can't be reached or has no database (503), Glimpse keeps working: history stays on the phone and the badge says so.

## Data model (Postgres)
| Table | What it holds |
|---|---|
| `users` | email (unique), name, scrypt password hash + per-user salt, role (`member`, `admin`, `demo`) |
| `sessions` | SHA-256 hash of each sign-in token (never the token), user, 30-day expiry |
| `auth_attempts` | sign-in, sign-up and demo attempts per IP, for the rate limit (10 per 10 minutes for sign-in and sign-up) |
| `scans` | per account: id, type, title, result (JSONB), thumbnail (data URI, about 100 KB at most, or none), sample id, follow-ups, time, search words |
| `analyze_calls` | one row per hosted scan attempt: day, hashed IP, account, type, outcome (`pending`, `ok`, `refused`, `failed`, `limit`) and which limit was hit; kept 60 days |

Tables are created on first use (`CREATE TABLE IF NOT EXISTS`, under an advisory lock). All SQL is parameterised; every scan query is scoped to the signed-in account.

## API
| Method and path | Who | What |
|---|---|---|
| `GET /api/health` | anyone | `{ ok, database, freeScansLeft }`, 503 without a database |
| `POST /api/auth` `{action:'signup', email, password, name?}` | anyone | new account and session (201) |
| `POST /api/auth` `{action:'signin', email, password}` | anyone | session |
| `POST /api/auth` `{action:'demo'}` | anyone | a private demo account with the sample scans |
| `POST /api/auth` `{action:'signout'}` / `GET /api/auth` | signed in | end this session / the account |
| `GET /api/scans?q=&mode=&cursor=` | signed in | newest first, 20 a page: `{ scans, nextCursor }` |
| `GET /api/scans?id=` | signed in | one scan |
| `POST /api/scans` `{scan}` | signed in | save or update (follow-ups); `{ thumbSaved, thumbDropped }` |
| `DELETE /api/scans?id=` | signed in | `{ deleted }` |
| `POST /api/analyze` `{mode, image, mediaType}` | anyone (web) | Claude's JSON result and scans left; 429 `{error:'limit', scope}` past a limit |
| `GET /api/admin` | admin (demo read-only) | scans and limit hits per day, today's use, saved scans, accounts |

Errors come back as `{ error, code }` with a plain-language message.

## Environment variables (Vercel)
| Name | Needed | What |
|---|---|---|
| `ANTHROPIC_API_KEY` | for hosted web scans | without it, web visitors get the samples |
| `DATABASE_URL` | for accounts, history and shared limits | Postgres connection string (Neon); without it those answer 503 and the app keeps history on the phone |
| `ADMIN_EMAILS` | optional | comma-separated emails that become `admin` (the owner view) when they sign up or sign in |

## Project layout
```
api/        Vercel functions: analyze (hosted AI scans), auth, scans, admin, health
server/     db.js (pool, schema on first use), schema.js, auth.js, scans.js (rules, search), limits.js, admin.js, http.js
src/app/    screens: index, scan/[mode], result/[id], settings, account, history, admin, export/[id]
src/lib/    claude.ts, hosted.ts, store.tsx (recent scans + outbox), outbox.ts, account.tsx, api.ts, history.ts,
            export.ts (scan as text), search.ts, samples.json (shared with the server), spec.json (prompts + schemas)
scripts/    dev-server.cjs (the web app and the API on one local address)
tests/      node:test suites; the database ones use TEST_DATABASE_URL
```

## Run it
```bash
npm install
npx expo start          # Expo Go on Android or iPhone
npx expo start --web
```
Then open **Settings** and paste a Claude API key (from the Claude Console) to scan your own photos.

### The whole stack on your computer
With Postgres running locally:
```bash
npx expo export -p web
DATABASE_URL=postgres://postgres:pg@localhost:5432/glimpse_ai_camera npm run dev:server   # http://localhost:3000
```
The dev server serves the exported web app and the functions in `api/` on one address, like Vercel does.

## Colour roles
The brand palette is unchanged apart from the error red, which is now a deeper `#F2453D` (was `#F87171`) so errors never read as the brand pink; it still passes 4.5:1 on every dark surface. Colour means the same thing everywhere (`roles` in `src/lib/theme.ts`): the **brand pink** is the one primary action, **green** is saved or done, **amber** is waiting or needs a look (changes waiting to save, offline, limit hits, plants that are toxic to pets), **red** is only for errors and deleting, and neutrals carry everything secondary.

## Installable builds
- **Android APK**: `.github/workflows/android-apk.yml` builds one on every push to `main` (see the `latest-apk` release).
- EAS: `npx eas-cli@latest build -p android --profile preview`, or `-p ios` with an Apple Developer account.

## Try it on any phone

Anyone can use the web version on an iPhone or Android phone, with nothing to install: open https://glimpse-ai-camera.vercel.app in Safari or Chrome, then tap **Share > Add to Home Screen** (iPhone) or **Install app** (Android). It then opens full screen from its own icon, like an installed app.

On Android you can also install the real app: download it from https://taje-app-downloads.vercel.app, open the file and tap **Install**.

## Expo Go on your own phones, with no computer running

`.github/workflows/expo-go.yml` publishes the app to your Expo account on every push to `main`, for Android and iPhone. It needs one repository secret, `EXPO_TOKEN`, an access token made at expo.dev under **Account settings > Access tokens**. Until that secret exists, the workflow does nothing.

After a run, open its summary on the **Actions** tab and scan the code for your phone with Expo Go (Android) or the Camera app (iPhone). Expo Go has to be signed in to the same Expo account, because since May 2026 it only opens your own projects.

## On an iPhone

The app is built for iOS as well as Android (bundle id in `app.json`). There is no Mac needed for either route.

**1. Free, for trying it out: Expo Go**

1. Install **Expo Go** from the App Store on the iPhone.
2. On a computer with Node.js, on the same Wi-Fi as the phone:
   ```bash
   npm ci
   npx expo start
   ```
3. On a physical iPhone, Expo Go only opens projects from the Expo account it is signed in to. So sign in to Expo Go with your Expo account, and run `npx expo login` with the same account on the computer before `npx expo start`.
4. Scan the QR code with the iPhone camera. The app opens in Expo Go and runs while the computer is on.

Expo Go is for the developer's own testing: it can't share the app with other people.

The camera works in Expo Go. Your own Claude API key goes in Settings, as on Android.

**2. A real installable iPhone app: EAS Build**

This needs a free Expo account and an Apple Developer Program membership (US$99 a year). Expo's free plan includes 15 iOS builds a month, built in Expo's cloud.

```bash
npm install -g eas-cli
eas login
eas init
eas device:create        # register the iPhone for test installs
eas build -p ios --profile preview
```

`eas build` asks you to sign in to your Apple developer account and creates the certificates. When the build finishes, open its link on the iPhone to install. For TestFlight or the App Store, use `--profile production` and then `eas submit -p ios`.

## Checks
`npm test` runs the unit tests, `npm run lint` and `npm run format:check` run ESLint and Prettier, `npm run typecheck` runs TypeScript, and `npm run build:web` builds the web app.
The server tests (accounts, rate limit, demo sandboxes, saved history, search, paging, account isolation, thumbnail size, daily limits, owner view) need a Postgres: `TEST_DATABASE_URL=postgres://postgres:pg@localhost:5432/glimpse_ai_camera npm test`. Without it they are skipped.
GitHub Actions runs all of this on every push to main, with a Postgres service for the server tests (the CI badge above).

## Licence

All rights reserved. Copyright (c) 2026 Tajé Pierre André Thomas. The code is published so people can read it; copying, modifying, distributing or using it needs his written permission. See [LICENSE](LICENSE).
