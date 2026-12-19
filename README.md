<p align="center"><img src="build/icon.png" width="160" alt="Machina Junction logo"></p>

<h1 align="center">Machina Junction</h1>

<p align="center"><b>One-click mod manager for Final Fantasy games</b><br>
FINAL FANTASY RESONANCE · FINAL FANTASY TACTICS - The Ivalice Chronicles · FINAL FANTASY VII REBIRTH</p>

<p align="center">
  <a href="https://www.nexusmods.com/finalfantasytacticstheivalicechronicles/mods/212"><b>⬇ Download on Nexus Mods</b></a> ·
  <a href="https://www.youtube.com/watch?v=r-ur6DMAC4g">▶ Watch the video</a> ·
  <a href="https://www.patreon.com/cw/sugiworkshop">♥ Support on Patreon</a>
</p>

<h3 align="center">▶ See it in action</h3>

<p align="center"><a href="https://www.youtube.com/watch?v=r-ur6DMAC4g" title="Watch Machina Junction on YouTube"><img src="docs/video-thumbnail.jpg" width="800" alt="Watch the Machina Junction video on YouTube"></a><br>
<sub>Click the picture to watch the video on YouTube</sub></p>

---

Machina Junction installs your Final Fantasy mods for you. Download a mod from Nexus Mods, drop it onto the window, and it goes to the right folder. Turn mods on and off with one switch, and launch the game from the same place.

> **Alpha:** Machina Junction is still in alpha. Back up your saves and expect the odd bug.

<p align="center"><img src="docs/screenshot-mods.png" alt="Machina Junction mods list"></p>

## Contents

- [Download and install](#download-and-install)
- [Getting started](#getting-started)
- [Installing mods](#installing-mods)
- [Managing mods](#managing-mods)
- [Supported games](#supported-games)
- [Steam Deck](#steam-deck)
- [Where mods are installed](#where-mods-are-installed)
- [Troubleshooting](#troubleshooting)
- [Languages](#languages)
- [Build from source](#build-from-source)
- [Credits](#credits)
- [License](#license)

## Download and install

The only official download is on **[Nexus Mods](https://www.nexusmods.com/finalfantasytacticstheivalicechronicles/mods/212)**. This repository holds the source code; it has no release builds.

**Windows 10/11**

1. Download `MachinaJunction-v<version>-alpha-Windows.zip` from Nexus Mods.
2. Unzip it anywhere you like, for example `C:\Games\Machina Junction`.
3. Run `Machina Junction.exe`.

To update, unzip the new version over the old folder. Your mods and settings are kept in `%APPDATA%\Machina Junction`, so updating never touches them.

**Steam Deck / Linux (experimental):** see [Steam Deck](#steam-deck).

## Getting started

1. Start Machina Junction. It looks through all your Steam libraries and finds the supported games, including games on other drives.
2. Pick a game in the **Game** list on the left. A green dot means the game was found.
3. If a game wasn't found, open **Settings** and press **Change…** next to it to point at the game's folder.
4. Open **Frameworks** once per game. If a game needs a framework (for example UE4SS or Reloaded-II), press **Install what's missing**.

Press **Esc** at any time to get back to the mods list. Hover over anything to see a short explanation in the help bar at the top.

## Installing mods

- **Drag and drop:** drop one or more mod files onto the window.
- **Add button:** press **+ Add** on the mods list, or open **Install Mod**, and choose the files.
- **Mod Folders:** add the folder where you keep downloaded mods. Its files show up in **Install Mod**, ready to install.

Supported files: `.zip`, `.7z`, `.rar` and FF: Resonance's `.ffrspack` packs. Machina Junction reads what's inside, works out what kind of mod it is and copies each file to the right place. It also picks up the mod's name, author and version when the mod includes them, and you can edit the author yourself.

## Managing mods

- **On / Off:** the switch next to each mod. Turning a mod off removes its files from the game; turning it on puts them back. Nothing is lost.
- **Filters:** the tabs above the list show one kind of mod at a time (Frameworks, Pak, Scripts, DLL, Engine.ini and so on). Use **Search** to find a mod by name.
- **Details:** select a mod to see who made it, its version, where it's installed and a link to its Nexus page. From there you can open its folder or uninstall it.
- **Load Order:** for Unreal games, choose which pak mods win when two of them change the same thing. The last mod that's on wins. FFT mods are ordered by Reloaded-II automatically.
- **Launch:** the **LAUNCH** button starts the game with your mods.

Frameworks marked **Essential** are needed by other mods. If you turn one off, Machina Junction tells you what stops working.

## Supported games

<p align="center"><img src="docs/screenshot-fft.png" alt="Machina Junction with FFT: The Ivalice Chronicles"></p>

### FINAL FANTASY RESONANCE

| Mod type | Needs |
|---|---|
| Pak mods (`.pak`, `.utoc`, `.ucas`, `.ffrspack`) | Nothing |
| DLL mods | Nothing |
| Engine.ini tweaks | Nothing |
| UE4SS script mods | UE4SS: one click in **Frameworks** |

Pak mods that come without their own `.pak` file get one added automatically, so the game loads them.

### FINAL FANTASY TACTICS - The Ivalice Chronicles

Every FFT mod runs through [Reloaded-II](https://github.com/Reloaded-Project/Reloaded-II) with Nenkai's FFT Mod Loader. Machina Junction uses your existing Reloaded-II, or downloads the official release and the FFT Mod Loader in one click. It sets them up and drives them in the background, so you never have to open Reloaded-II yourself. **Launch** starts the game through Reloaded-II.

### FINAL FANTASY VII REBIRTH

| Mod type | Needs |
|---|---|
| Pak mods | Nothing |
| Dress Code mods | Nothing |
| DLL mods | Nothing |
| Engine.ini tweaks | [FFVIIHook by emoose](https://www.nexusmods.com/finalfantasy7rebirth/mods/4) |

If you use mods for both Resonance and Rebirth, Machina Junction warns you when both games have mods turned on at the same time.

## Steam Deck

Steam Deck support is **experimental**. It runs in Desktop Mode.

1. Switch to **Desktop Mode** and download `MachinaJunction-v<version>-alpha-SteamDeck-Linux.zip` from Nexus Mods.
2. Unzip it. Right-click `MachinaJunction-…-x86_64.AppImage` → **Properties** → **Permissions** → tick **Is executable**.
3. Double-click the AppImage to start it.

Machina Junction finds games on the internal drive and on the SD card, and puts settings mods into each game's Proton folder.

- **Start each game once through Steam first.** Proton creates the game's settings folder on the first run. Until then, Engine.ini tweaks can't be installed.
- **DLL mods and UE4SS need a launch option.** When you install one, the mods list shows a banner. Open **Frameworks**, press **Copy** next to the launch option, then in Steam open the game's **Properties** and paste it into **Launch Options**. Machina Junction shows **Set in Steam** once it's there.
- **FFT:** Reloaded-II has to be installed inside FFT's Proton folder with Protontricks. In **Frameworks**, press **Open the guide** and follow Reloaded-II's Linux guide. Then, in Reloaded-II, open FFT, go to **Advanced Tools** and press **Deploy ASI Loader** once. After that, **Launch** starts the game with your mods through Steam.

## Where mods are installed

| Game | Mod type | Folder |
|---|---|---|
| FF: Resonance | Pak | `FFRS\Content\Paks\~mods` |
| FF: Resonance | UE4SS, DLL | `FFRS\Binaries\Win64` |
| FF: Resonance | Engine.ini | `%LOCALAPPDATA%\FFRS\Saved\Config\Windows` |
| FF7: Rebirth | Pak | `End\Content\Paks\~mods` |
| FF7: Rebirth | Dress Code | `End\Mods` |
| FF7: Rebirth | Engine.ini | `Documents\My Games\FINAL FANTASY VII REBIRTH\Saved\Config\WindowsNoEditor` |
| FFT | Reloaded-II mods | Reloaded-II's `Mods` folder |

Machina Junction remembers exactly which files each mod added. When you turn a mod off or uninstall it, only those files are removed, and any game file a mod replaced is put back.

## Troubleshooting

**The game wasn't found.** Open **Settings**, press **Change…** next to the game and choose the folder that holds the game's `.exe`.

**A mod doesn't show up in game.** Check that its framework is installed in **Frameworks**, and on Steam Deck that the launch option says **Set in Steam**. For clashing pak mods, change their order in **Load Order**.

**Something broke after installing mods.** Turn mods off one at a time to find the one causing it, and turn off the other game's mods if you mod both Resonance and Rebirth.

**Windows SmartScreen warns about the app.** The app isn't code-signed yet. Press **More info** → **Run anyway**. If you want to check the code first, it's all in this repository.

**Found a bug?** Report it in the Posts or Bugs tab on the [Nexus Mods page](https://www.nexusmods.com/finalfantasytacticstheivalicechronicles/mods/212).

## Languages

English, 日本語, 中文, 한국어, Deutsch, Français, Español, Português (BR) and Русский. Change the language from the flag menu at the top or in **Settings**. The app's name is always Machina Junction.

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

The Steam Deck / Linux build is made on Linux with `npm run dist:linux` (AppImage). Sound effects are not part of this repository; the app runs silently without them.

### How it works

The app is built with Electron. All mod handling lives in `src/core`:

| File | Job |
|---|---|
| `manager.js` | Library of installed mods, install / toggle / uninstall |
| `archive.js` | Unpacks archives with the bundled 7-Zip and node-unrar-js |
| `steam.js`, `platform.js` | Finds Steam libraries and Proton folders (Steam Deck) |
| `games/*.js` | Where each game's mods go |
| `staged.js` | Copies files into the game and removes exactly those files again |
| `pak.js` | Writes the empty `.pak` that IoStore mods need |

The app only downloads from the official GitHub releases of UE4SS, Reloaded-II and Nenkai's FFT Mod Loader. It sends no telemetry.

More notes for development, including versioning, are in [docs/DEVELOPING.md](docs/DEVELOPING.md).

## Credits

Made by **Sugi** · [Sugi Workshop on Patreon](https://www.patreon.com/cw/sugiworkshop) · [Showcase video](https://www.youtube.com/watch?v=r-ur6DMAC4g)

Uses [Electron](https://www.electronjs.org), [7-Zip](https://www.7-zip.org) (via 7zip-bin), [node-unrar-js](https://github.com/YuJianrong/node-unrar.js) and the Manrope font. Works with [UE4SS](https://github.com/UE4SS-RE/RE-UE4SS), [Reloaded-II](https://github.com/Reloaded-Project/Reloaded-II), Nenkai's FFT Mod Loader and [FFVIIHook](https://www.nexusmods.com/finalfantasy7rebirth/mods/4), which belong to their authors.

FINAL FANTASY is a trademark of Square Enix. This is a fan project, not affiliated with Square Enix.

## License

© Sugi Workshop. All rights reserved. The source is published for review and learning.
Please don't re-upload builds; link to the [Nexus Mods page](https://www.nexusmods.com/finalfantasytacticstheivalicechronicles/mods/212) instead.
