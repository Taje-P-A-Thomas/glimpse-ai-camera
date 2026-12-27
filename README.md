# Glimpse · AI camera (concept app)

![CI](https://github.com/Taje-P-A-Thomas/glimpse-ai-camera/actions/workflows/ci.yml/badge.svg)

Point your phone at a **receipt, a menu or a plant** and Claude explains it: line items and bill splitting, translated dishes with dietary flags, or the plant's name, health and care guide. One React Native codebase for **Android, iPhone and web**.
Concept project by **Taje Thomas**. Bundled sample photos (made-up businesses) work without an API key.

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
| Storage | AsyncStorage (scan history), SecureStore (API key) |
| Builds | GitHub Actions APK workflow, EAS profiles, static web export |

## Architecture
```
Home ──► Scan (camera / library) ──► prepare(): resize + base64
                                       │
                                       ▼
                     analyse(mode) ── Claude (image + mode prompt + JSON schema)
                                       │  typed result
                                       ▼
                     Result: ReceiptView | MenuView | PlantView  ──► askAbout() follow-ups
```

## Run it
```bash
npm install
npx expo start          # Expo Go on Android or iPhone
npx expo start --web
```
Then open **Settings** and paste a Claude API key (from the Claude Console) to scan your own photos.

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
`npm test` runs the unit tests, `npm run lint` and `npm run format:check` run ESLint and Prettier, and `npm run typecheck` runs TypeScript.
GitHub Actions runs all four on every push to main (the CI badge above).

## Licence

All rights reserved. Copyright (c) 2026 Tajé Pierre André Thomas. The code is published so people can read it; copying, modifying, distributing or using it needs his written permission. See [LICENSE](LICENSE).
