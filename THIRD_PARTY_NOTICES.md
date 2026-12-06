# Third-party notices

This repository's own code is MIT-licensed (see `LICENSE`). The following
components are referenced, embedded, or used as build tooling.

## Parisienne (embedded font subset)

- File: `assets/css/day-font.css` (WOFF2 subset, base64)
- Use: Latin day-label script in the timetable header
- License: SIL Open Font License 1.1 (OFL-1.1)
- License text: [`LICENSES/Parisienne-OFL.txt`](LICENSES/Parisienne-OFL.txt)
- Upstream: <https://fonts.google.com/specimen/Parisienne>
- Copyright belongs to the Parisienne project authors. The subset contains
  only the Latin letters used by Mon–Sun labels.

## WakeUp课程表 / WakeupSchedule_Kotlin

- Upstream: <https://github.com/YZune/WakeupSchedule_Kotlin>
- License: Apache-2.0
- Use: this project references its timetable data model and product concepts,
  and documents publicly observable settings/field names found through static
  analysis. No original source code, APK resources, fonts, icons or assets are
  copied into this repository.

## Analysis tooling (not distributed)

- REA 6.8 (reverse-engineering agent), apktool 3.0.2, JADX 1.5.1, Android SDK
  build-tools/aapt2, Temurin JDK.
- These were used locally to inspect the user-provided APK and build the APK.
  They are not bundled in this repository or its releases.

## Vendored browser libraries (runtime)

Bundled under `assets/js/vendor/` so the smart timetable importer works offline
in the web app, PWA, Android WebView and Electron shell.

### pdf.js (Mozilla)

- Files: `assets/js/vendor/pdf.min.js`, `assets/js/vendor/pdf-worker-src.js`
- Use: PDF text extraction for the smart importer.
- License: Apache-2.0
- License text: [`LICENSES/pdfjs-Apache-2.0.txt`](LICENSES/pdfjs-Apache-2.0.txt)
- Upstream: <https://github.com/mozilla/pdf.js>

### mammoth.js

- File: `assets/js/vendor/mammoth.browser.min.js`
- Use: `.docx` text extraction for the smart importer.
- License: BSD-2-Clause
- License text: [`LICENSES/mammoth-BSD-2-Clause.txt`](LICENSES/mammoth-BSD-2-Clause.txt)
- Upstream: <https://github.com/mwilliamson/mammoth.js>
- Copyright (c) 2013, Michael Williamson. All rights reserved.

### SheetJS (xlsx)

- File: `assets/js/vendor/xlsx.full.min.js`
- Use: `.xlsx` cell reading for the smart importer.
- License: Apache-2.0
- License text: [`LICENSES/xlsx-Apache-2.0.txt`](LICENSES/xlsx-Apache-2.0.txt)
- Upstream: <https://git.sheetjs.com/sheetjs/sheetjs> (community edition)

## Build/runtime dependencies

- Electron and electron-builder are listed as devDependencies in
  `package.json`; they are installed by the developer, not vendored here.
- The web/PWA/Android web assets depend only on the vendored copies under
  `assets/js/vendor/` (see above); they are not fetched from a CDN at runtime.
- Optional AI assistant: talks to a user-configured OpenAI-compatible endpoint
  (default model `deepseek-chat`). No API key, account or endpoint credential is
  included in this repository.

## Demo data

The example timetable, course names, teachers and rooms are fictional. They do
not describe a real person or institution.
