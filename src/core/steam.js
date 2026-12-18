'use strict';
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { exists, isDir } = require('./util');
const platform = require('./platform');

function regQuery(key, value) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve(null);
    execFile('reg', ['query', key, '/v', value], { windowsHide: true }, (err, out) => {
      if (err) return resolve(null);
      const m = String(out).match(new RegExp(value + '\\s+REG_\\w+\\s+(.+)', 'i'));
      resolve(m ? m[1].trim() : null);
    });
  });
}

async function steamRoot() {
  if (platform.isLinux) return platform.linuxSteamRoots()[0] || null;
  const fromReg = (await regQuery('HKCU\\Software\\Valve\\Steam', 'SteamPath'))
    || (await regQuery('HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath'));
  const candidates = [fromReg, 'C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam'].filter(Boolean);
  return candidates.map((p) => path.normalize(p)).find(isDir) || null;
}

/** Every Steam library folder (the folders that contain steamapps). */
async function libraries() {
  const libs = new Set();
  const roots = platform.isLinux ? platform.linuxSteamRoots() : [await steamRoot()].filter(Boolean);
  for (const root of roots) {
    libs.add(root);
    const vdf = path.join(root, 'steamapps', 'libraryfolders.vdf');
    if (exists(vdf)) {
      const txt = fs.readFileSync(vdf, 'utf8');
      // Windows paths are written with doubled backslashes; Linux ones (incl. the Deck's SD card) are plain.
      for (const m of txt.matchAll(/"path"\s+"([^"]+)"/g)) libs.add(path.normalize(platform.isLinux ? m[1] : m[1].replace(/\\\\/g, '\\')));
    }
  }
  // Fallback: common library folder names on every drive.
  if (process.platform === 'win32') {
    for (const d of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
      for (const name of ['SteamLibrary', 'Steam', 'Games\\SteamLibrary', 'Games\\Steam']) {
        const p = `${d}:\\${name}`;
        if (isDir(path.join(p, 'steamapps'))) libs.add(p);
      }
    }
  }
  return [...libs].filter((l) => isDir(path.join(l, 'steamapps', 'common')));
}

/** Finds a game folder in any Steam library using the adapter's detect(). */
async function findGame(adapter) {
  for (const lib of await libraries()) {
    const common = path.join(lib, 'steamapps', 'common');
    for (const hint of adapter.folderHints || []) {
      const p = path.join(common, hint);
      if (adapter.detect(p)) return p;
    }
    let dirs = [];
    try { dirs = fs.readdirSync(common); } catch { /* unreadable library */ }
    for (const d of dirs) {
      const p = path.join(common, d);
      if (adapter.detect(p)) return p;
    }
  }
  return null;
}

module.exports = { steamRoot, libraries, findGame };
