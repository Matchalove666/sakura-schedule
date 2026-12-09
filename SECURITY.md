# Security

This is a WIP personal project, not a hardened product. Please treat it that way.

## Reporting

Open a private security advisory:

<https://github.com/Matchalove666/sakura-schedule/security/advisories/new>

Do not paste API keys, tokens, keystores or private timetable data in a public
issue. If a report involves an API key, revoke it first.

## AI assistant key handling

- The API key is never written to `localStorage` and never exported in JSON backups.
- Storage is platform-specific:
  - Android: encrypted with Android Keystore (AES/GCM); only ciphertext is kept in app prefs.
  - Electron desktop: encrypted with `safeStorage` (OS keychain / DPAPI).
  - Web: held in `sessionStorage` (per-session, cleared when the browser closes),
    because a web page has no OS keychain access.
- The key is sent as a Bearer token only to the user-configured endpoint.
- On Android, `AndroidSakura.aiRequest` performs the HTTP request from the Java
  side to avoid browser CORS.
- On the web and Electron shells, requests are made with `fetch`; many providers
  will reject them because of CORS. Electron has no AI request bridge yet.
- Use a dedicated, limited key. Do not use a long-lived key with broad account
  access.

## APK signing

The APK is debug-signed for sideloading. It is not a Play Store or production
release. A fixed debug keystore (public password) is committed so CI builds are
reproducible and can be installed over previous builds; never use that debug
keystore for a production release. In-app updates download the debug APK from
GitHub Releases and require the "install unknown apps" permission.

## Electron shell

`main.js` uses `contextIsolation: true` and `nodeIntegration: false`, and the
preload exposes only `saveFile` and a `sakuraKeychain` bridge (backed by
`safeStorage`). It does not restrict navigation schemes beyond
`setWindowOpenHandler`; treat the desktop shell as WIP and do not load untrusted
remote content in it.

## Data

- No account, no analytics, no cloud sync, no server component.
- Calendar writes are one-way into a local “樱花课程表” calendar.
- Data lives in IndexedDB with a `localStorage` fallback; both are origin-scoped
  and removed on uninstall/clear. A revision key reconciles the two on startup.

## Supported versions

Only the current `main` branch / latest release snapshot is supported. Older
snapshots may contain known bugs and are not patched.
