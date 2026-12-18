'use strict';
/**
 * Windows / Steam Deck (Linux) differences in one place.
 *
 * On Steam Deck the games are still Windows games, run by Proton. Each game gets its own
 * Windows-like folder (its "Proton prefix") at <library>/steamapps/compatdata/<appid>/pfx,
 * and that is where %LOCALAPPDATA%, %APPDATA% and Documents live for the game.
 * Mods that add a DLL next to the game only load if Steam starts it with a
 * WINEDLLOVERRIDES launch option, so this module also works out that line.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { exists, isDir } = require('./util');

// MJ_PLATFORM lets the tests run the Windows and Steam Deck code paths on any machine.
const isLinux = (process.env.MJ_PLATFORM || process.platform) === 'linux';

// ---------- Steam folders ----------

function linuxSteamRoots() {
  const home = os.homedir();
  return [
    path.join(home, '.local', 'share', 'Steam'),
    path.join(home, '.steam', 'steam'),
    path.join(home, '.steam', 'root'),
    path.join(home, '.var', 'app', 'com.valvesoftware.Steam', '.local', 'share', 'Steam'), // Flatpak Steam
  ].filter((p) => isDir(path.join(p, 'steamapps')))
    .map((p) => { try { return fs.realpathSync(p); } catch { return p; } })
    .filter((p, i, a) => a.indexOf(p) === i); // ~/.steam/steam is usually a link to ~/.local/share/Steam
}

/** The Steam library that holds a game folder (the folder that contains steamapps). */
function libraryOf(gamePath) {
  const parts = path.resolve(gamePath).split(path.sep);
  const i = parts.map((p) => p.toLowerCase()).lastIndexOf('steamapps');
  if (i < 1 || (parts[i + 1] || '').toLowerCase() !== 'common') return null;
  return parts.slice(0, i).join(path.sep) || path.sep;
}

/** Steam's app id for an installed game folder, read from its appmanifest_<id>.acf. */
function appIdOf(gamePath) {
  const lib = libraryOf(gamePath);
  if (!lib) return null;
  const dir = path.basename(path.resolve(gamePath)).toLowerCase();
  const apps = path.join(lib, 'steamapps');
  let files = [];
  try { files = fs.readdirSync(apps).filter((f) => /^appmanifest_\d+\.acf$/i.test(f)); } catch { return null; }
  for (const f of files) {
    let txt = '';
    try { txt = fs.readFileSync(path.join(apps, f), 'utf8'); } catch { continue; }
    const m = txt.match(/"installdir"\s+"([^"]+)"/i);
    if (m && m[1].toLowerCase() === dir) {
      const id = txt.match(/"appid"\s+"(\d+)"/i);
      return id ? id[1] : f.match(/\d+/)[0];
    }
  }
  return null;
}

/** The game's Proton prefix (…/compatdata/<appid>/pfx), or null if the game has never run. */
function protonPrefix(gamePath, appId = appIdOf(gamePath)) {
  if (!appId) return null;
  const libs = [libraryOf(gamePath), ...linuxSteamRoots()].filter(Boolean);
  for (const lib of libs) {
    const pfx = path.join(lib, 'steamapps', 'compatdata', String(appId), 'pfx');
    if (isDir(path.join(pfx, 'drive_c'))) return pfx;
  }
  return null;
}

function prefixUser(pfx) {
  const users = path.join(pfx, 'drive_c', 'users');
  return isDir(path.join(users, 'steamuser')) ? path.join(users, 'steamuser') : path.join(users, os.userInfo().username);
}

/**
 * The Windows user folders a game sees: { local, roaming, documents }.
 * Windows: the real ones. Linux: the ones inside the game's Proton prefix (null if it has never run).
 */
function windowsDirs(gamePath) {
  if (!isLinux) {
    const home = process.env.USERPROFILE || os.homedir();
    const docs = [path.join(home, 'Documents'), path.join(home, 'OneDrive', 'Documents')];
    return {
      local: process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'),
      roaming: process.env.APPDATA || path.join(home, 'AppData', 'Roaming'),
      documents: docs,
    };
  }
  const pfx = gamePath ? protonPrefix(gamePath) : null;
  if (!pfx) return null;
  const user = prefixUser(pfx);
  return {
    local: path.join(user, 'AppData', 'Local'),
    roaming: path.join(user, 'AppData', 'Roaming'),
    documents: [path.join(user, 'Documents'), path.join(user, 'My Documents')],
  };
}

// ---------- Windows <-> Linux paths inside Wine ----------

/** "Z:\home\deck\x" → "/home/deck/x"; "C:\users\…" → "<pfx>/drive_c/users/…". */
function fromWinPath(p, pfx) {
  if (!isLinux || !p) return p;
  const m = /^([a-zA-Z]):[\\/](.*)$/.exec(p);
  if (!m) return p.replace(/\\/g, '/');
  const rest = m[2].replace(/\\/g, '/');
  const letter = m[1].toLowerCase();
  if (letter === 'z') return '/' + rest;
  if (pfx) {
    const dev = path.join(pfx, 'dosdevices', letter + ':');
    try { return path.join(fs.realpathSync(dev), rest); } catch { /* fall through */ }
    if (letter === 'c') return path.join(pfx, 'drive_c', rest);
  }
  return '/' + rest;
}

/** "/home/deck/x" → "Z:\home\deck\x" (how a Windows program in Proton sees a Linux path). */
function toWinPath(p) {
  if (!isLinux || !p) return p;
  return 'Z:' + path.resolve(p).replace(/\//g, '\\');
}

// ---------- Launch options (WINEDLLOVERRIDES) ----------

// DLL names that mod loaders use to get themselves loaded. Proton only loads a
// game-folder copy of these when WINEDLLOVERRIDES says so.
const PROXY_DLLS = ['dwmapi', 'dinput8', 'winmm', 'version', 'dxgi', 'd3d11', 'd3d12', 'd3d9', 'dsound',
  'xinput1_3', 'xinput1_4', 'xinput9_1_0', 'winhttp', 'wininet'];

/** Proxy DLLs present in a folder (lower-case names without .dll). */
function proxyDllsIn(dir) {
  let files = [];
  try { files = fs.readdirSync(dir); } catch { return []; }
  const have = new Set(files.map((f) => f.toLowerCase()));
  return PROXY_DLLS.filter((n) => have.has(n + '.dll'));
}

function launchOptionFor(dlls) {
  return dlls.length ? `WINEDLLOVERRIDES="${dlls.join(',')}=n,b" %command%` : '';
}

/** Minimal Valve KeyValues (VDF) reader: nested objects of strings. */
function parseVdf(txt) {
  const root = {};
  const stack = [root];
  const re = /"((?:[^"\\]|\\.)*)"|([{}])/g;
  let key = null;
  let m;
  while ((m = re.exec(txt))) {
    const top = stack[stack.length - 1];
    if (m[2] === '{') { const o = {}; if (key !== null) top[key] = o; stack.push(o); key = null; continue; }
    if (m[2] === '}') { if (stack.length > 1) stack.pop(); key = null; continue; }
    const s = m[1].replace(/\\(.)/g, '$1');
    if (key === null) key = s; else { top[key] = s; key = null; }
  }
  return root;
}

function findApp(node, appId) {
  if (!node || typeof node !== 'object') return null;
  for (const [k, v] of Object.entries(node)) {
    if (k.toLowerCase() === 'apps' && v && typeof v === 'object' && v[appId] && typeof v[appId] === 'object') return v[appId];
    const hit = findApp(v, appId);
    if (hit) return hit;
  }
  return null;
}

/** The Launch Options Steam has saved for a game, or null if unknown ('' if empty). */
function savedLaunchOptions(appId) {
  if (!isLinux || !appId) return null;
  let best = null;
  for (const root of linuxSteamRoots()) {
    const ud = path.join(root, 'userdata');
    let users = [];
    try { users = fs.readdirSync(ud); } catch { continue; }
    for (const u of users) {
      const f = path.join(ud, u, 'config', 'localconfig.vdf');
      try { const st = fs.statSync(f); if (!best || st.mtimeMs > best.t) best = { f, t: st.mtimeMs }; } catch { /* no config */ }
    }
  }
  if (!best) return null;
  try {
    const app = findApp(parseVdf(fs.readFileSync(best.f, 'utf8')), String(appId));
    if (!app) return '';
    const k = Object.keys(app).find((x) => x.toLowerCase() === 'launchoptions');
    return k ? app[k] : '';
  } catch { return null; }
}

/** True when the saved launch options already load every DLL in the list. */
function optionsCover(saved, dlls) {
  if (!dlls.length) return true;
  if (!saved) return false;
  const m = /WINEDLLOVERRIDES\s*=\s*"?([^"\s]+)"?/i.exec(saved);
  if (!m) return false;
  const native = new Set();
  for (const part of m[1].split(';')) {
    const [names, mode] = part.split('=');
    if (!mode || !/^n/i.test(mode.trim())) continue;
    for (const n of names.split(',')) native.add(n.trim().toLowerCase().replace(/\.dll$/, ''));
  }
  return dlls.every((d) => native.has(d));
}

/**
 * What a game needs on Steam Deck: { needed, option, saved, ok }.
 * exeDir is the folder that holds the game's .exe (where proxy DLLs go).
 */
function deckLaunch(gamePath, exeDir) {
  if (!isLinux || !gamePath) return null;
  const dlls = proxyDllsIn(exeDir);
  const appId = appIdOf(gamePath);
  const saved = savedLaunchOptions(appId);
  return { needed: dlls, option: launchOptionFor(dlls), saved, ok: optionsCover(saved, dlls), appId };
}

/** Starts a game through Steam (Steam Deck), so it runs in Proton with its launch options. */
function steamRun(appId) {
  if (!appId) return false;
  const url = `steam://rungameid/${appId}`;
  if (isLinux) spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
  else spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  return true;
}

module.exports = {
  isLinux, linuxSteamRoots, libraryOf, appIdOf, protonPrefix, windowsDirs, fromWinPath, toWinPath,
  proxyDllsIn, launchOptionFor, parseVdf, savedLaunchOptions, optionsCover, deckLaunch, steamRun, PROXY_DLLS,
};
