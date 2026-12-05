# VOIDBREAK — Echoes of Nova-9

VOIDBREAK is a browser game built with HTML5 Canvas, CSS, and plain JavaScript,
with a fullscreen Android WebView wrapper (`com.voidbreak.nova9`). The game
remains dependency-free and keeps the existing operator, weapon, progression,
touch-control, and live/offline APK systems.

## Cyber Phantom update

**Cyber Phantom** is a selectable stealth operator with dark navy armor, a
cyan-lit helmet visor, and an existing phase-step/overdrive ability kit. Select
the operator on the manifest screen; movement, keyboard, touch, aim, shooting,
dash, skill, ultimate, collision, and progression continue to use the original
game systems.

The character sheet has eight rows in this order:

| State | Frames | Playback |
| --- | ---: | ---: |
| Idle | 6 | 5 fps |
| Walk | 8 | 10 fps |
| Run | 8 | 14 fps |
| Shoot | 6 | 18 fps |
| Reload/ready cycle | 6 | 9 fps |
| Dash | 6 | 16 fps |
| Damage | 3 | 10 fps |
| Death | 7 | 8 fps |

The game has no ammunition or reload mechanic. The reload row is used for the
existing weapon cooldown/ready interval and does not change firing behavior.
Cyber Phantom's death animation plays when the operator is defeated.

Four optional cosmetic weapon finishes can be selected independently of the
operator and base weapon stats:

| Finish | Rarity | Look |
| --- | --- | --- |
| Neon Pulse | Rare | Cyan energy assault rifle |
| Hellfire | Epic | Black/red plasma rifle with ember accents |
| Thunderstrike | Legendary | Blue electric sniper finish |
| Nova King | Mythic | Gold-and-white advanced energy rifle |

Weapon skins change the weapon art, muzzle flash, projectile art, and projectile
color only; they do not alter damage, fire rate, range, or any progression.
Selection is saved locally in the browser or WebView.

## Asset layout

```text
assets/
  sprites/cyber-phantom.png        # 8-row, 8-column 64x64 transparent atlas
  weapons/
    neon-pulse.png                 # 64x24 transparent weapon sprite
    neon-pulse-muzzle.png          # 4-frame 24x24 transparent strip
    neon-pulse-projectile.png      # 16x16 transparent projectile
    hellfire.png / hellfire-muzzle.png / hellfire-projectile.png
    thunderstrike.png / thunderstrike-muzzle.png / thunderstrike-projectile.png
    nova-king.png / nova-king-muzzle.png / nova-king-projectile.png
js/assets.js                       # animation, rarity, and image manifest
tools/generate-sprites.js          # deterministic, dependency-free PNG source
```

The character atlas uses the declared frame counts above; unused cells remain
transparent. Canvas image smoothing is disabled for these sprites. If a sprite
fails to load, the game logs the missing asset and keeps the existing vector
operator/weapon rendering available.

## Play locally

Serve the repository root with any static HTTP server, then open its
`index.html`. For example:

```bash
npx serve .
```

Opening `index.html` directly also works for gameplay, but browser install and
update links require a web server. Touch controls can be previewed on desktop
with `?touch=1`; Android locks the WebView to landscape.

## Build Android APKs locally

Install JDK 17 and Android SDK command-line tools, then install the packages
used by the custom WebView build:

```bash
sdkmanager "platforms;android-35" "build-tools;35.0.0"
```

Set `ANDROID_HOME` or `ANDROID_SDK_ROOT` to the SDK location if the SDK is not
in the standard Android SDK directory.

Build the offline APK (all game code and images are bundled):

```bash
./build-apk.sh offline
```

For the live APK (loads the deployed site and falls back to the bundled game),
or both variants:

```bash
./build-apk.sh live --url https://your-site.example
./build-apk.sh both --url https://your-site.example
```

The local script writes `VOIDBREAK-offline.apk` and/or `VOIDBREAK-live.apk`.
Debug signing uses a generated local key under the ignored `android/build/`
directory; its password file is private to that directory. Do not commit keys
or password files. If reusing an existing debug keystore without its local
password file, set `ANDROID_DEBUG_KEYSTORE_PASSWORD` when building.

## Automated APK builds and downloads

[`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml) runs on
pushes to `main` and can also be started from **Actions → Build Android APK →
Run workflow**. It installs JDK 17 and Android SDK build tools, validates
JavaScript, regenerates the PNG assets, builds the APK, uploads APKs as a
30-day workflow artifact, and publishes the latest build to the GitHub Pages
download site.

To also build the live variant, define the repository Actions variable
`VOIDBREAK_SITE_URL` with the deployed site URL. The workflow will then build
both live and offline variants. Download an APK from the completed workflow
run's **Artifacts** section; the offline debug file is named
`VOID-BREAK-Cyber-Phantom-debug.apk`.

The download site is published at
<https://unkn0wn-120911.github.io/Void-Break/>. Each successful workflow
deployment updates its direct `download/latest.apk` link and build metadata.
The Android guide, desktop keyboard controls, game link, and project contact
links are included on the site.

Android app upgrades use a higher `versionCode` and the same release signing
key. Install this update once from the site; subsequent bundled/offline builds
can notify you when a newer APK is available and open the download page.

GitHub Pages is enabled for this repository with **GitHub Actions** as its
deployment source. For a fork, open **Settings → Pages**, choose **GitHub
Actions**, and save. Each subsequent successful APK workflow run deploys the
site automatically.

### Optional production signing

Add these repository **Actions secrets** to produce a signed release APK:

- `ANDROID_KEYSTORE_BASE64` — base64-encoded keystore file.
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

For example, encode a keystore locally with
`base64 < release.keystore | tr -d '\n'`, then save the output directly as the
secret. The workflow decodes it only in the runner's temporary directory.
When all four secrets are present, it builds
`VOID-BREAK-Cyber-Phantom-release.apk` (and the live release variant when
`VOIDBREAK_SITE_URL` is configured). If any signing secret is missing, the
workflow still uploads the debug APK. Never commit keystore files or
credentials.

## Repository workflows

- `./build-deploy.sh` assembles `deploy/` for the existing static-site deploy.
- `./build-apk.sh` builds the existing live/offline Android WebView packages.
- `node tools/generate-sprites.js` regenerates the transparent sprite PNGs.
- `node tools/check-assets.js` checks PNG dimensions/transparency, frame data,
  registered operators/skins, and selector wiring.
- `node tools/build-website.js` assembles a local `website-dist/` preview using
  the current debug APK (if available).
- `node --check js/main.js` (or `for file in js/*.js; do node --check "$file"; done`)
  checks JavaScript syntax.
