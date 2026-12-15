# Heroic Packer Mobile

The `mobile` branch packages the existing Heroic Packer application as an Android app using Capacitor.

## Android build

GitHub Actions workflow: `.github/workflows/android-apk.yml`

- Runs on pushes to `mobile` that change app/build files, or manually through Actions.
- Builds the existing TypeScript/React application into `dist/`.
- Generates the Android project with Capacitor.
- Builds a debug APK and uploads it as the `heroic-packer-mobile-debug` artifact.

## Project autosave

The mobile app stores a compressed `.heroic` project snapshot in IndexedDB on-device. It restores the latest snapshot when the app is opened again. Manual `.heroic` import/export remains available.

## Signing and updates

The first workflow produces a debug-signed APK for installation/testing. A stable release signing key must be configured as GitHub Actions secrets before distributing release APKs or guaranteeing in-place updates between signed releases.
