# Open Page

A fast, private Chromium-based desktop browser for Mac, Windows and Linux, built with Electron.
**Latest version: 2.0.23** · Download at [openpagebrowser.com](https://openpagebrowser.com)

![Open Page](marketing/producthunt/Open%20Page%20PH%201-open-page.png)

## What's new in 2.0
- **Split view (2.0.23):** put two tabs side by side — right-click a tab → Open in Split View, or ☰ → Split view. Drag the divider to resize; click into either side to make it active.
- **Reader mode (2.0.23):** the book icon in the address bar (⌥⌘R / F9) shows just the article, in your theme or skin, with adjustable text size and serif or sans type.
- **Screenshots (2.0.23):** ⇧⌘S / Ctrl+Shift+S — capture the visible area, a selected area or the full page; it's copied to the clipboard and can be saved as PNG or JPG.
- **Security (2.0.22):** patched the extension-unpacking library, the Linux AppImage launcher (CVE-2026-54672) and the update checker's network library.
- **Skins:** 14 gradient looks for the whole browser — Aurora, Ocean, Midnight, Nebula, Grape, Sunset, Ember, Forest, Graphite, Peach, Sky, Mint, Lemonade and Lavender — in Settings → Appearance (2.0.21).
- **Blocks:** separate sets of tabs, pinned sites and folders (for example Work and Personal), each with its own name and color. Blocks can be turned off entirely in Settings (2.0.16).
- **Tabs on top or down the side**, tab folders, pinned tabs, and **Unpin All Tabs** in the tab right-click menu (2.0.20).
- **Search Tabs:** find any open tab across every Block and jump to it (2.0.19).
- **Import** bookmarks and history from Chrome, Edge, Brave and Firefox: Settings → Import (2.0.19).
- **10 languages** for the browser itself, with Language as its own Settings section (2.0.17, 2.0.18).
- **Translate pages** in one click, with an option to offer or translate automatically (2.0.17).

| | |
|---|---|
| ![Blocks](marketing/producthunt/Open%20Page%20PH%202-blocks.png) | ![Tab search](marketing/producthunt/Open%20Page%20PH%203-tab-search.png) |
| ![Translate](marketing/producthunt/Open%20Page%20PH%204-translate.png) | ![Themes](marketing/producthunt/Open%20Page%20PH%206-make-it-yours.png) |

## Build it yourself
```
npm install
npm start              # run from source
npm run dist:mac       # or dist:win / dist:linux
```
Signed Mac release builds use `npm run dist:mac:release` with `MAC_SIGN_IDENTITY` set.

## Features
- Tabs (middle-click to close, Ctrl+Tab to switch), back/forward/reload/stop, home
- Smart address bar: type a URL or search (DuckDuckGo)
- **Page Shield**: built-in ad and tracker blocking, with a live per-page count (click the shield to toggle)
- Bookmarks bar plus a Bookmarks manager (Ctrl+D to bookmark)
- History with search, grouped by day
- Downloads with progress, and Open / Show in folder
- Private windows (Ctrl+Shift+N): in-memory session, nothing saved, purple theme
- Find in page (Ctrl+F), zoom (Ctrl +/−/0), DevTools (F12)
- Custom new-tab page and error page

## Settings (Ctrl/Cmd + ,)
- **Appearance:** Dark, Light, **Liquid Glass** (Clear / Frosted / Tinted) or Match System, plus 5 accent colors and a bookmarks-bar toggle.
  Liquid Glass uses native window blur on macOS (vibrancy) and Windows 11 (Acrylic); Linux gets a painted glass backdrop.
- **Search & start:** search engine (DuckDuckGo, Google, Bing, Brave, Startpage, Ecosia), custom home page, restore last session on startup.
- **Privacy:** Page Shield, block third-party cookies, send Do Not Track / Global Privacy Control, clear browsing data.
- **Downloads & pages:** download folder, ask where to save, default page zoom.
- **About:** version, Chromium version, Widevine DRM status.

## Browser features (1.3)
- Right-click menus on pages (open link in new/private tab or window, save/copy images, spelling suggestions, search selection, print, view source, inspect) and on tabs (pin, mute, duplicate, move to new window, close others/right, reopen closed).
- Drag tabs to reorder · pinned tabs · audio indicator + mute · Cmd/Ctrl+1–9 · Cmd/Ctrl+Shift+T reopens closed tabs.
- Address bar suggestions from your history and bookmarks.
- Site permission prompts (camera, microphone, location, notifications, screen sharing, opening other apps), remembered per site and manageable in Settings. USB/serial/HID/Bluetooth are blocked.
- HTTPS-Only mode with automatic fallback, crash recovery page, fullscreen video, spell check, print, save page.
- Can be set as the default browser (Mac, Windows, Linux) and opens links/HTML files from other apps.

## Chrome extensions & Chrome Web Store (1.4)
- Menu → **Chrome Web Store** (or Extensions → Open Web Store), then click **Add to Open Page** on any extension. Open Page shows the extension's permissions and asks before installing.
- Extension buttons appear in the toolbar next to Page Shield; click for the popup. Extension right-click items appear in page menus.
- Manage, open options for, or remove extensions in Menu → **Extensions**. Extensions update automatically every 5 hours.
- Private windows run without extensions. Extensions can't see or modify Open Page's own pages (they're served from `openpage://` in a separate session).
- Powered by the MIT-licensed `electron-chrome-extensions` and `electron-chrome-web-store`. Most Manifest V3 extensions work; some that depend on Chrome-only APIs may not.

## Speed, caching & security (1.5)
**Speed**
- Page Shield now uses the full EasyList, EasyPrivacy, Peter Lowe and uBlock Origin lists (Ghostery filter engine, MPL-2.0, unmodified). A prebuilt copy ships in `assets/filters/` (refresh with `npm run build:filters` before a release) and the app updates it daily. Fewer ads = faster pages.
- Memory Saver puts unused background tabs to sleep (default 30 min) and reloads them on click.
- Preload: while you type, Open Page opens a connection to the likely destination (and your search engine) so pages start faster.
- 512 MB page cache and parallel downloading.

**Security**
- Safe Browsing: blocks known phishing and malware pages (malware-filter phishing + URLhaus lists, updated daily) with a warning page; you can still continue for that one site.
- Download protection: asks before keeping files that can run programs (.exe, .dmg, .pkg, scripts…).
- Secure DNS (DNS-over-HTTPS): Automatic, Cloudflare, Google or Quad9.
- Hardened app binary (Electron fuses): no Node.js mode, no debugger flags, cookies encrypted at rest, runs only its own packaged code. Applied to Windows/Linux builds here; Mac builds get them when built on a Mac.

## Automatic updates
Installed copies check on launch and every 6 hours. When a new version is found it downloads in the background,
a green **Update** button appears in the toolbar (and "Restart to Update" in the menu), and restarting installs it
and reopens your tabs. Settings → About shows the status and has "Check now".

Which downloads can self-update:
- **Windows:** the `OpenPage-x.y.z-Setup.exe` installer (not the zip).
- **Linux:** the `.AppImage` (not the .deb).
- **Mac:** signed builds only. Unsigned Macs see a "Download" button that opens your download page.

### Publishing a release
1. Bump `"version"` in package.json.
2. Easiest: push this folder to a GitHub repo, add the `UPDATE_FEED` secret (e.g. `https://openpage.app/updates/`)
   and optionally the `SFTP_*` secrets, then run **Actions → release**. GitHub builds Windows, Mac and Linux
   and uploads them to your server (`.github/workflows/release.yml`).
3. By hand: build with `-c.publish.provider=generic -c.publish.url=<feed URL>` and upload everything in `dist/`
   to the feed folder. Upload the `latest*.yml` files last.

## Release signing (switches on automatically once you have accounts)
| What | You need | Then build with |
|---|---|---|
| Mac code signing | Apple Developer Program ($99/yr) → "Developer ID Application" certificate in Keychain | `MAC_SIGN_IDENTITY="Developer ID Application: Your Name (TEAMID)" npm run dist:mac:release` |
| Mac notarization | Same account + an app-specific password | set `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` before building |
| Netflix-grade DRM (VMP) | Free castLabs EVS account (`pip install castlabs-evs`, `python3 -m castlabs_evs.account signup`) | set `CASTLABS_VMP=1` before building (Mac: before signing, Windows: after) |
| Windows signing | Azure Artifact Signing (~$10/mo, US/Canada individuals) or an OV certificate | see electron-builder docs: `win.azureSignOptions` or `CSC_LINK` |
Hardened runtime and entitlements (camera, microphone, location, Widevine) are already configured.

## Microsoft Store package
The Store version is an `.appx` built by **Actions → windows-store** (`.github/workflows/windows-store.yml`). The workflow
builds, installs and starts it on a Windows machine, then saves it as a download on the run page. It never submits anything.

1. In Partner Center, reserve the name "Open Page", then open **Product identity**.
2. In GitHub → Settings → Secrets and variables → Actions → **Variables**, add these, copied exactly:
   `MS_STORE_IDENTITY_NAME`, `MS_STORE_PUBLISHER` (starts with `CN=`) and `MS_STORE_PUBLISHER_NAME`.
   Without them you get a test package the Store won't accept.
3. Run **windows-store**, download the package and upload it to the submission in Partner Center.

The package needs no certificate: Microsoft signs it. Store copies are updated by the Store, so each release needs a new
submission. Store policy 10.2.1 requires browsers to stay within 2 major versions of the latest Chromium.
Icons: `python3 scripts/build-store-icons.py` rebuilds `build/appx` from `assets/icon-full.png`.

## Run it in development
```
npm install
npm start
```

## Download & install
| Platform | File | How to install |
|---|---|---|
| Windows | `OpenPage-1.0.0-win-x64.zip` | Unzip, then run `Open Page.exe`. If SmartScreen appears, click More info → Run anyway. |
| Mac (Apple Silicon M1–M4) | `OpenPage-1.0.0-mac-arm64.zip` | Unzip, drag `Open Page.app` to Applications, then run the Terminal command below once. |
| Mac (Intel) | `OpenPage-1.0.0-mac-x64.zip` | Same as above. |
| Linux | `OpenPage-1.0.0-linux-x86_64.AppImage` | `chmod +x OpenPage-*.AppImage` then run it |
| Linux (Ubuntu/Debian) | `OpenPage-1.0.0-linux-amd64.deb` | `sudo apt install ./OpenPage-1.0.0-linux-amd64.deb` |

**Mac one-time unlock** (only needed for zips built on Linux; a `.dmg` built on a Mac doesn't need it):
```
xattr -cr "/Applications/Open Page.app" && codesign --force --deep -s - "/Applications/Open Page.app"
```

## Build installers yourself
| Platform | Run on | Command | Output (in `dist/`) |
|---|---|---|---|
| Windows | a Windows PC | double-click `build-windows.bat` | `OpenPage-1.0.0-Setup.exe` installer |
| macOS | a Mac | double-click `build-mac.command` | `.dmg` + `.zip` for Intel and Apple Silicon, ad-hoc signed |
| Linux | Linux | `./build-linux.sh` | `.AppImage` + `.deb` |

You need Node.js 18 or newer (https://nodejs.org).

## Customize
- **Name**: `productName` and `appId` in `package.json`, plus the text in `src/pages/newtab.html`
- **Icon**: replace `assets/icon.png` (512×512) and `build/icon.ico`
- **Colors**: the CSS variables at the top of `src/ui/style.css`
- **Blocked domains**: `src/blocklist.js`
- **Search engine**: `toUrl()` in `src/main.js` and the form in `newtab.html`

## Before publishing to download sites
- Windows: code-sign with a certificate, or SmartScreen will show "Windows protected your PC".
- Mac: get an Apple Developer ID ($99/yr), then set `mac.identity` in package.json and notarize. Otherwise Gatekeeper blocks the first launch.
- Update Electron regularly (`npm i -D electron@latest`) to get Chromium security fixes.

## DRM video (Netflix, CNN, Spotify, Disney+…)
Open Page uses **castLabs Electron** (`electron` in package.json points to `castlabs/electron-releases`), which adds the Widevine DRM module. The module downloads automatically in the background the first time the app runs.

For **Windows and Mac release builds**, many streaming services also require a free **VMP signature** from castLabs. Without it, some services (Netflix especially) will refuse to play or will only play in low quality.
1. Create a free account: `pip install castlabs-evs` then `python3 -m castlabs_evs.account signup`
2. After packaging and **before** code signing, run: `python3 -m castlabs_evs.vmp sign-pkg dist/mac` (or `dist/win-unpacked`)
