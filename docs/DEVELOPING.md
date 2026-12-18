# Developing Machina Junction

One-click mod manager for FINAL FANTASY RESONANCE, FINAL FANTASY TACTICS - The Ivalice Chronicles and FINAL FANTASY VII REBIRTH.

## Use
Unzip and run `Machina Junction.exe`. It finds both games in your Steam libraries.
Drag a mod .zip / .7z / .rar from Nexus onto the window to install it. Toggle mods on and off.

- Resonance: pak mods, UE4SS script mods, DLL mods and Engine.ini tweaks. UE4SS installs in one click (Frameworks).
- Ivalice Chronicles: Reloaded-II mods. Machina Junction reuses your Reloaded-II, or downloads the official
  release plus Nenkai's FFT Mod Loader in one click, and launches the game through it.

## Build from source (Windows PowerShell)
```powershell
cd machina-junction
npm install
npm test          # core install/toggle tests
npm start         # run the app
npm run dist      # builds dist\MachinaJunction-v<version>-alpha-Windows.zip
```

## Versioning
Alpha builds go v0.01, v0.02 … and show "(ALPHA)" (`releaseStage`). After alpha: v1.01 … v1.99, then v2.00.
Bump `displayVersion` (shown in the app) together with `version` (semver for the build: 0.03 → 0.3.0) and the `artifactName` in package.json on every build.
