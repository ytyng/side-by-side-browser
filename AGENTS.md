# Repository Instructions

This is a small Electron desktop app for comparing migration pages in two side-by-side native webviews.

## Package Manager

Use `pnpm`.

- Install: `pnpm install`
- Run: `pnpm start -- [leftUrl] [rightUrl]`
- Check: `pnpm check`
- Audit: `pnpm audit`
- Build unpacked local app: `pnpm app:dir`
- Build distributable artifacts: `pnpm app:dist`
- Cut a release: `pnpm release [patch|minor|major]`

Do not add `package-lock.json` or use npm for dependency changes.

## Styling (Tailwind)

The app chrome is styled with Tailwind CSS v4.

- Source (edit this): `src/styles/tailwind.css` (theme tokens + component classes).
- Generated (do not edit, do not commit): `src/styles/app.css`, produced by `pnpm run tw:build`.
- `start`, `dev`, and the `app:*`/`pack`/`dist` scripts run `tw:build` first, so `src/styles/app.css` is regenerated before the app loads or is packaged. Use `pnpm run tw:watch` while iterating on styles.
- Icons use the vendored Bootstrap Icons font in `src/vendor/bootstrap-icons/` (`<i class="bi bi-*">`), loaded locally to satisfy the `default-src 'self'` CSP; do not switch to a CDN.

## App Icon (`resources/`)

`resources/` is the electron-builder **buildResources** directory. It is renamed from
electron-builder's default `build/` via `directories.buildResources` in `package.json`, so that
setting must stay in sync with the directory name — dropping it silently sends electron-builder
looking in `build/` again.

- `resources/icon.png` (1024×1024) is the only source of truth for the app icon. electron-builder
  converts it to `Contents/Resources/icon.icns` at package time (`mac.icon` points at it); there is
  no committed `.icns`.
- The icon is a two-pane split (Bootstrap Icons `layout-split`, white on `#9a4a0f`) with a 10%
  transparent margin around the rounded square, per the macOS app-icon convention.
- `src/main.js` also feeds the same PNG to `app.dock.setIcon()` **in dev only** (`!app.isPackaged`);
  a packaged build takes its icon from the bundle's `.icns`, so the dev path is what keeps
  `pnpm start` from showing the generic Electron icon. If the PNG moves, update both the
  `mac.icon` path and that `path.join` call.

### Packaging under the Claude Code Bash sandbox

`pnpm app:dir` fails in the agent sandbox for reasons unrelated to the build config. Both are
environmental; do not "fix" them by changing `package.json`:

- electron-builder downloads a PNG→ICNS toolset and caches it in
  `~/Library/Caches/electron-builder`, which the sandbox rejects with `EPERM: mkdir`. Pre-extract
  the bundle and point `ELECTRON_BUILDER_ICONS_TOOLSET_DIR` at it instead.
- Do **not** work around that by redirecting `ELECTRON_BUILDER_CACHE`: it relocates the *electron*
  cache too, forcing a fresh ~100MB electron download that the sandbox aborts mid-stream
  (`ReadError: The server aborted pending request`). Leave the electron cache warm and override
  only the icons toolset.

```bash
curl -sSL -o "$TMPDIR/icons-bundle.tar.gz" \
  'https://github.com/electron-userland/electron-builder-binaries/releases/download/icons@1.1.0/icons-bundle.tar.gz'
mkdir -p "$TMPDIR/icons-toolset" && tar -xzf "$TMPDIR/icons-bundle.tar.gz" -C "$TMPDIR/icons-toolset"
ELECTRON_BUILDER_ICONS_TOOLSET_DIR="$TMPDIR/icons-toolset/icons-bundle" pnpm app:dir
```

## Build Outputs

Generated output lives in `dist/` and must not be committed.

`build.mac.target` is `dmg` + `zip`, both `universal` (Intel and Apple Silicon in one
binary), and `build.win.target` is `nsis` on `x64`. `app:dir`/`pack` add `--arm64` so the
unpacked local build stays a single-arch build; a universal `--dir` build downloads and
merges two Electron distributions for no local benefit.

Expected outputs:

- `dist/mac-arm64/Side by Side Browser.app` (from `pnpm app:dir`)
- `dist/Side by Side Browser-*-universal.dmg`
- `dist/Side by Side Browser-*-universal-mac.zip`
- `dist/Side by Side Browser Setup *.exe` (Windows, CI only)

`node_modules/` and `dist/` are intentionally ignored.

## Release (`.github/workflows/release.yml` + `scripts/release.sh`)

`pnpm release [patch|minor|major]` bumps `package.json`, pushes to `main`, then finds the
`Release` run started by that push (by head SHA) and watches it. The workflow runs on every
push to `main`: a `plan` job asks the GitHub API whether `v<version>` is already a published
Release (404 → release, 200 → nothing to do, anything else → fail rather than guess); only
then do `test`, `build` (macOS and Windows in parallel) and `publish` run. Pushing is what
releases; editing `package.json` by hand and pushing does the same thing.

Design decisions that are easy to undo by accident:

- **"Is this version released", not "did the diff touch the version".** Squash, rebase and
  direct push all leave a different diff but the same answer, so the workflow is idempotent:
  a failed release is retried by pushing the fix, and no version is ever re-bumped past. No
  `paths:` filter for the same reason (the fix does not touch `package.json`).
- **Only 404 means "not released".** Reading a rate limit or an outage as "not released"
  would build and publish a version that is already out.
- **Leftover drafts are deleted by id before `gh release create`.** A draft has no tag, so
  `releases/tags/<tag>` cannot see it; looking it up that way and creating anyway would leave
  two drafts under one name. The publish step lists releases, refuses if a published one
  exists, deletes every same-named draft, creates a fresh draft, counts the assets (3: dmg,
  zip, exe) and only then publishes.
- **`plan` is skipped on pull requests**, which skips `build` / `publish` with it; `test`
  uses `!cancelled()` so it still runs on PRs, and on pushes only when there is a version to
  release (a push to `main` that does not change the version costs nothing beyond `plan`).
- **PR runs are keyed per commit in `concurrency`**, so they never queue behind a release
  and never make one wait; releases serialise in one group with `queue: max`.
- **Every `uses:` is pinned to a commit SHA**, not only `pnpm/action-setup`: the build job
  decrypts the `.p12`, and a moved tag on `checkout` or `setup-node` would reach it just the
  same. Update by looking up the SHA of the tag named in the trailing comment.
- **The Homebrew cask is not updated from here.** `ytyng/homebrew-tap` polls the latest
  published release every hour and rewrites the cask itself, so this repository needs no
  tap token.

- **Artifacts, not per-leg publishing.** Each matrix leg uploads to `actions/upload-artifact`
  and only the `publish` job touches GitHub Releases. Letting both legs publish to the same
  tag races, and a release containing only the faster platform is worse than no release.
  This also keeps Apple credentials away from any third-party action.
- **`mac.identity: null` stays in `package.json`.** That is what keeps local builds unsigned
  (no keychain stalls). CI overrides it per-run with `-c.mac.identity="$IDENTITY"`, which
  electron-builder deep-merges over the file config — `mac.icon` and `mac.category` survive.
  Setting the identity to `"-"` (the Tauri ad-hoc trick) would **not** work here: a `"-"`
  qualifier always resolves to ad-hoc signing, even when a real certificate is present.
- **The identity prefix is stripped in the workflow.** electron-builder picks the certificate
  *type* itself and throws if the name still starts with `Developer ID Application: `. The
  qualifier is matched as a substring of `security find-identity` output, so the remaining
  `Cyberneura K.K. (TEAMID)` selects the right certificate.
- **Notarization is not a config flag.** electron-builder notarizes whenever `APPLE_ID`,
  `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID` are set *and* signing succeeded; a
  `mac.notarize: true` entry would be redundant, and only `false` disables it. Without those
  env vars it logs `skipped macOS notarization` and continues, which is why local builds do
  not need any guard. **The repository secret is `APPLE_PASSWORD` but the env var must be
  `APPLE_APP_SPECIFIC_PASSWORD`** — they are deliberately named differently.
- **The dmg is notarized by the workflow, not by electron-builder.** electron-builder
  notarizes and staples the `.app` only. `dmg.sign: true` in `package.json` makes it sign
  the dmg as well (locally `mac.identity: null` makes that a no-op), and the
  `Notarize and staple the dmg` step submits it with `notarytool --wait`, failing on a
  non-zero exit or a status other than `Accepted` (printing `notarytool log`), then staples
  it and checks it with `stapler validate` and `spctl --type open`. A signed but
  unnotarized dmg is rejected by Gatekeeper when downloaded; an unsigned one is rejected as
  `no usable signature` even though the `.app` inside is notarized. Stapling rewrites the
  dmg, so it happens before the upload and the checksums.
- **`forceCodeSigning=true` on the CI macOS build.** Without it a missing or wrong
  certificate produces a silently unsigned dmg instead of a failed run.
- **`CSC_LINK`/`CSC_KEY_PASSWORD` only on the macOS step.** electron-builder imports the
  `.p12` into a throwaway keychain itself, so there is no hand-written `security import`
  step, and the Windows leg never sees Apple credentials.
- **`permissions: {}` at the workflow level; `contents: read` on `plan` / `test`,
  `contents: write` only on `publish`.** The build job decrypts the certificate and runs
  a third-party action; it has no reason to hold a writable token. `test` runs code a PR
  brought in, so it gets read and nothing more.
- **`pnpm/action-setup` is pinned to a commit SHA**, since it runs in the same job that
  decrypts the `.p12`. Do not pass `version:` to it — the pnpm version comes from
  `packageManager` in `package.json`, and specifying both makes the action throw.
- **The Windows build step sets `shell: bash`.** The default `pwsh` does not stop on a
  failing native command mid-step, so a broken `tw:build` could ship an installer without
  the generated `app.css`. bash on windows-latest runs with `-eo pipefail`.
- **`concurrency.cancel-in-progress: false` + `queue: max`.** Releases serialize (a second
  run queues) rather than cancel. The default `queue: single` keeps one pending run and
  cancels the rest, so a burst of pushes could drop a version; `queue: max` keeps up to 100.
  It cannot be combined with `cancel-in-progress: true`.
- **The script is `release`, not `publish`.** `pnpm publish` is a built-in pnpm command and
  cannot be overridden by a `scripts` entry.

Required repository secrets (registered 2026-07-24): `APPLE_CERTIFICATE`,
`APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`,
`APPLE_TEAM_ID`.

Known limits:

- `pnpm release` pushes straight to `main`. Enabling branch protection that requires PRs
  breaks the script, not the workflow: bump the version in a PR instead and the merge
  releases it.
- A PR that happens to carry a version change releases the moment it is merged. Keep
  version bumps in their own commit (`pnpm release`), never inside a feature PR.
- Windows builds are produced but have never been run or tested. The installer is unsigned,
  so SmartScreen warns on first launch.

## Third-Party Notices

`THIRD-PARTY-NOTICES.txt` lists everything the packaged app ships: Electron, production npm
dependencies (transitively; none today), the vendored Bootstrap Icons and Tailwind CSS (whose
output ships as `src/styles/app.css`). It is generated by
`scripts/generate-third-party-notices.sh` (`pnpm notices`) and must not be edited by hand.

- **When you add or upgrade a dependency, run `pnpm notices` and commit the result.**
  `test/third-party-notices.test.js` fails when a listed version no longer matches
  `pnpm-lock.yaml`, and the CI `test` job runs `pnpm notices --check`. Dependabot PRs do not
  regenerate it, so they fail until the file is regenerated on the same branch.
- If a devDependency starts shipping code into the app (vendored or copied into `src/`), add it
  to `EXTRA_PACKAGES` in the script. If a new license is not MIT / Apache-2.0 / BSD / ISC
  style (for example anything GPL-family), stop and ask before shipping it.
- The file is packaged via `build.files` and shown by `showThirdPartyLicenses()` in
  `src/main.js` (app menu on macOS, Help menu elsewhere) and by `--license`. The licenses
  window loads the local text file with no preload, `contextIsolation: true`,
  `nodeIntegration: false`, `sandbox: true`, and blocks navigation and new windows; keep it
  that way.
- The notices point at Electron's `LICENSES.chromium.html` for Chromium's notices.
  electron-builder deletes that file from the macOS `.app`, so `build.mac.extraResources`
  copies it back into `Contents/Resources` from `node_modules/electron/dist/`, and the release
  workflow fails the macOS build if it is missing. Do not drop either. Electron 42 has no
  postinstall, so `node_modules/electron/dist/` only exists after Electron was run once or
  `node node_modules/electron/install.js` was run; the macOS build step runs the latter first.
  A local `pnpm app:dist` without it builds fine but leaves the file out (electron-builder only
  logs `file source doesn't exist`).

## About Window

About is an app-owned window (`showAbout()` in `src/main.js`, page `src/about.html` +
`about.js` + `about.css`), not Electron's `role: 'about'`: the standard macOS panel only has
room for one `Version X (Y)` line. It shows two lines:

```
Version 0.3.0
(2026-12-03 10:20 JST)
```

- The second line is the **build time in the viewer's local time zone**, with that zone's
  abbreviation at that instant. Releases are built on UTC runners, so the build machine's
  wall clock must not be embedded.
- `scripts/write-build-info.js` (`pnpm run build-info`) writes `src/build-info.json` =
  `{ "builtAt": <Unix seconds> }` (`SOURCE_DATE_EPOCH` wins over the clock). It is
  gitignored and packed with `src/`. Every `electron .` / electron-builder script runs it,
  and so do **both build steps of `release.yml`**, which call electron-builder directly;
  `test/build-info.test.js` fails if a workflow electron-builder run is not preceded by it.
  A missing file shows `(build time unknown)`.
- The local time and the abbreviation come from tzdata via **one** `date` call in the main
  process (`/bin/date -r <s> '+%Y-%m-%d %H:%M %Z'` on macOS, `date -d @<s> ...` on Linux;
  `src/about-info.js`), because `Intl`'s short names follow the display language (an
  English-language Mac in Asia/Tokyo gets `GMT+9`). One call keeps the time and the zone
  consistent even where Node and the C library read `TZ` differently. Windows has no tzdata
  abbreviation, so it uses Date's local time + the `Intl` name (also the fallback if `date`
  fails).
- The text is computed in the main process and passed in the query string; the window has
  no preload and the same locked-down `webPreferences` / navigation blocking as the licenses
  window. Keep it that way.
- Menu placement: app menu on macOS, Help menu elsewhere, with **Third-Party Licenses
  directly below About** in both.

## Electron Security Rules

This app loads arbitrary external websites, so keep the remote page webviews isolated.

- Keep `contextIsolation: true`.
- Keep `nodeIntegration: false`.
- Keep `sandbox: true`.
- Do not expose broad IPC APIs to remote pages.
- Keep permission requests denied by default unless a specific workflow requires one.
- Keep external-domain navigation blocking applied to both direct navigation and redirects.

Weakening these settings is not a harmless refactor. A migration comparison browser loads untrusted production/staging pages, so the browser renderer is the main attack surface.

## App Behavior

The app has one native webview pair per tab.

- URL path sync copies pathname, search, and hash from one pane to the other while preserving the other pane's origin.
- Address-bar input is normalized by `normalizeInputUrl` before loading: a real scheme (`http://`, `about:blank`, `file://`) is kept as-is; a `host:port` shape (`localhost:3000`, `app:3000` — matched *before* the scheme check because it would otherwise be misread as a scheme) and any bare host with a dot or `localhost` get `https://` prepended; everything else becomes a Google search. When editing the scheme/host-port predicates, keep `looksLikeHostPort` in **both** the scheme guard and the prepend condition, or single-label `host:port` inputs silently fall through to a search.
- Scroll sync uses injected JavaScript and delta scrolling. A `scrollSyncMode` dropdown next to the Scroll sync checkbox picks the unit: `px` (default, applies the peer's absolute pixel offset 1:1 — exact when both pages share a layout) or `percent` (maps the 0..1 scroll ratio onto the other pane's own scrollable range). The remote preload (`remote-preload.js`) always sends both pixel and percent positions; the main process forwards both plus the active `mode`, and the receiver picks one — so the preload stays stateless about the selected unit.
- The copy button at the right end of the header (`copyComparison`) copies the active tab's comparison to the clipboard as four lines — left title, left URL, right title, right URL — via the main `copy-comparison` IPC (`clipboard.writeText`, so no renderer clipboard permission is needed). The button icon flips to a checkmark for 3s; this is renderer-only state and safe because the button lives in static header markup that `render()` never rebuilds. Per-pane titles are tracked in `tab.titles` (`page-title-updated` for both panes); `tab.title` stays the left title for the tab label.
- External navigation blocking uses exact hostname matching.
- The `openLinksNewTab` toggle (and Shift+click, always, regardless of the toggle) opens a clicked link in a fresh **path-synced** tab: the clicked pane loads the target, the other pane loads the same path/search/hash on its own origin (a one-shot sync, independent of the `pathSync` toggle). Interception happens in `remote-preload.js` on the capture-phase `click` (only trusted, plain-left, no-modifier-except-Shift clicks on http(s) anchors), which `preventDefault`s and sends `open-link` to the main `handleOpenLink`. The preload caches the toggle (fetched via `get-open-links-new-tab` on load, pushed via `set-open-links-new-tab` on change by `broadcastOpenLinksNewTab`) so it can decide synchronously at click time. `isTrusted` keeps a page from synthesizing clicks to spawn tabs. `handleOpenLink` also re-applies the external-navigation lock (the new tab loads via `loadURL`, which never fires `will-navigate`, so `shouldAllowNavigation` would otherwise be skipped and an external link would bypass `lockExternal` through this path). A link-opened tab records its `openerTabId`; closing it (e.g. `Cmd+W`) returns focus to that opener if it is still open, instead of falling back to the leftmost tab.
- The four boolean sync toggles (`scrollSync`, `pathSync`, `lockExternal`, `openLinksNewTab`) plus the string `scrollSyncMode` (`px`/`percent`, default `px`) are persisted to `userData/settings.json` via `src/settings.js` and restored on the next launch. Persisted values are the base at startup; CLI flags (`--scroll-sync` etc.) only force an option on for that session, and a UI toggle persists just the changed key. `settings.js` reads with a key allowlist + per-type validation (booleans for the toggles, an enum allowlist for `scrollSyncMode`) and writes atomically (temp file + rename). The `set-option` IPC handler validates `scrollSyncMode` as a string enum *before* the boolean branch, which would otherwise coerce it with `Boolean()`.
- Tab keyboard shortcuts: `Cmd+T` new tab (both panes open `about:blank`), `Cmd+Shift+T` reopen the most recently closed tab, `Ctrl+Tab` / `Ctrl+Shift+Tab` cycle next / previous, `Cmd+W` close the active tab (never the window/app — it is a no-op on a single tab; Close Window is `Cmd+Shift+W`). They are wired **twice on purpose**: an application menu (accelerators, in `buildAppMenu()`) plus a `before-input-event` handler (`handleShortcutInput`) attached to every `webContents` (chrome + each pane). On macOS a menu accelerator can fail to fire while focus is inside a page `WebContentsView`, so the `before-input-event` fallback is required. `before-input-event` fires *before* the menu accelerator, so its `preventDefault()` also suppresses the menu shortcut — do not "simplify" by dropping one path, and keep both in sync when adding shortcuts.
- The closed-tab stack (`closedTabs`, bounded by `MAX_CLOSED_TABS`) stores each closed tab's left/right URLs for `Cmd+Shift+T`.
- The tab bar is **multi-row**: `#tabs` uses `flex-wrap`, so tabs spill onto additional rows instead of being clipped when they overflow one row. Because the native page webviews are positioned *below* the chrome band by the main process, the chrome height must be dynamic. `#app` is content-driven (base CSS gives it no fixed height — do not re-add `height: 100%`/`overflow` to `#app`, or `offsetHeight` would clamp to the band and the wrapped rows would be hidden), and `chrome.js` observes it with a `ResizeObserver`, reporting `#app.offsetHeight` via the `set-chrome-height` IPC only when it changes (deduped against `lastReportedChromeHeight`). The main process runs `normalizeChromeHeight` (Number + finite check + clamp to `[CONTROL_HEIGHT, MAX_CONTROL_HEIGHT]`) into `chromeHeight`, then `relayout()` sizes the chrome band and shifts the panes/divider. `relayout()` re-clamps: `control = min(chromeHeight, max(CONTROL_HEIGHT, windowHeight - MIN_PANE_HEIGHT))`, so the panes always keep `MIN_PANE_HEIGHT`. This does **not** loop: `relayout()` only changes the band's *height*, never `#app`'s width, so the wrapped row count (and thus `offsetHeight`) is unchanged and the dedup stops the resend. `chromeHeight` is reset to `CONTROL_HEIGHT` at the top of `createWindow()` so a stale value from a previous window (macOS keeps the app alive after all windows close) never mis-places the panes.

Known limits:

- `example.com` and `www.example.com` are treated as different hostnames.
- On a very short window with many tabs, the chrome band is clamped to keep `MIN_PANE_HEIGHT`, so `body { overflow: hidden }` can clip the last tab row or the toolbar. This is an intentional trade-off (panes are protected over showing every tab row); it needs a large tab count on a small window to trigger.
- Open-links-in-new-tab only catches real `<a href>`/`<area href>` navigations. SPA links that navigate via a JS click handler (`history.pushState`, `location =`) are not intercepted — `preventDefault` stops the anchor's default but not the page's own script.
- Scroll sync can fail on browser-internal pages, crashed pages, or unusual document modes.
- Memory usage grows quickly because each tab owns two Chromium web contents.

## Git

Before committing:

```bash
pnpm check
pnpm audit
```

For build-related changes, also run:

```bash
pnpm app:dir
pnpm app:dist
```

Do not commit generated build artifacts.
