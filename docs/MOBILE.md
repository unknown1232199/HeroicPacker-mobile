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

## Low-memory processing

The mobile branch keeps the existing interface and runs the packing workflow locally. Performance work focuses on internal processing rather than visual changes:

- Image trimming scans alpha bounds in one pass.
- Lanczos scaling reuses a single premultiplied source row instead of allocating a full-image floating-point copy.
- Bulk repacking calculates sheet dimensions before rendering and renders one output sheet at a time, avoiding a retained canvas for every sheet.
- ZIP and image loaders use indexed iteration rather than repeatedly shifting large arrays.
- Sheet-to-texture matching uses indexed queues to avoid repeatedly scanning and splicing the full image list.
- Project manifests are written without unnecessary pretty-print whitespace.

These changes reduce avoidable CPU work and peak temporary memory. They do not guarantee that every exceptionally large image can fit within a device's available memory; Android WebView and the operating system still impose device-specific limits.

## Performance verification

After an APK build, test on a lower-memory Android device with:
1. A folder containing many small PNG sprites and matching XML/JSON files.
2. A large PNG that exercises trimming and scaling.
3. A ZIP containing several sheets for bulk optimization.
4. A multi-sheet output to confirm the export remains correct.
5. A saved `.heroic` project reopened after restarting the app.

Compare output dimensions and sprite positions with the original workflow. The Android build workflow runs TypeScript validation before bundling.
