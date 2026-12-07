# Contributing

Thanks for looking. This is a WIP personal timetable, so small, focused changes
are easier to review than broad rewrites.

Before changing architecture, read [`docs/HANDOFF.md`](docs/HANDOFF.md) and
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Versioning, build and release
rules live in [`BUILDING.md`](BUILDING.md).

## Setup

- Node.js 20+ for the web app and tests.
- No runtime npm dependencies for web/PWA/Android web assets.
- Desktop shell (Electron) is optional:

```bash
npm ci
npm start
```

- Android APK build needs JDK 17, Android SDK build-tools 34.0.0 and
  platform android-35. See [`android/README.md`](android/README.md).

## Test

```bash
npm test          # domain + AI logic tests: 48
npm run build     # single-file HTML
```

UI smoke needs Windows + Edge + the local server:

```bash
node serve.js
# in another terminal:
npm run test:ui   # 29
```

`npm run test:ui` uses `EXPR_FILE=...`; on Windows `cmd.exe` use:

```bat
set EXPR_FILE=tests\ui-smoke.js
node tools/cdp.mjs
```

CI runs syntax checks, logic tests, the single-file build, the Android APK build
and the Electron desktop builds for Windows/macOS/Linux. The UI smoke test (needs
a desktop browser) and real-device testing are not in CI.

## Code notes

- Vanilla ES2019-ish JS, no bundler. `domain.js` is UMD-ish and testable in Node.
- Rendering is string → `innerHTML`, with `data-act` event delegation.
- Per-schedule appearance/ranges live in `schedule.style`; global language,
  features and AI config live in `settings`.
- User text is marked `data-no-i18n`; the English pass must not translate course
  names, rooms or notes.
- `occurrence` is the shared unit for grid/today/reminders/calendar. Keep it
  that way; do not duplicate time logic in `ui.js`.
- Do not add a build step for the web app unless there is a strong reason.

## Never commit

- API keys, tokens, `.env` files, exported backups that may contain an AI key.
- `android/debug.keystore`, `*.jks`, `*.keystore`.
- `dist/`, `release/`, `node_modules/`, `android/build/`,
  `android/app/src/main/assets/www/`, `.shots/`.
- The original WakeUp APK or decompiled code/resources.

## Pull requests

- Keep the change scoped; explain what user-visible behavior changes.
- Run `npm test` and `npm run build`. If you touched UI, include a screenshot
  or describe the manual check.
- Update `CHANGELOG.md` for notable changes and `docs/` when behavior/architecture
  changes.
- Do not include private course data in screenshots; the demo timetable is
  fictional on purpose.

## License

By contributing, you agree your changes are licensed under the repository's MIT
license. Third-party assets keep their own licenses; see
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
