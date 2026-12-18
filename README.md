<p align="center"><img src="build/icon.png" width="96" alt="Machina Junction"></p>

<h1 align="center">Machina Junction</h1>
<p align="center"><b>One-click mod manager for Final Fantasy games</b><br>
FINAL FANTASY RESONANCE · FINAL FANTASY TACTICS - The Ivalice Chronicles · FINAL FANTASY VII REBIRTH</p>

<p align="center">
  <a href="https://www.nexusmods.com/finalfantasytacticstheivalicechronicles/mods/212"><b>⬇ Download on Nexus Mods</b></a> ·
  <a href="https://www.patreon.com/cw/sugiworkshop">Support on Patreon</a>
</p>

## Video

<p align="center"><a href="https://www.youtube.com/watch?v=r-ur6DMAC4g"><img src="https://img.youtube.com/vi/r-ur6DMAC4g/maxresdefault.jpg" width="720" alt="Machina Junction video on YouTube"></a><br><a href="https://www.youtube.com/watch?v=r-ur6DMAC4g">▶ Watch Machina Junction in action on YouTube</a></p>

## What it does

- Drop a mod's .zip, .7z, .rar or .ffrspack onto the window and it installs to the right place.
- Turn mods on and off with one switch. Nothing is deleted when a mod is off.
- Finds your games in every Steam library.
- Sets up the frameworks mods need: UE4SS for Resonance, Reloaded-II plus Nenkai's FFT Mod Loader for Ivalice Chronicles.
- Handles pak mods, UE4SS script mods, DLL mods and Engine.ini tweaks.
- Steam Deck build (experimental).
- English, 日本語, 中文, 한국어, Deutsch, Français, Español, Русский.

Machina Junction is an **alpha**: back up your saves and expect the odd bug.

<p align="center"><img src="docs/screenshot-mods.png" alt="Machina Junction mods list"></p>
<p align="center"><img src="docs/screenshot-fft.png" alt="Machina Junction with FFT: The Ivalice Chronicles"></p>

## Download

The only official download is on **[Nexus Mods](https://www.nexusmods.com/finalfantasytacticstheivalicechronicles/mods/212)**.
This repository holds the source code; it has no release builds.

## Build from source

You need Windows 10/11, [Node.js 20+](https://nodejs.org) and Git. In PowerShell:

```powershell
git clone https://github.com/giddoman/machina-junction.git
cd machina-junction
npm ci
npm test            # core, language and Steam Deck tests
npm start           # run the app
npm run dist        # Windows build: dist\MachinaJunction-v<version>-alpha-Windows.zip
```

The Steam Deck / Linux build is made on Linux with `npm run dist:linux` (AppImage).

Sound effects are not part of this repository. The app runs silently without them.

## How it works

The app is built with Electron. All mod handling lives in `src/core`:

| File | Job |
|---|---|
| `manager.js` | Library of installed mods, install / toggle / uninstall |
| `archive.js` | Unpacks archives with the bundled 7-Zip and node-unrar-js |
| `steam.js`, `platform.js` | Finds Steam libraries and Proton folders (Steam Deck) |
| `games/*.js` | Where each game's mods go |
| `staged.js` | Copies files into the game and removes exactly those files again |

The app only downloads from the official GitHub releases of UE4SS, Reloaded-II and Nenkai's FFT Mod Loader. It sends no telemetry.

## Credits

Made by **Sugi** · [Sugi Workshop on Patreon](https://www.patreon.com/cw/sugiworkshop)

Uses [Electron](https://www.electronjs.org), [7-Zip](https://www.7-zip.org) (via 7zip-bin), [node-unrar-js](https://github.com/YuJianrong/node-unrar.js) and the Manrope font. Works with [UE4SS](https://github.com/UE4SS-RE/RE-UE4SS), [Reloaded-II](https://github.com/Reloaded-Project/Reloaded-II) and Nenkai's FFT Mod Loader, which belong to their authors.

FINAL FANTASY is a trademark of Square Enix. This is a fan project, not affiliated with Square Enix.

## License

© Sugi Workshop. All rights reserved. The source is published for review and learning.
Please don't re-upload builds; link to the [Nexus Mods page](https://www.nexusmods.com/finalfantasytacticstheivalicechronicles/mods/212) instead.
