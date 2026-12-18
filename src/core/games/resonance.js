'use strict';
/** FINAL FANTASY RESONANCE (Unreal Engine 5.6). */
const path = require('path');
const { exists } = require('../util');
const platform = require('../platform');
const { makeUnrealGame } = require('./ue');

module.exports = makeUnrealGame({
  id: 'ffr',
  name: 'FINAL FANTASY RESONANCE',
  short: 'FF: Resonance',
  tab: 'FFR',
  engine: 'Unreal Engine 5 · UE4SS',
  launcher: 'Steam',
  nexusDomain: 'finalfantasyresonance',
  folderHints: ['FINAL FANTASY RESONANCE'],
  root: 'FFRS',
  ue4ss: true,
  ioStore: true, // UE5: .utoc/.ucas mods need a matching .pak
  categories: [
    { id: 'fw', label: 'Frameworks' },
    { id: 'pak', label: 'Pak' },
    { id: 'script', label: 'Scripts' },
    { id: 'dll', label: 'DLL' },
    { id: 'ini', label: 'Engine.ini' },
  ],
  // On Steam Deck this is inside the game's Proton folder (null until the game has run once).
  iniPath: (g) => { const w = platform.windowsDirs(g); return w ? path.join(w.local, 'FFRS', 'Saved', 'Config', 'Windows', 'Engine.ini') : null; },
  iniLabel: '%LOCALAPPDATA%\\FFRS\\Saved\\Config\\Windows\\Engine.ini',
  detect: (dir) => !!dir && exists(path.join(dir, 'FFRS', 'Binaries', 'Win64', 'FFRS-Win64-Shipping.exe')),
  findExe: (g) => [path.join(g, 'FFRS.exe'), path.join(g, 'FFRS', 'Binaries', 'Win64', 'FFRS-Win64-Shipping.exe')].find(exists),
});
