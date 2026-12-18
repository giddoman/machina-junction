'use strict';
/**
 * FINAL FANTASY VII REBIRTH (Unreal Engine 4).
 * Pak mods → End\Content\Paks\~mods (load-ordered), DLL/ReShade → End\Binaries\Win64,
 * Dress Code mods → End\Mods, Engine.ini → Documents\My Games\FINAL FANTASY VII REBIRTH\Saved\Config\WindowsNoEditor
 * (the game only reads Engine.ini with FFVIIHook installed).
 */
const fs = require('fs');
const path = require('path');
const { exists } = require('../util');
const platform = require('../platform');
const { makeUnrealGame } = require('./ue');

const CONFIG_REL = path.join('My Games', 'FINAL FANTASY VII REBIRTH', 'Saved', 'Config', 'WindowsNoEditor', 'Engine.ini');

function documentsDir(gamePath) {
  const w = platform.windowsDirs(gamePath);
  if (!w) return null; // Steam Deck: the game hasn't made its Proton folder yet
  const options = w.documents;
  // Prefer whichever already has the game's save folder.
  return options.find((d) => exists(path.join(d, 'My Games', 'FINAL FANTASY VII REBIRTH'))) || options.find(exists) || options[0];
}

function exeIn(dir, re) {
  try { const f = fs.readdirSync(dir).find((x) => re.test(x)); return f ? path.join(dir, f) : null; } catch { return null; }
}

module.exports = makeUnrealGame({
  id: 'ff7r',
  name: 'FINAL FANTASY VII REBIRTH',
  short: 'FF7: Rebirth',
  tab: 'FF7:REB',
  engine: 'Unreal Engine 4',
  launcher: 'Steam',
  nexusDomain: 'finalfantasy7rebirth',
  folderHints: ['FINAL FANTASY VII REBIRTH'],
  root: 'End',
  ue4ss: false,
  dress: true,
  steamAppId: '2909400',
  hook: { name: 'FFVIIHook', author: 'emoose', match: /ffvii\s*hook/i, url: 'https://www.nexusmods.com/finalfantasy7rebirth/mods/4' },
  categories: [
    { id: 'fw', label: 'Frameworks' },
    { id: 'pak', label: 'Pak' },
    { id: 'dress', label: 'Dress Code' },
    { id: 'dll', label: 'DLL' },
    { id: 'ini', label: 'Engine.ini' },
  ],
  iniPath: (g) => { const d = documentsDir(g); return d ? path.join(d, CONFIG_REL) : null; },
  iniLabel: 'Documents\\My Games\\FINAL FANTASY VII REBIRTH\\Saved\\Config\\WindowsNoEditor\\Engine.ini',
  detect: (dir) => !!dir && exists(path.join(dir, 'End', 'Content', 'Paks'))
    && (/rebirth/i.test(path.basename(dir)) || !!exeIn(dir, /rebirth.*\.exe$/i) || !!exeIn(path.join(dir, 'End', 'Binaries', 'Win64'), /rebirth.*\.exe$/i)),
  findExe: (g) => exeIn(g, /rebirth.*\.exe$/i) || exeIn(path.join(g, 'End', 'Binaries', 'Win64'), /\.exe$/i),
});
