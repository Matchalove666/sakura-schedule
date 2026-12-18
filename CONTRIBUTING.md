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
npm test          # logic tests: 221
                  # domain 57 + AI 24 + holidays 10 + store 15
                  # + importer 16 + edu 38 + schools 9 + i18n 11
                  # + secret 8 + sync 13 + sync-server 20
npm run build     # single-file HTML
```

UI smoke needs Windows + Edge + the local server:

```bash
node serve.js
# in another terminal:
npm run test:ui   # 94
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

- **更新公告（`RELEASE_NOTES`）的写法**：每条更新是一个列表项（界面上一条对应一个圆点），
  所以每条写成一句短话、一条只说一件事；不要把好几件事塞进一条长段落（手机上折成两行后，
  圆点之间会显得隔了两行）。同一条文本还要加进 `assets/js/i18n.js` 的英文词条（英文界面的公告和更新弹窗靠它翻译）。细节留在 `CHANGELOG.md` 或 commit message 里。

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
- **Sync all relevant documentation in the same commit.** This is mandatory,
  not optional. See the table below; `README.md` and `README.en.md` are always
  included when user-visible behavior changes. Numbers and status in docs must
  come from the actual code / `npm test` output, never from the previous doc.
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
| Test count / suite change | every number in `README.md`, `README.en.md`, this file, `docs/HANDOFF.md`, `docs/ARCHITECTURE.md`, `docs/DEVLOG.md` |
| Android permissions / bridge / native classes | `android/README.md`, `docs/ARCHITECTURE.md`, both READMEs |
| Security (key storage, signing, Electron bridge) | `SECURITY.md`, `docs/HANDOFF.md`, both READMEs |
| Dependencies | `THIRD_PARTY_NOTICES.md`, `LICENSES/`, both READMEs |
| Reverse-engineering conclusions | `docs/REA-NOTES.md`, `docs/ARCHITECTURE.md` |
| Build / release process | `BUILDING.md`, this file, `docs/HANDOFF.md` |

Before commit, grep for stale versions and counts:
`grep -rn "1\.18\.4\|94 项\|68 项\|48 项\|58 items" --include="*.md" .`

## License

By contributing, you agree your changes are licensed under the repository's MIT
license. Third-party assets keep their own licenses; see
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
