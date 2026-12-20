# Heroic Packer Mobile

The `mobile-dev` branch packages the existing Heroic Packer application as an Android app using Capacitor.

## Offline behavior

The Android build is intended to work without an internet connection after installation. The web application, stylesheets, scripts, locale JSON files, and WebAssembly optimizer are bundled into the APK by the webpack build and Capacitor sync step.

Image import, XML/JSON parsing, sprite packing, project autosave, and ZIP generation run locally in the app. The locale loader resolves language files against the app's local document base and uses the WebView cache, rather than depending on a remote website.

No online account or backend is required for the core packing workflow. Opening external documentation or websites still requires connectivity.

## Offline smoke test

After installing the APK:

1. Enable airplane mode before launching the app.
2. Open the app and confirm the interface and selected language load.
3. Import local PNG images and their XML/JSON data files.
4. Pack the spritesheet and export a ZIP.
5. Confirm the export appears under `Downloads/heroic`.
6. Change a setting or open a project, close the app, and reopen it to verify local preferences and project autosave.

## Android build

GitHub Actions workflow: `.github/workflows/android-apk.yml`

- Runs on pushes to `mobile-dev` that change app/build files, or manually through Actions.
- Builds the existing TypeScript/React application into `dist/`.
- Generates the Android project with Capacitor.
- Builds a signed release APK and uploads it as a uniquely named artifact.

## Project autosave

The mobile app stores a compressed `.heroic` project snapshot in IndexedDB on-device. It restores the latest snapshot when the app is opened again. Manual `.heroic` import/export remains available.

## Signing and updates

The workflow uses the configured Android release signing secrets. Keep the same keystore and alias for future APK updates so Android can install them over the existing app.
