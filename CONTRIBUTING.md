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
npm test          # logic tests (suites: domain / AI / holidays / store / importer / edu / schools / i18n
                  # / secret / sync / sync-server / feedback / native / context; counts come from the actual run)
npm run build     # single-file HTML
```

UI smoke (`npm run test:ui`) works on Windows / macOS / Linux with Edge or Chrome
installed: `tools/ui-test.mjs` starts the local server, runs `tests/ui-smoke.js`
in a headless browser via `tools/cdp.mjs`, prints pass/fail counts and exits
non-zero on failure. If the browser lives in a non-standard place, point
`SAKURA_BROWSER` at its executable.

```bash
npm run test:ui   # UI smoke (counts come from the actual run)
```

Android native pure-Java logic tests (`tool` chain: `tools/android-test.mjs`)
compile `NativeLogic.java` + `NativeLogicTest.java` with a JDK found via
`JAVA_HOME`, `.android-build/jdk` or `PATH`, and run without Android SDK / Gradle:

```bash
npm run test:android   # Android native logic tests (needs JDK 17; CI Android job runs them too)
```

Test counts change with every version, so the docs do not hardcode them — refer
to the actual output of `npm test` / `npm run test:ui`. CI runs
`node tools/check-docs.mjs`, which fails if a living doc hardcodes a test count
or if any version marker disagrees.

CI runs syntax checks, logic tests, the single-file build, the doc check, the UI smoke test
(windows-latest + headless Edge) and the Android APK + Electron desktop builds for
Windows/macOS/Linux, publishes them to GitHub Releases and publishes the version
metadata to npm via OIDC Trusted Publishing (no long-lived token). Real-device
testing is still manual.

## Code notes

- **更新公告（`assets/js/release-notes.js` 的 `SakuraReleaseNotes`）的写法**：每条更新是一个列表项（界面上一条对应一个圆点），
  所以每条写成一句短话、一条只说一件事；不要把好几件事塞进一条长段落（手机上折成两行后，
  圆点之间会显得隔了两行）。每条公告同时写 `zh` 与 `en`（`title` 可选；`items` 一一对应、数量一致；英文不要出现中文），
  英文界面直接取 `en`，不再依赖 `i18n.js` 文本匹配；`tests/i18n.test.js` 会逐条校验双语结构。细节留在 `CHANGELOG.md` 或 commit message 里。

- Vanilla ES2019-ish JS, no bundler. `domain.js` is UMD-ish and testable in Node.
- Rendering is string → `innerHTML`, with `data-act` event delegation.
- Per-schedule appearance/ranges live in `schedule.style`; global language,
  features and AI config live in `settings`.
- User text is marked `data-no-i18n`; the English pass must not translate course
  names, rooms or notes.
- `occurrence` is the shared unit for grid/today/reminders/calendar. Keep it
  that way; do not duplicate time logic in `ui.js` / `ui-*.js`.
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
- **Sync all relevant documentation in the same commit.** This is mandatory,
  not optional. See the table below; `README.md` and `README.en.md` are always
  included when user-visible behavior changes. Numbers and status in docs must
  come from the actual code / `npm test` output, never from the previous doc.
  Never hardcode test counts — they change every version; write "以实际输出为准"
  instead (`tools/check-docs.mjs` rejects hardcoded counts in living docs).
- **Clean up local temporary artifacts after every version iteration.** Remove
  CDP/browser temp profiles (`%LOCALAPPDATA%\Temp\sakura-cdp-*`, `tide-*`,
  `v-*`), build caches and other throwaway files generated during the
  iteration. Only the cloud backup on GitHub needs to be retained; do not
  leave local temp copies behind.
- Do not include private course data in screenshots; the demo timetable is
  fictional on purpose.

### Documentation sync checklist

| Change | Documents to update |
|---|---|
| User-visible behavior | `README.md`, `README.en.md`, `CHANGELOG.md`, `docs/USER_GUIDE.md` |
| Architecture / data model / storage | `docs/ARCHITECTURE.md`, `docs/HANDOFF.md` |
| Version bump | the 7 places listed in `BUILDING.md` §2, plus `docs/HANDOFF.md`, `docs/DEVLOG.md` |
| Test suite change (added / renamed / removed suites) | update the suite names (never the counts) in `README.md`, `README.en.md`, this file, `docs/HANDOFF.md`, `docs/ARCHITECTURE.md`; `docs/DEVLOG.md` / `CHANGELOG.md` history entries stay untouched |
| Android permissions / bridge / native classes | `android/README.md`, `docs/ARCHITECTURE.md`, both READMEs |
| Security (key storage, signing, Electron bridge) | `SECURITY.md`, `docs/HANDOFF.md`, both READMEs |
| Dependencies | `THIRD_PARTY_NOTICES.md`, `LICENSES/`, both READMEs |
| Reverse-engineering conclusions | `docs/REA-NOTES.md`, `docs/ARCHITECTURE.md` |
| Build / release process | `BUILDING.md`, this file, `docs/HANDOFF.md` |

Before commit, run the doc check (same one CI runs — it compares every version
marker and rejects hardcoded test counts in living docs):

```bash
node tools/check-docs.mjs
```

## License

By contributing, you agree your changes are licensed under the repository's MIT
license. Third-party assets keep their own licenses; see
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
