# 樱花课程表 · Sakura Schedule

> Live your week like sakura season.
>
> A local-first university timetable: week view, today, one-off temporary
> changes, system reminders, system calendar, and CSV / ICS / share-code
> import-export. No account, no ads, no cloud.

[![CI](https://github.com/Matchalove666/sakura-schedule/actions/workflows/ci.yml/badge.svg)](https://github.com/Matchalove666/sakura-schedule/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2ea44f.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-339933.svg)](package.json)
[![Status: WIP](https://img.shields.io/badge/status-WIP-f59e0b.svg)](#current-status)

> [!WARNING]
> **This is a WIP snapshot, not a finished product.** Current version `1.58.0`;
> appearance, the AI assistant, PDF/Word/Excel smart import, and PWA / desktop /
> Android packaging are still being iterated on.
> If you plan to continue development, read [`docs/HANDOFF.md`](docs/HANDOFF.md)
> first; the full story is in [`docs/DEVLOG.md`](docs/DEVLOG.md).

**English** · [中文](README.md)

---

## Download

**Android (most common)**: tap the link below to download the APK, then allow
"install unknown apps" when prompted.

> [Download latest APK](https://github.com/Matchalove666/sakura-schedule/releases/latest/download/sakura-schedule.apk)

- Older versions and desktop builds (Windows / macOS / Linux) are on the
  [Releases](https://github.com/Matchalove666/sakura-schedule/releases) page.
- To install: ① open the link above in a mobile browser and download; ② open the
  APK and allow installs from this source when asked; ③ the "Sakura Schedule"
  icon appears on your home screen.

> This project is now on [**Afdian (爱发电)**](https://afdian.com/a/matcha666love) ([support page](https://afdian.com/item/aaa2e41afee411f1ba9152540083324c)) — feel free to follow and support ongoing development (free, ad-free, and local-first).

---

## Current status

- **Working**: web, PWA, Android WebView shell, one-off temporary changes,
  reminders / calendar, import-export, new-timetable + setup flow after import
  (name / weeks / smart setup / fine-tune / confirm each period), per-schedule
  appearance and range, Simplified Chinese / Traditional Chinese / English
  (including the app name and Android launcher label), four themes (dusk /
  sakura / light / night, each with a matching launch screen), IndexedDB
  persistence with quota warnings, and in-app update detection with APK
  download/install.
- **Experimental**: AI assistant (natural-language schedule edits),
  PDF/Word/Excel smart import, primary-hue palette, Electron desktop shell,
  iOS icon pack.
- **Tested on a phone**: the Android build has been used on a real device. The
  APK passes signing, manifest, dex, resource and bridge-parameter checks, with
  a fixed signature for clean over-the-air updates. It is debug-signed.
- **Naming**: the product is called “樱花课程表” (Sakura Schedule). The code
  package `cn.sakura.schedule`, storage key `sakura.db.v1` and share-code prefix
  `SAKURA1-` have all been unified under the sakura identity (the historical
  Tide / 潮汐课表 names survive only in docs and history).

The data model is inspired by the open-source `WakeUp课程表` (Apache-2.0) and by
static analysis of the original APK 6.2.10 via REA / apktool / JADX; no original
code, resources, fonts or icons were copied. See
[`docs/REA-NOTES.md`](docs/REA-NOTES.md).

---

## Highlights

- **Week view**: Monday–Sunday × 13 periods by default (period times are
  editable); a course can span multiple periods, conflicts split into lanes with
  a red dot; only courses with explicit odd/even weeks fade in other weeks;
  today has a live time rail.
- **Today**: current class, next-class countdown, today's progress ring,
  tomorrow preview. The clock page's entry is hidden but the code is kept.
- **Courses**: one course can have multiple time slots; weeks support `1-16`,
  odd weeks, even weeks and discrete weeks.
- **Change it just this once**: cancel, move room, or postpone a class for only
  the selected day; week view, today, reminders and calendar all follow.
- **Multiple schedules**: one per term; copy, rename, delete; each has its own
  appearance and display range.
- **Custom range**: show only a slice of weeks / periods / days; or weekdays only.
- **Appearance**: multiple themes (including sakura), per-schedule cell height,
  radius, opacity, course font size, header font size, text/course/line colors,
  color overlay, centering, grid/dashed lines, show time/location/teacher/note,
  `@` prefix, non-current-week opacity, detail time bar, bottom padding, dark
  overlay; plus a primary-hue palette, follow ratio, course saturation, block
  fill, and script day labels.
- **Theme launch screens**: dusk / sakura / light / night each have a launch
  screen in their own colour tone; the theme (or system dark when following the
  system) is detected before first paint and the status bar colour follows.
- **Timetable background**: put a photo behind the week grid; images are compressed and stored on-device, with an adjustable overlay so text stays readable.
- **Period times**: Settings → Period times; scroll wheels set how many periods a day
  (1–20) and each period's start/end. Saving applies to the grid, reminders and calendar.
- **Setup flow after import**: every import path (school system, smart
  recognition, image, CSV, share code) creates a **new timetable** instead of
  overwriting the current one, then opens a setup flow: ① name the new
  timetable; ② change the term's week count, with an entry to "Edit weeks &
  term start date" in Settings; ③ set class times — "Smart setup" by default
  (set the class length and break length, then the start/end of the morning,
  afternoon and evening blocks, with a live preview of periods; with "Long
  break" on, every two morning periods form one block and a configurable long
  break is inserted between adjacent blocks) or "Fine-tune"
  to edit period by period; after confirming you go to the "Confirm times" page
  to confirm each period's time one by one. If the imported timetable already
  carries its own period times, smart setup is skipped and you land on the
  confirm page directly.
- **School-system import**: log in to your school's system inside the app's
  built-in browser to read the timetable directly (Qiangzhi, new Zhengfang,
  service-hall / CAS and more). The school picker is a full-screen A–Z list with
  a right-side alphabet index you can drag to jump, search results sorted by
  relevance at the top, and a hint to enter the school-system URL manually if it
  is not listed. The built-in browser
  defaults to a desktop user-agent (older Qiangzhi/Zhengfang sites often require
  it; switch back to mobile any time). If it still can't open the site, you get
  "Reload / Open in browser", a "Continue" option for certificate warnings and
  window.open support — older systems no longer hang on a blank page.
- **Full-clone share code + QR**: a share code compresses the whole timetable
  (period times, start date, weeks and appearance) into a text snippet or QR
  code; scanning or pasting imports it ready-to-use with no further setup — one
  person imports, the whole class reuses it.
- **Onboarding guide**: an empty timetable shows a "3 steps" guide (import a
  timetable → confirm times → turn on reminders) and a prominent "Import
  timetable" button, so new users see where to start immediately.
- **Class reminders**: reminders follow the timetable; a course that runs several periods
  in a row (a double/triple period) reminds you once at its first period, and the
  end-of-class reminder fires when the whole block ends. On Android 12+ you must
  allow "Alarms & reminders" (startup shows a mandatory prompt you cannot skip
  until it is allowed), or reminders cannot fire on time; Settings → Reminders &
  notifications shows the exact-alarm status with a shortcut to turn it on.
  Lock-screen notifications are required too: the mandatory guide takes you to
  the system notification manager to enable "Lock-screen notifications" and
  "Heads-up notifications" (plus "Wake screen for notifications" if you want
  the screen to light up) before you can continue; the "Lock-screen
  notifications" row on the same page lets you check it again any time. Real
  class reminders can also light up the screen and open a full-screen reminder
  page when the "Full-screen reminder" switch is on (Android 14+ needs "Full-screen
  notifications" allowed).
- **Test class reminder**: in Settings → Reminders & notifications, the
  "Test class reminder" button creates a temporary "Test course" that starts in
  5 seconds and fires a real class-start notification — it is never saved to the
  timetable, so you can verify the notification path safely (if exact alarms are
  not allowed yet, it first guides you to allow them).
- **Test full-screen reminder**: the "Test full-screen reminder" button shows a
  dismissible full-screen "Test course" after 5 seconds (lights up the screen when
  locked or off); it is never saved to the timetable.
- **Delete a timetable**: in the timetable manager, each row has a delete button
  at the end; the timetable is removed only after you confirm.
- **Feature toggles**: 30+ features can be individually disabled — the entry
  disappears but the data stays.
- **Language**: Settings → Language, Simplified Chinese / Traditional Chinese /
  English / follow system; the app name and launcher label switch too;
  12/24-hour clock.
- **AI assistant (experimental)**: connect your own OpenAI-compatible endpoint
  and edit the timetable in natural language; changes are listed, confirmed,
  then written, and can be undone.
- **Import/export**: CSV, ICS, full JSON backup, `SAKURA1-` share codes, and
  PDF/Word/Excel/image smart recognition.
- **Account & sync (optional)**: sign up to back up the timetable, encrypted, to your
  own server and restore it on a new phone. The server only sees ciphertext; a recovery
  code gets you back in if you forget the password. Without signing in nothing changes.
- **Smart timetable recognition**: upload a PDF / Word / Excel timetable and it
  auto-detects courses, teachers, rooms, days, periods and weeks, plus the term
  start/end dates.
- **Offline image recognition (Android / desktop)**: the Android app bundles ML Kit
  Chinese OCR, and the desktop app (Windows / macOS / Linux) uses the system OCR
  (`Windows.Media.Ocr` / Apple Vision / Tesseract), so **timetable screenshots work
  without configuring AI** (runs on-device, no network, no API key). If AI is
  configured it is still tried first; a text-only model failure falls back to the
  built-in offline OCR, and an "Offline OCR" button is available too. The plain web
  build keeps the AI setup guide when unconfigured — offline recognition there is
  in development.
- **Feedback**: one-tap "Report an issue" in settings copies diagnostics
  (version / platform / screen / storage / recent errors) and opens a form —
  no login needed.
- **Four forms**:
  - Web: double-click `index.html` or run `node serve.js`.
  - PWA: `manifest.webmanifest` + `sw.js`, installable over HTTP.
  - APK: WebView shell + native bridge; exact alarm scheduling (on Android 12+
    you must allow "Alarms & reminders" — startup guides you until it is
    allowed, with an inexact fallback kept on the native side), high-priority system banner notifications,
    end-of-class reminders, write to system calendar, reschedule on boot, and
    in-app update download/install.
  - Desktop: Electron shell (WIP); save-file bridge plus an AI request proxy
    (forwarded from the main process, bypassing browser CORS).

---

## Screenshots

Screenshots of the current working tree (not design mockups):

![Week view](docs/screenshots/week.png)

![Settings](docs/screenshots/settings.png)

![AI assistant](docs/screenshots/ai.png)

<p align="center">
  <img src="docs/screenshots/mobile.png" alt="Mobile week view" width="280">
</p>

---

## Quick start

### Web / PWA

No `npm install`, no build step.

```bash
git clone https://github.com/Matchalove666/sakura-schedule.git
cd sakura-schedule
node serve.js
# http://127.0.0.1:5188
```

You can also double-click `index.html`. PWA install, notifications and the
Service Worker need HTTP, so use `serve.js` or any static server for the root
directory.

### Android APK

Requires JDK 17, Android SDK `build-tools;34.0.0` and `platforms;android-35`,
plus `zip`.

```bash
cd android
bash build.sh
# output: android/sakura-schedule.apk, dist/樱花课程表.apk
```

- The build script syncs `index.html` / `assets` / `icons` from the repo root
  into `android/app/src/main/assets/www`; that directory is generated and not
  committed.
- `android/debug.keystore` is a fixed debug keystore (public password) committed
  so CI builds are reproducible; use your own keystore for real distribution.
- The current APK's display name is “樱花课程表”; the package name is
  `cn.sakura.schedule`.

### Desktop (Electron, WIP)

```bash
npm ci
npm start                    # development run
npm run build:desktop:win    # Windows portable
npm run build:desktop:mac    # macOS dmg / zip
npm run build:desktop:linux  # Linux AppImage / deb
```

`main.js` / `preload.js` provide a save-file bridge and an AI request proxy
(`ai-request` in the main process); desktop AI requests no longer hit browser CORS.

### iOS

The repo only contains icon/splash artifacts and source SVGs — **there is no
Xcode project and no native iOS app**. `dist/ios` is an icon pack; don't treat it
as an installable iOS app.

---

## AI assistant (experimental)

Settings → Other → **AI 助手** (AI assistant), then fill in:

- Endpoint: any OpenAI-compatible API (default DeepSeek)
- API key
- Model name (default `deepseek-chat`)

Once configured, an AI button appears in the bottom-right of the week view. It
understands commands like “move Data Structures to Wednesday periods 3–4”,
“delete Film Aesthetics”, “make all courses 16 weeks”, or you can paste text to
generate a whole timetable. Every change shows a list first; it only writes to
the store after confirmation, and it can be undone.

**Please read before using:**

- The key is never stored in `localStorage` or exported in backups: Android uses
  the system Keystore, the desktop shell uses `safeStorage`, and the web build
  keeps it in per-session storage. Still use a separate, limited key.
- The web build is limited by browser CORS; the Android shell proxies HTTP via
  `AndroidSakura.aiRequest` and the desktop shell via `window.electronAi`.
  Requests retry once on network errors/timeouts/429/5xx and report classified errors.
- This is experimental; model output is not guaranteed — review the list before
  confirming (JSON parse / action resolve / apply-undo are covered by logic tests).

---

## Smart import (PDF / Word / Excel)

Import page → **智能识别课程表** (smart timetable recognition), upload `.pdf` /
`.docx` / `.xlsx` (`.doc` / `.xls` are also accepted). Files are parsed locally
and never uploaded:

- PDF via pdf.js, Word via mammoth, Excel via SheetJS;
- then parsed with the self-describing format
  `code-name[section] teachers weeks,weekday X,periods N-M,room`, handling
  PDF line-wrapping, cross-row de-duplication, multi-slot merging and week
  ranges;
- Excel grid sheets (rows = periods, columns = weekdays) get a separate
  grid-parser fallback;
- results are previewed first; nothing is written until you tap
  “写入当前课表” (write into current schedule).

Accuracy depends on the file's layout; scans (image-only, no text layer) or
unusual formats may not parse completely.

---

## Tests

```bash
npm test                                        # logic tests (domain / AI / holidays / store / importer / edu / schools / i18n
                                                # / secret / sync / sync-server / feedback / native / context)
npm run test:android                            # Android native pure-Java logic tests (needs JDK 17; CI Android job runs them too)
npm run build                                   # single-file HTML
```

Test counts change with every version, so these docs do not hardcode them — use the actual output of `npm test` / `npm run test:ui` (`tools/check-docs.mjs` in CI rejects hardcoded counts).

Real-browser interaction (cross-platform: any machine with Edge or Chrome; `npm run test:ui` starts the local server and a headless browser for you):

```bash
npm run test:ui                                 # UI smoke (real browser)
```

`tools/cdp.mjs` can also inject `tests/mock-bridge.js` to simulate the Android
native bridge in a desktop browser:

```bash
INJECT_FILE=tests/mock-bridge.js node tools/cdp.mjs "window.__nativeCalls"
```

CI (GitHub Actions) runs logic tests, syntax checks, the single-file build, the
doc check (`tools/check-docs.mjs`), the UI smoke test (windows-latest + headless Edge) and the Android native
pure-Java logic tests (in the `build-android` job), then builds the
Android APK and Electron desktop shells for Windows/macOS/Linux, publishes
them to GitHub Releases and publishes the version metadata to npm (read by
the npmmirror mirror for in-app update checks; uses npm Trusted Publishing
(OIDC), no long-lived token needed); real-device testing stays manual.

---

## Project structure

```text
sakura-schedule/
├─ index.html                 web entry
├─ manifest.webmanifest       PWA manifest
├─ sw.js                      Service Worker
├─ build.js                   single-file HTML build
├─ serve.js                   local static server
├─ main.js / preload.js       Electron desktop shell (WIP)
├─ assets/
│  ├─ css/                    tokens / day-font / sectioned stylesheets (base → views → components → timetable → profile → features → import → polish)
│  └─ js/
│     ├─ domain.js            weeks/conflicts/occurrence/CSV/ICS/share code
│     ├─ store.js             IndexedDB + localStorage store; per-schedule style/range
│     ├─ secret.js            key storage routing (Keystore / safeStorage / session)
│     ├─ native.js            Android bridge (alarms/calendar/files/update/offline OCR)
│     ├─ i18n.js              Simplified / Traditional Chinese + English
│     ├─ holidays.js          public holidays and make-up working days
│     ├─ ai.js                AI assistant (experimental)
│     ├─ importer.js          PDF/Word/Excel/image smart import
│     ├─ sync-crypto.js       key derivation and crypto for sync (pure)
│     ├─ sync.js              account and cloud sync (network + state)
│     ├─ release-notes.js     bilingual (zh/en) structured release notes data
│     ├─ ui.js                core: rendering + state + week/today views
│     ├─ ui-import.js         import/export, import setup flow, section times, account sync
│     ├─ ui-settings.js       settings pages, modals, permission checks, version check & changelog
│     ├─ ui-ai.js             AI panel
│     ├─ ui-gestures.js       gestures, drag & drop, event wiring, temp adjustments
│     ├─ ui-actions.js        action dispatch, setup/sync actions, timers
│     ├─ main.js              boot/reminders/native sync
│     └─ vendor/              pdf.js / mammoth / SheetJS (vendored)
├─ server/                    sync backend (Cloudflare Worker + D1, optional)
├─ android/                   Java WebView shell (no Gradle; aapt2 direct build)
├─ build/                     Electron icon
├─ docs/
│  ├─ ARCHITECTURE.md
│  ├─ DEVLOG.md               development history
│  ├─ HANDOFF.md              handoff for the next AI / developer
│  ├─ REA-NOTES.md            original APK reverse-engineering notes
│  └─ screenshots/            current screenshots
├─ icons/                     icon / splash sources
├─ tests/                     logic tests + UI smoke + native-bridge mock
├─ tools/                     screenshot / rasterization tooling
├─ LICENSES/                  OFL and other third-party licenses
├─ CONTRIBUTING.md
├─ SECURITY.md
├─ CHANGELOG.md
└─ THIRD_PARTY_NOTICES.md
```

`dist/`, `release/`, `node_modules/`, `.shots/`, `android/build/` and
`android/app/src/main/assets/www/` are generated and excluded via `.gitignore`.

---

## History and design decisions

- [`docs/DEVLOG.md`](docs/DEVLOG.md): from the 2026-11-17 web version, hand-rolled
  APK toolchain, one-off overrides and REA reverse engineering, to the 2026-12
  sakura theme, AI assistant, and PWA/desktop/iOS packaging.
- [`docs/HANDOFF.md`](docs/HANDOFF.md): current state, known gaps, next steps,
  release process, and what not to commit.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): layers, occurrence, storage,
  Android shell, threading rules.
- [`docs/REA-NOTES.md`](docs/REA-NOTES.md): original APK 6.2.10 settings fields,
  resource text, adopted/skipped list.
- [`BUILDING.md`](BUILDING.md) §10 / [`CONTRIBUTING.md`](CONTRIBUTING.md):
  **documentation sync is mandatory** — when a change affects features,
  version, test counts or runtime forms, update every related document in the
  same commit, including both READMEs.

A few key decisions:

- **WebView shell rather than native Compose**: web, PWA, Android and desktop
  share one HTML/CSS/JS codebase; only alarms, calendar, files and AI proxying
  go native.
- **IndexedDB with a localStorage fallback rather than Room/SQLite**: zero
  backend, zero dependencies, migrate via JSON backup; the cost is data loss on
  uninstall and no transactions. A revision key reconciles the two stores on
  startup, and quota warnings prompt a backup export.
- **AI proposes, never auto-commits**: every change is previewed, confirmed, then
  applied, with undo.
- **One-off changes via an override table**: `sessionId + date` overrides a single
  day; week view, today, reminders and calendar share one occurrence.
- **debug signing**: fine for personal use / friends; use a real keystore for
  distribution.

---

## Known gaps

- Used on a real Android phone, but the native bridges (system calendar writes,
  high-priority notifications) still need ongoing verification. On Android 12+
  "Alarms & reminders" is required: the app blocks startup with a mandatory
  prompt until it is allowed; the native side still falls back to inexact
  scheduling as a safety net.
- The AI assistant has logic tests (including network errors, timeouts, retry
  and error classification); the key uses OS keychain/Keystore; Android and
  desktop have request proxy bridges, while the web build is still CORS-limited.
- iOS packaging has no unified script; iOS is only an icon pack, with no Xcode
  project.
- The desktop widget's code is kept but temporarily disabled (`android:enabled="false"`
  in the manifest).
- PDF/Word/Excel smart import parses “self-describing + grid” formats; scans
  (no text layer) and unusual layouts may not parse — fall back to the AI
  assistant.
- Dynamic color-theming (auto palette from the wallpaper) is not implemented yet.
- Calendar is write-only; reminder window is 60 days; OEM ROM background limits.
- Sync needs your own `server/` deployment (`wrangler deploy`); the default
  `*.workers.dev` host is unreliable on some networks in mainland China.
- Sync is whole-file with a revision number: two devices editing at once get a
  conflict prompt, no row-level merge.
- End-to-end encryption means a lost password needs the recovery code; if both are
  gone the cloud copy cannot be decrypted (the server holds no key).
- Documentation sync is now mandatory (`BUILDING.md` §10); report any stale text
  via Issues.

---

## License

The code in this repository is [MIT](LICENSE).

Third-party:

- Parisienne font subset: SIL OFL 1.1, see
  [`LICENSES/Parisienne-OFL.txt`](LICENSES/Parisienne-OFL.txt).
- pdf.js (Apache-2.0), mammoth.js (BSD-2-Clause), SheetJS (Apache-2.0): shipped
  under `assets/js/vendor/` for smart-import parsing; licenses under
  [`LICENSES/`](LICENSES/).
- WakeUp课程表 (`YZune/WakeupSchedule_Kotlin`, Apache-2.0): data model and
  product concepts only — no code or resources copied.
- REA / apktool / JADX are used only for local static analysis and are not
  distributed.
- Details in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

