// Fake backend for previewing the UI in a browser (not shipped).
(function () {
  const P = 'E:\\SteamLibrary\\steamapps\\common\\FINAL FANTASY RESONANCE';
  const nx = (d, id) => (id ? `https://www.nexusmods.com/${d}/mods/${id}` : `https://www.nexusmods.com/games/${d}/mods`);
  const ffrMods = [
    { id: 'ue4ss', name: 'UE4SS (experimental)', author: 'UE4SS team', version: '3.0.1', category: 'fw', enabled: true, essential: 'Script mods need UE4SS. With it off, your script mods won\'t run.', dest: P + '\\FFRS\\Binaries\\Win64' },
    { id: 'best', name: 'FFR Bestiary', author: 'MerkyLAW', version: '0.3', category: 'script', enabled: true, nexusId: '40', dest: P + '\\FFRS\\Binaries\\Win64\\ue4ss\\Mods\\FFRBestiary' },
    { id: 'skip', name: 'Skip Intro', author: 'evilbananas', version: '1.1', category: 'script', enabled: true, nexusId: '7', dest: P + '\\FFRS\\Binaries\\Win64\\ue4ss\\Mods\\SkipIntro' },
    { id: 'mark', name: 'Item and Chest Markers', author: 'ZArkadia', version: '1.4', category: 'script', enabled: true, nexusId: '55', dest: P + '\\FFRS\\Binaries\\Win64\\ue4ss\\Mods\\Markers' },
    { id: 'vid', name: 'Skip Intro Videos', author: 'MajinXIV', version: '1.0', category: 'pak', enabled: false, nexusId: '12', dest: P + '\\FFRS\\Content\\Paks\\~mods' },
    { id: 'spr', name: 'Sprite Overhaul', author: 'PompokoTH', version: null, category: 'pak', enabled: true, dest: P + '\\FFRS\\Content\\Paks\\~mods' },
    { id: 'uw', name: 'Ultrawide Mod', author: 'Refilo', version: '1.2', category: 'dll', enabled: true, nexusId: '31', dest: P + '\\FFRS\\Binaries\\Win64' },
    { id: 'pv', name: 'Perfect Vision Resonance', author: 'MisterAlerion', version: '2.0', category: 'ini', enabled: false, dest: '%LOCALAPPDATA%\\FFRS\\Saved\\Config\\Windows\\Engine.ini' },
    { id: 'auto', name: 'FFRS AutoResolve', author: null, version: null, category: 'script', enabled: false, dest: P + '\\FFRS\\Binaries\\Win64\\ue4ss\\Mods\\AutoResolve' },
  ].map((m, i) => ({ ...m, order: i + 1, hasPak: m.category === 'pak', folder: 'C:\\x', nexusUrl: nx('finalfantasyresonance', m.nexusId) }));
  const R7 = 'E:\\SteamLibrary\\steamapps\\common\\FINAL FANTASY VII REBIRTH';
  const rebMods = [
    { id: 'hook', name: 'FFVIIHook', author: 'emoose', version: '1.0.3', category: 'fw', enabled: true, essential: 'Engine.ini tweaks need FFVIIHook. With it off, your Engine.ini tweaks won\'t apply.', dest: R7 + '\\End\\Binaries\\Win64' },
    { id: 'tifa', name: 'Tifa Advent Children Outfit', author: 'Mekkal', version: '1.1', category: 'pak', enabled: true, hasPak: true, order: 1, dest: R7 + '\\End\\Content\\Paks\\~mods' },
    { id: 'aerith', name: 'Aerith Remake Dress Retexture', author: null, version: '2.0', category: 'pak', enabled: true, hasPak: true, order: 2, dest: R7 + '\\End\\Content\\Paks\\~mods' },
    { id: 'cloud', name: 'Cloud SOLDIER Uniform', author: 'Dark Raven', version: '1.0', category: 'pak', enabled: false, hasPak: true, order: 3, dest: R7 + '\\End\\Content\\Paks\\~mods' },
    { id: 'dc', name: 'Party Dress Code Pack', author: 'Ultimate Hjalmar', version: '0.9', category: 'dress', enabled: true, dest: R7 + '\\End\\Mods' },
    { id: 'rs', name: 'Cinematic ReShade', author: 'Midhunter', version: '3.2', category: 'dll', enabled: true, dest: R7 + '\\End\\Binaries\\Win64' },
    { id: 'sh', name: 'Better Shadows', author: null, version: null, category: 'ini', enabled: true, dest: 'Documents\\My Games\\FINAL FANTASY VII REBIRTH\\Saved\\Config\\WindowsNoEditor\\Engine.ini' },
  ].map((m) => ({ ...m, folder: 'C:\\x', nexusUrl: nx('finalfantasy7rebirth') }));
  const fftMods = [
    { id: 'fftivc.utility.modloader', name: 'FFT Mod Loader', author: 'Nenkai', version: '1.6.1', category: 'fw', enabled: true, essential: 'Every other FFT mod needs the FFT Mod Loader. With it off, your other mods won\'t load.' },
    { id: 'wotl', name: 'WotL Character Repair', author: 'Dana Crysalis', version: '1.3', category: 'code', enabled: true, description: 'Restores Balthier and Luso so they work in battle.' },
    { id: 'jobs', name: 'New Jobs - Blue Mage - Red Mage', author: null, version: '1.2', category: 'file', enabled: true },
    { id: 'rare', name: 'Rare Treasure Only', author: null, version: '1.0', category: 'file', enabled: false },
  ].map((m) => ({ ...m, folder: 'C:\\x', dest: 'C:\\Users\\you\\AppData\\Local\\MachinaJunction\\Reloaded-II\\Mods\\' + m.id, nexusUrl: nx('finalfantasytacticstheivalicechronicles') }));
  let state = {
    lastGame: 'ffr',
    modFolders: [{ path: 'C:\\Users\\you\\Downloads', ok: true, files: [
      { name: 'Skip Intro Videos', file: 'Skip intro videos-12-1-0-1761234567.zip', full: 'x', size: 2400000, mtime: 3, installed: true },
      { name: 'Detailed Item and Skill Description', file: 'Detailed Item and Skill Description-88-1-1-1761234567.zip', full: 'y', size: 840000, mtime: 4, installed: false },
    ] }],
    games: [
      { id: 'ffr', name: 'FINAL FANTASY RESONANCE', short: 'FF: Resonance', tab: 'FFR', loadOrder: true, engine: 'Unreal Engine 5 · UE4SS', launcher: 'Steam', path: P, found: true,
        categories: [{ id: 'fw', label: 'Frameworks' }, { id: 'pak', label: 'Pak' }, { id: 'script', label: 'Scripts' }, { id: 'dll', label: 'DLL' }, { id: 'ini', label: 'Engine.ini' }],
        frameworks: [{ id: 'ue4ss', name: 'UE4SS (experimental)', ok: true, detail: 'Installed next to the game' }], mods: ffrMods, nexusUrl: nx('finalfantasyresonance') },
      { id: 'fft', name: 'FINAL FANTASY TACTICS - The Ivalice Chronicles', short: 'FFT: Ivalice Chronicles', tab: 'FFT', engine: 'Reloaded-II · FFT Mod Loader', launcher: 'Reloaded-II', path: 'E:\\SteamLibrary\\steamapps\\common\\FINAL FANTASY TACTICS - The Ivalice Chronicles', found: true,
        categories: [{ id: 'fw', label: 'Frameworks' }, { id: 'code', label: 'Code Mods' }, { id: 'file', label: 'File Mods' }],
        frameworks: [{ id: 'reloaded', name: 'Reloaded-II', ok: true, detail: 'Installed by Machina Junction' }, { id: 'loader', name: 'FFT Mod Loader by Nenkai', ok: true, detail: 'Installed' }], mods: fftMods, nexusUrl: nx('finalfantasytacticstheivalicechronicles') },
      { id: 'ff7r', name: 'FINAL FANTASY VII REBIRTH', short: 'FF7: Rebirth', tab: 'FF7:REB', loadOrder: true, engine: 'Unreal Engine 4', launcher: 'Steam', path: R7, found: true,
        categories: [{ id: 'fw', label: 'Frameworks' }, { id: 'pak', label: 'Pak' }, { id: 'dress', label: 'Dress Code' }, { id: 'dll', label: 'DLL' }, { id: 'ini', label: 'Engine.ini' }],
        frameworks: [{ id: 'hook', name: 'FFVIIHook', ok: true, auto: false, optional: true, url: 'https://www.nexusmods.com/finalfantasy7rebirth/mods/4', detail: 'Installed' }], mods: rebMods, nexusUrl: nx('finalfantasy7rebirth') },
    ],
  };
  const ok = (data) => Promise.resolve({ ok: true, data });
  window.mj = {
    call(ch, ...a) {
      if (ch === 'version') return ok('0.12 (ALPHA)');
      if (ch === 'state') return ok(JSON.parse(JSON.stringify(state)));
      if (ch === 'toggle') { const g = state.games.find((x) => x.id === a[0]); const m = g.mods.find((x) => x.id === a[1]); m.enabled = a[2]; return ok(); }
      if (ch === 'reorder') { const g = state.games.find((x) => x.id === a[0]); a[1].forEach((id, i) => { g.mods.find((m) => m.id === id).order = i + 1; }); return ok(); }
      return ok(null);
    },
    onProgress() {},
    pathFor() { return ''; },
  };
})();
