# Paper Plane Run — iOS

A native Swift/Xcode app shell that embeds the *exact* web build (same code,
same assets, same physics) in a `WKWebView`, bundled offline. The bundle is
served through the app-private `paper-plane://game/` origin so WebKit can load
Vite's ES modules without a network connection. This is
deliberate: it guarantees pixel- and feel-identical parity with
[paper-plane-run.vercel.app](https://paper-plane-run.vercel.app) instead of
re-deriving every formula in a separate native engine.

## What's native vs. web

- **Native (Swift)**: app shell, launch screen, icon, haptics bridge
  (WKWebView never implemented `navigator.vibrate`, so `Haptic.*` calls are
  forwarded to `UIImpactFeedbackGenerator`/`UINotificationFeedbackGenerator`
  via a `WKScriptMessageHandler`), lifecycle and performance signals, a
  progress-backup share sheet, native share/copy and photo-save sheets, and
  `alert`/`confirm`/`prompt` panels (WKWebView cancels JS dialogs when its
  `WKUIDelegate` methods are absent).
- **Web (unchanged game code)**: everything else — flight physics, all
  modes, upgrades, missions, achievements, the route editor, leaderboards.
  Because `paper-plane://` is not a secure context, `navigator.share` and
  `navigator.clipboard` cannot be relied on; `native-shell.js` routes those
  actions through the Swift handlers instead. Shared links always use the
  canonical HTTPS origin, never `paper-plane://`.

## One-time setup

```bash
brew install xcodegen   # generates PaperPlaneRun.xcodeproj from project.yml
```

## Build

From the **repo root**:

```bash
npm run ios:generate                    # builds, syncs the web bundle, generates Xcode project
open ios/PaperPlaneRun.xcodeproj        # or: xcodebuild -project ios/PaperPlaneRun.xcodeproj -scheme PaperPlaneRun ...
```

Re-run `npm run build:ios` after any change to `src/`, `index.html`, or
`public/`. It creates the iOS-specific Vite build and refreshes the app's
bundled `web/` copy. `npm run verify:ios-parity` provides a byte-for-byte drift
check, and `npm run ios:generate` now runs it before regenerating the Xcode
project. CI also compiles the Swift app on macOS so a broken `project.yml` or
Swift source cannot merge green.

## What the app does differently

- **Race links** open in the browser, so the menu has "Got a race link from a
  friend?", where a link can be pasted.
- **Heat, low power and memory** signals reach the renderer, which draws fewer
  pixels while the phone is hot or short of memory.
- **Sound** follows the silent switch, rests in the background and is woken
  after a call.
- **Memory freed in the background** reloads the game quietly on return. In the
  foreground it shows the retry card.

## Why this needed real fixes, not just "wrap it"

Three things in the web build need explicit handling outside a normal HTTP
deployment, so the iOS build and native shell establish equivalent contracts:

1. **Root-absolute asset paths** (`/assets/paper-world-backdrop.webp` etc.) — authored
   that way for the hosted site, where they're correct. Every runtime
   texture/image loader in `src/main.js` now resolves through
   `resolveAssetUrl()`, which is a no-op on the web build (`import.meta.env.BASE_URL === '/'`)
   and rewrites to `./assets/...` when `BASE_PATH=./` is set (`build:ios`).
   CSS asset references resolve relative to the stylesheet's own location,
   independent of the origin scheme.
2. **Online leaderboards** use the HTTPS host set by `build:ios`. Reading
   rankings is available from the online boards. Publishing starts disabled and
   is enabled in Settings for this installation. Public scores omit the
   player's callsign, and gameplay diagnostics stay on the device.
3. **Offline ES modules and `crossorigin` tags** — Vite adds
   this by default for real HTTPS deployments. Under `file://` origins,
   WKWebView fetches the resource fine at the network layer (confirmed via
   `log stream`: correct MIME type, correct byte count) and then silently
   refuses to apply/execute it as a CORS-mode load — no catchable JS error,
   the page just never renders styled or scripted. `scripts/postprocess-ios.mjs`
   strips `crossorigin` from those two local tags after each `build:ios` run.
   The native shell serves all bundled resources from
   one `paper-plane://game/` origin with `WKURLSchemeHandler`, allowing current
   WebKit to execute the ES module while the game remains fully offline.

## App Store build

On a Mac with Xcode, signed in to the Apple Developer team, from the repo root:

```bash
npm ci
npm run ios:release
```

`scripts/ios-release.sh` builds the game into the app, finds the signing team
from the certificates on that Mac (or takes `TEAM=ABCDE12345`), makes the
Release archive and opens it in Xcode's Organizer. It uploads nothing. Press
**Distribute App**, **App Store Connect**, **Upload** there.

Before submitting, install the archive or run the app on a phone and check that:
the menu works in airplane mode, a slingshot launch flies, leaving the app
pauses the flight, sound comes back after a call and stays off with the silent
switch, a flight photo saves, and an existing player's stars are still there.

`ios/store/` holds the App Store text (`whats-new.txt`, `description.txt`) and
pictures: `iphone-6.9` is 1320 x 2868 and `ipad-13` is 2064 x 2752.

`MARKETING_VERSION` and `CURRENT_PROJECT_VERSION` live in `project.yml`.
Increment the build number for each new upload. The game package includes
`PaperPlaneRun/PrivacyInfo.xcprivacy`.

Pilots' progress is WebKit storage for `paper-plane://game`, inside this bundle
identifier. Changing the scheme, the host or the identifier would lose it.
`test/old-save.test.js` opens a save made by version 1.0.1.

## Project layout

```
ios/
├── project.yml                    # xcodegen spec — source of truth, do edit this
├── PaperPlaneRun.xcodeproj         # generated — gitignored, do NOT edit directly
└── PaperPlaneRun/
    ├── Sources/
    │   ├── PaperPlaneRunApp.swift  # SwiftUI entry point
    │   └── GameView.swift          # WKWebView host + native bridges
    ├── Assets.xcassets/            # App icon + accent color (icon source: ios/source/logo.jpg)
    ├── Info.plist                  # hand-authored — do edit this directly
    └── web/                        # generated by build:ios — gitignored
```
