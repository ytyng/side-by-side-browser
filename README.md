# Side by Side Browser

https://github.com/user-attachments/assets/f495320d-163b-4c6a-8a0a-0d35a8bea555

A two-pane Electron browser for comparing pages before and after a migration.

Electron is used instead of Tauri because this app needs two independent native browser contents, reliable navigation events, and injected scroll synchronization for arbitrary remote pages. A normal web iframe-based UI fails on many sites because `X-Frame-Options` and CSP block embedding.

## Download

### Homebrew (macOS)

```bash
brew install --cask ytyng/tap/side-by-side-browser
```

### Manual download

Prebuilt binaries are on the [Releases page](https://github.com/ytyng/side-by-side-browser/releases).

- **macOS**: `Side by Side Browser-<version>-universal.dmg` (Intel and Apple Silicon in one
  binary). It is signed with a Developer ID certificate and notarized by Apple, so it opens
  without a Gatekeeper warning.
- **Windows**: `Side by Side Browser Setup <version>.exe`. This installer is **not** code
  signed, so SmartScreen shows "Windows protected your PC" on first run. Choose
  **More info → Run anyway**. Windows builds are produced by CI but are not regularly tested.

## Install

```bash
pnpm install
```

## Run

```bash
pnpm start -- https://old.example.com https://new.example.com
```

The first positional URL opens on the left. The second opens on the right.

## CLI

```text
Usage:
  pnpm start -- [options] [leftUrl] [rightUrl]

Options:
  --left <url>             Left pane URL. Overrides the first positional URL.
  --right <url>            Right pane URL. Overrides the second positional URL.
  --scroll-sync            Enable scroll synchronization on launch (unit set in the UI: px or %).
  --path-sync              Enable URL path/search/hash synchronization on launch.
  --lock-external          Block navigations that change hostname.
  --width <px>             Initial window width. Default: 1440.
  --height <px>            Initial window height. Default: 950.
  --start-maximized        Start maximized.
  --user-agent <ua>        Override page webview user agent.
  --partition <name>       Electron session partition. Default: side-by-side-browser.
  --no-persist-session     Use an in-memory session.
  --allow-popups           Allow popup windows. Default: blocked.
  --open-devtools          Open devtools for the app chrome and page views.
  --help                   Show help.
  --version                Show version.
  --license                Show the licenses of bundled third-party software.
```

## Toolbar controls

The header has three toggles plus a copy button:

- **Scroll sync** — keep both panes scrolled together. The dropdown next to it
  picks the unit: **px** (default) applies the other pane's absolute pixel offset,
  which is exact when both pages share a layout; **%** maps the scroll ratio onto
  each pane's own height, which is better when the two pages differ in height.
- **URL path sync** — copy the pathname, search, and hash from one pane to the
  other while keeping each pane's own origin.
- **Block external navigation** — block any navigation (or opened link) that
  changes hostname.
- **Copy button** (right end) — copy the active tab's left title, left URL,
  right title, and right URL to the clipboard (four lines). The icon shows a
  checkmark for a few seconds.

With **Open links in new tab** on, clicking a link opens it in a new,
path-synced tab instead of navigating in place. **Shift+click** always does this
regardless of the toggle.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Cmd+T` | New tab (both panes open blank) |
| `Cmd+Shift+T` | Reopen the most recently closed tab |
| `Cmd+W` | Close the active tab (returns to the tab that opened it; no-op on the last tab) |
| `Ctrl+Tab` | Next tab |
| `Ctrl+Shift+Tab` | Previous tab |

The same actions are available from the application menu (File / Tab).

## Build

```bash
# Unpacked app directory for local testing:
pnpm app:dir

# Distributable binaries such as .dmg and .zip:
pnpm app:dist
```

The output is written under `dist/`.

`pnpm app:dir` creates `dist/mac-arm64/Side by Side Browser.app` (arm64 only, for speed).
`pnpm app:dist` creates the universal `.dmg` and `.zip` in `dist/`.
`pnpm run pack` and `pnpm run dist` are aliases for those two commands.

macOS code signing is disabled for local builds. That avoids keychain/signing stalls. Signed and notarized binaries come from CI only.

## Release

```bash
pnpm release          # 0.1.0 -> 0.1.1 (patch)
pnpm release minor    # 0.1.0 -> 0.2.0
pnpm release major    # 0.1.0 -> 1.0.0
```

`main` has to be clean and in sync with `origin/main`. The script bumps the version in
`package.json`, pushes the bump commit, and watches the `Release` workflow that push
starts. The workflow runs on every push to `main`: it checks whether `v<version>` is
already a published GitHub Release and, if not, builds macOS and Windows in parallel and
publishes the Release once both succeed. A push whose version is already released does
nothing. If a run fails, fix the cause and push; the version is still unreleased, so the
next push picks it up.

The Homebrew cask in [ytyng/homebrew-tap](https://github.com/ytyng/homebrew-tap) follows
the latest release on its own (an hourly workflow in the tap).

Signing and notarization need these repository secrets (already registered):
`APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`,
`APPLE_PASSWORD`, `APPLE_TEAM_ID`.

## Agent skill

`skills/side-by-side-browser/SKILL.md` teaches an AI agent (Claude Code, Codex,
Cursor and others) to open two pages side by side for you. Install it with
[skills](https://github.com/vercel-labs/skills):

```bash
npx skills add ytyng/side-by-side-browser        # this project
npx skills add ytyng/side-by-side-browser -g     # every project
```

## Limits

- Domain locking uses exact hostname matching. `www.example.com` to `example.com` is blocked.
- Scroll sync works by injected JavaScript. It can fail on browser-internal pages, crashed pages, and some unusual document modes.
- Each tab owns two web contents. Many tabs will use a lot of memory.

## License

MIT. See [LICENSE](LICENSE).

## Third-party licenses

The app ships Electron (with Chromium) and a few open source assets. Their licenses are
collected in [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt), which is packaged into
the app. To read it from the app:

- macOS: **Side by Side Browser > Third-Party Licenses** (right below About)
- Windows / Linux: **Help > Third-Party Licenses** (right below **Help > About Side by Side Browser**)
- Command line: `--license` prints it and exits. On macOS run the binary directly
  (`open --args` does not show the output):
  `"/Applications/Side by Side Browser.app/Contents/MacOS/Side by Side Browser" --license`

Chromium's own notices are in `LICENSES.chromium.html`, shipped in the app's
`Contents/Resources` on macOS.

The file is generated; do not edit it by hand. After adding or upgrading a dependency,
regenerate it and commit the result:

```bash
pnpm notices            # rewrite THIRD-PARTY-NOTICES.txt
pnpm notices --check    # exit 1 if it is out of date (runs in CI)
```
