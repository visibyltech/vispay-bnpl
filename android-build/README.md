# VisPay Android APK Build Guide (Capacitor)

VisPay is distributed directly as a signed Android APK hosted outside Google Play Store.
The web hosting deployment does **not** automatically compile an APK; run the steps below on a machine with Node.js, JDK 17+, and the Android SDK to produce a real signed release APK.

## Prerequisites
- Node.js 20+
- Java Development Kit (JDK) 17 or 21
- Android Studio / Android SDK Platform 34+ (`ANDROID_HOME` configured)

## Build Steps
```bash
# 1. Install dependencies & build the web bundle
npm install
npm run build

# 2. Add Capacitor Android platform (first time only)
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/app @capacitor/status-bar @capacitor/splash-screen
npx cap add android

# 3. Sync built assets into android/
npx cap sync android

# 4. Generate a signed release APK
cd android
./gradlew assembleRelease
```

The unsigned/signed APK output will be located at:
`android/app/build/outputs/apk/release/app-release.apk`

## Hosting the APK & Wiring the Download Popup
1. Upload the signed `app-release.apk` to your object storage or GitHub Releases (HTTPS URL).
2. Configure these environment variables on your production web server:
   - `APK_DOWNLOAD_URL` — direct HTTPS URL to the APK file
   - `APK_VERSION` — e.g. `1.0.0`
   - `APK_FILE_SIZE` — e.g. `14.2 MB`
   - `APK_SHA256` — SHA-256 checksum for integrity verification

Once `APK_DOWNLOAD_URL` is set, the **Download Android App** popup in VisPay automatically enables the direct APK download button with version, size, checksum, and Android sideload instructions.

## Android Back Button Handling
`src/lib/androidBridge.ts` hooks into the browser History API and Capacitor's `App.addListener('backButton', ...)` when running inside the native shell so internal views step backward cleanly without exiting the app prematurely.
