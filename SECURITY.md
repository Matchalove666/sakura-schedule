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
- On Android, `AndroidSakura.aiRequest` performs the HTTP request from the Java side;
  on Electron, `window.electronAi.request` forwards it through the main process
  (`ai-request` IPC). On the web, requests use `fetch`; many providers will reject
  them because of CORS.
- Use a dedicated, limited key. Do not use a long-lived key with broad account
  access.

## Account sync (v1.22.0)

Optional cloud backup is end-to-end encrypted by design:

- Derivation happens on the device: `PBKDF2-SHA256(password, salt, 100k)` → 64 bytes;
  the first 32 are `authKey`, the last 32 are `encKey`.
- Only `SHA-256(authKey)` (the verifier) is sent to the server. The password never leaves
  the device, and the server never sees `encKey`.
- Backups are `AES-GCM(encKey, exportJSON)` with the account name as AAD, so a blob
  cannot be swapped between accounts.
- The recovery code is a 20-character Crockford code; `SHA-256` of it becomes
  `recoveryKey`, which encrypts (wraps) `encKey` into `keyWrap`. The server stores the
  wrapped key, not the code and not the key.
- Stored server-side: username, verifier, salt, recovery hash, keyWrap, ciphertext,
  session hashes, and rate-limit counters. No email, phone, device id or IP is persisted.
- `encKey` is cached in `localStorage` after sign-in. This matches the existing threat
  model: the plaintext timetable already lives there, so a local attacker gains nothing new.
  Signing out removes the cached key (the timetable itself stays).
- Deleting the account removes the backup, sessions and credentials in one batch.
- Residual risks: a lost password plus a lost recovery code means unrecoverable data;
  the Worker operator can see usernames and ciphertext sizes (not contents); there is no
  per-device revocation list beyond expiring tokens.

## APK signing

The APK is debug-signed for sideloading. It is not a Play Store or production
release. A fixed debug keystore (public password) is committed so CI builds are
reproducible and can be installed over previous builds; never use that debug
keystore for a production release. In-app updates download the debug APK from
GitHub Releases and require the "install unknown apps" permission.

## Electron shell

`main.js` uses `contextIsolation: true` and `nodeIntegration: false`, and the
preload exposes `saveFile`, `electronAi` (AI request proxy to the user-configured
endpoint) and a `sakuraKeychain` bridge (backed by `safeStorage`). It does not
restrict navigation schemes beyond
`setWindowOpenHandler`; treat the desktop shell as WIP and do not load untrusted
remote content in it.

## Data

- No analytics and no server component by default. An **optional** account can back up
  an end-to-end encrypted copy to the operator's Worker; without signing in the app is
  fully local.
- Calendar writes are one-way into a local “樱花课程表” calendar.
- Data lives in IndexedDB with a `localStorage` fallback; both are origin-scoped
  and removed on uninstall/clear. A revision key reconciles the two on startup.

## Supported versions

Only the current `main` branch / latest release snapshot is supported. Older
snapshots may contain known bugs and are not patched.
