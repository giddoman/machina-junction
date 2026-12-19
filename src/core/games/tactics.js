'use strict';
/**
 * FINAL FANTASY TACTICS - The Ivalice Chronicles.
 * Mods are Reloaded-II mods (a folder with ModConfig.json) that need Nenkai's
 * FFT Mod Loader. Machina Junction drives Reloaded-II in the background: it
 * reuses an existing Reloaded-II install if there is one, otherwise downloads
 * the official release, then edits Reloaded's own config files.
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { readJson, writeJson, exists, isDir, walk, copyDir, rmrf, roamingAppData, localAppData, findAuthor } = require('../util');
const net = require('../net');
const archive = require('../archive');
const platform = require('../platform');

// Reloaded-II's own Linux guide (Steam Deck): it is installed inside the game's Proton folder with Protontricks.
const LINUX_GUIDE = 'https://reloaded-project.github.io/Reloaded-II/LinuxSetupGuideNew';

const LOADER_ID = 'fftivc.utility.modloader';
const EXES = ['FFT_enhanced.exe', 'FFT_classic.exe'];
const APP_IDS = EXES.map((e) => e.toLowerCase());

const categories = [
  { id: 'fw', label: 'Frameworks' },
  { id: 'code', label: 'Code Mods' },
  { id: 'file', label: 'File Mods' },
];

function loaderConfigPath(gamePath) {
  if (platform.isLinux) {
    // Steam Deck: Reloaded-II runs inside FFT's Proton folder, so its settings live there too.
    const w = gamePath ? platform.windowsDirs(gamePath) : null;
    return w ? path.join(w.roaming, 'Reloaded-Mod-Loader-II', 'ReloadedII.json') : null;
  }
  return path.join(roamingAppData(), 'Reloaded-Mod-Loader-II', 'ReloadedII.json');
}

function ownReloadedDir() {
  return path.join(localAppData(), 'MachinaJunction', 'Reloaded-II');
}

/** Where Reloaded-II lives and where it keeps apps & mods, or null if not installed. */
function reloaded(gamePath) {
  const file = loaderConfigPath(gamePath);
  if (!file) return null;
  const cfg = readJson(file, null);
  // On Steam Deck the paths in Reloaded's settings are Windows paths inside Proton (Z:\home\deck\…).
  const pfx = platform.isLinux ? platform.protonPrefix(gamePath) : null;
  const local = (p) => (platform.isLinux ? platform.fromWinPath(p, pfx) : p);
  let launcher = cfg && cfg.LauncherPath && exists(local(cfg.LauncherPath)) ? local(cfg.LauncherPath) : null;
  const own = path.join(ownReloadedDir(), 'Reloaded-II.exe');
  if (!launcher && !platform.isLinux && exists(own)) launcher = own;
  if (!launcher) return null;
  const dir = path.dirname(launcher);
  const portable = exists(path.join(dir, 'portable.txt')) || (cfg && cfg.UsePortableMode);
  const resolve = (p, def) => (portable || !p ? path.join(dir, def) : (/^[a-z]:[\\/]/i.test(p) || path.isAbsolute(p) ? local(p) : path.join(dir, p)));
  return {
    launcher,
    apps: resolve(cfg && cfg.ApplicationConfigDirectory, 'Apps'),
    mods: resolve(cfg && cfg.ModConfigDirectory, 'Mods'),
    own: !platform.isLinux && path.normalize(dir) === path.normalize(ownReloadedDir()),
  };
}

function appConfigPath(r, appId) { return path.join(r.apps, appId, 'AppConfig.json'); }

function ensureApps(r, gamePath) {
  EXES.forEach((exe, i) => {
    const exePath = path.join(gamePath, exe);
    if (!exists(exePath)) return;
    const file = appConfigPath(r, APP_IDS[i]);
    const cur = readJson(file, null);
    // Reloaded-II runs inside Proton on Steam Deck, so it needs the Windows form of the path.
    const loc = platform.toWinPath(exePath);
    if (cur && cur.AppLocation && cur.AppLocation.toLowerCase().replace(/\//g, '\\') === loc.toLowerCase().replace(/\//g, '\\')) return;
    writeJson(file, {
      AppId: APP_IDS[i],
      AppName: `FINAL FANTASY TACTICS - The Ivalice Chronicles (${i === 0 ? 'Enhanced' : 'Classic'})`,
      AppLocation: loc,
      AppArguments: (cur && cur.AppArguments) || '',
      AppIcon: 'Icon.png',
      AutoInject: false,
      EnabledMods: (cur && cur.EnabledMods) || [],
      SortedMods: (cur && cur.SortedMods) || [],
      PreserveDisabledModOrder: true,
      WorkingDirectory: platform.toWinPath(gamePath),
      PluginData: (cur && cur.PluginData) || {},
      DontInject: false,
      IsMsStore: false,
    });
  });
}

function readMods(r) {
  const out = [];
  if (!r || !isDir(r.mods)) return out;
  for (const d of fs.readdirSync(r.mods)) {
    const dir = path.join(r.mods, d);
    const cfg = readJson(path.join(dir, 'ModConfig.json'), null);
    if (!cfg || !cfg.ModId) continue;
    const supported = (cfg.SupportedAppId || []).map((s) => String(s).toLowerCase());
    if (cfg.ModId !== LOADER_ID && !cfg.IsUniversalMod && !supported.some((s) => APP_IDS.includes(s))) continue;
    out.push({ dir, cfg });
  }
  return out;
}

function enabledSet(r) {
  const cfg = readJson(appConfigPath(r, APP_IDS[0]), null);
  return new Set((cfg && cfg.EnabledMods) || []);
}

/** Applies fn(enabledArray) to every registered FFT app config. */
function editEnabled(r, fn) {
  for (const id of APP_IDS) {
    const file = appConfigPath(r, id);
    const cfg = readJson(file, null);
    if (!cfg) continue;
    const set = new Set(cfg.EnabledMods || []);
    fn(set);
    cfg.EnabledMods = [...set];
    const sorted = (cfg.SortedMods || []).filter(Boolean);
    for (const m of set) if (!sorted.includes(m)) sorted.push(m);
    cfg.SortedMods = sorted;
    writeJson(file, cfg);
  }
}

function categoryOf(cfg, dir) {
  if (cfg.ModId === LOADER_ID || cfg.IsLibrary) return 'fw';
  if (cfg.ModDll || cfg.ModR2RManagedDll64 || cfg.ModNativeDll64) return 'code';
  try { if (walk(dir).some((f) => /\.dll$/i.test(f))) return 'code'; } catch { /* unreadable */ }
  return 'file';
}

function cleanAuthor(a) {
  return a && a !== 'Someone' ? a : null;
}

module.exports = {
  id: 'fft',
  name: 'FINAL FANTASY TACTICS - The Ivalice Chronicles',
  short: 'FFT: Ivalice Chronicles',
  tab: 'FFT',
  engine: 'Reloaded-II · FFT Mod Loader',
  get launcher() { return platform.isLinux ? 'Steam' : 'Reloaded-II'; },
  nexusDomain: 'finalfantasytacticstheivalicechronicles',
  folderHints: ['FINAL FANTASY TACTICS - The Ivalice Chronicles', 'FINAL FANTASY TACTICS'],
  categories,
  LOADER_ID,
  reloaded,

  detect(dir) {
    return !!dir && exists(path.join(dir, 'FFT_enhanced.exe'));
  },

  frameworks(gamePath) {
    const r = reloaded(gamePath);
    if (platform.isLinux && !r) {
      return [
        { id: 'reloaded', name: 'Reloaded-II', ok: false, auto: false, url: LINUX_GUIDE, deckSetup: true,
          detail: "On Steam Deck, Reloaded-II has to be installed inside the game's Proton folder with Protontricks. Follow Reloaded-II's Linux guide, then come back and press Install what's missing." },
        { id: 'loader', name: 'FFT Mod Loader by Nenkai', ok: false, detail: 'Every FFT mod needs it. One click downloads it from GitHub.' },
      ];
    }
    const loader = r && readMods(r).some((m) => m.cfg.ModId === LOADER_ID);
    return [
      { id: 'reloaded', name: 'Reloaded-II', ok: !!r, detail: r ? (r.own ? 'Installed by Machina Junction' : 'Using your existing Reloaded-II') : 'Runs FFT mods in the background. One click downloads the official release.' },
      { id: 'loader', name: 'FFT Mod Loader by Nenkai', ok: !!loader, detail: loader ? 'Installed' : 'Every FFT mod needs it. One click downloads it from GitHub.' },
    ];
  },

  async setupFramework(gamePath, ctx) {
    let r = reloaded(gamePath);
    if (!r && platform.isLinux) {
      throw new Error(platform.protonPrefix(gamePath)
        ? "Reloaded-II isn't installed in FFT's Proton folder yet. Install it with Protontricks (Reloaded-II's Linux guide), then try again."
        : 'Start FFT once through Steam so Proton creates its folders, then install Reloaded-II with Protontricks.');
    }
    if (!r) {
      ctx.progress('Downloading Reloaded-II…', 0.02);
      const zip = path.join(ctx.tmpDir, 'Reloaded-II-Release.zip');
      await net.download('https://github.com/Reloaded-Project/Reloaded-II/releases/latest/download/Release.zip', zip,
        (p) => ctx.progress('Downloading Reloaded-II…', 0.02 + p * 0.45));
      ctx.progress('Unpacking Reloaded-II…', 0.5);
      const dir = ownReloadedDir();
      await archive.extract(zip, dir);
      if (!exists(loaderConfigPath(gamePath))) {
        writeJson(loaderConfigPath(gamePath), {
          LauncherPath: path.join(dir, 'Reloaded-II.exe'),
          ApplicationConfigDirectory: path.join(dir, 'Apps'),
          ModConfigDirectory: path.join(dir, 'Mods'),
          PluginConfigDirectory: path.join(dir, 'Plugins'),
          MiscConfigDirectory: path.join(dir, 'User', 'Misc'),
          ModUserConfigDirectory: path.join(dir, 'User', 'Mods'),
          FirstLaunch: false,
        });
      }
      r = reloaded(gamePath);
      if (!r) throw new Error('Reloaded-II was downloaded but Reloaded-II.exe is missing from the release.');
    }
    fs.mkdirSync(r.mods, { recursive: true });
    if (gamePath) ensureApps(r, gamePath);
    if (!readMods(r).some((m) => m.cfg.ModId === LOADER_ID)) {
      ctx.progress('Finding the FFT Mod Loader…', 0.6);
      const a = await net.githubAsset('Nenkai/fftivc.utility.modloader', /\.(7z|zip)$/i);
      const file = path.join(ctx.tmpDir, a.name);
      await net.download(a.url, file, (p) => ctx.progress('Downloading the FFT Mod Loader…', 0.6 + p * 0.3));
      const out = path.join(ctx.tmpDir, 'loader-' + Date.now());
      await archive.extract(file, out);
      await this.installRoots(gamePath, [{ root: out, info: { name: 'FFT Mod Loader' } }], ctx);
    }
    if (gamePath) editEnabled(r, (s) => s.add(LOADER_ID));
    ctx.progress('Ready', 1);
  },

  async list(gamePath, ctx) {
    const r = reloaded(gamePath);
    if (!r) return [];
    const on = enabledSet(r);
    const mods = readMods(r);
    const anyOn = mods.some((m) => m.cfg.ModId !== LOADER_ID && on.has(m.cfg.ModId));
    const installed = new Set(mods.map((m) => m.cfg.ModId));
    return mods.map(({ dir, cfg }) => {
      const meta = ctx.meta('fft', cfg.ModId);
      return {
        id: cfg.ModId,
        name: meta.name || cfg.ModName || cfg.ModId,
        author: meta.author || cleanAuthor(cfg.ModAuthor),
        version: cfg.ModVersion || null,
        description: cfg.ModDescription || '',
        category: categoryOf(cfg, dir),
        enabled: on.has(cfg.ModId),
        locked: false,
        essential: cfg.ModId === LOADER_ID ? (anyOn ? 'Every other FFT mod needs the FFT Mod Loader. With it off, your other mods won\'t load.' : 'Every other FFT mod needs the FFT Mod Loader.') : null,
        missing: (cfg.ModDependencies || []).filter((d) => !installed.has(d)),
        nexusId: meta.nexusId || null,
        dest: dir,
        folder: dir,
      };
    });
  },

  async installRoots(gamePath, roots, ctx, opts = {}) {
    const r = reloaded(gamePath);
    if (!r) throw new Error('Set up Reloaded-II first (Frameworks) — FFT mods run through it.');
    fs.mkdirSync(r.mods, { recursive: true });
    const added = [];
    for (const { root, info } of roots) {
      const configs = walk(root).filter((f) => /(^|\/)ModConfig\.json$/i.test(f));
      if (!configs.length) throw new Error(`"${info.name}" isn't a Reloaded-II mod (no ModConfig.json inside).`);
      for (const c of configs) {
        const srcDir = path.join(root, path.dirname(c));
        const cfg = readJson(path.join(root, c), null);
        if (!cfg || !cfg.ModId) continue;
        // Replace an older copy of the same mod wherever it lives.
        for (const m of readMods(r)) if (m.cfg.ModId === cfg.ModId) rmrf(m.dir);
        const folderName = path.dirname(c) === '.' ? cfg.ModId : path.basename(srcDir);
        const dest = path.join(r.mods, folderName.replace(/[<>:"/\\|?*]+/g, '_'));
        rmrf(dest);
        copyDir(srcDir, dest);
        const supported = (cfg.SupportedAppId || []).map((s) => String(s).toLowerCase());
        if (cfg.ModId !== LOADER_ID && !cfg.IsUniversalMod && !supported.some((s) => APP_IDS.includes(s))) {
          cfg.SupportedAppId = [...(cfg.SupportedAppId || []), ...APP_IDS];
          writeJson(path.join(dest, 'ModConfig.json'), cfg);
        }
        const guessed = cleanAuthor(cfg.ModAuthor) ? null : (info.author || findAuthor(srcDir));
        if (info.nexusId || guessed) ctx.setMeta('fft', cfg.ModId, { nexusId: info.nexusId, ...(guessed ? { author: guessed } : {}) });
        if (opts.enable !== false && gamePath) {
          ensureApps(r, gamePath);
          await this.toggle(gamePath, cfg.ModId, true, ctx);
        }
        added.push(cfg.ModName || cfg.ModId);
      }
    }
    return added;
  },

  async toggle(gamePath, id, on, ctx) {
    const r = reloaded(gamePath);
    if (!r) throw new Error('Reloaded-II isn\'t set up yet.');
    ensureApps(r, gamePath);
    const mods = readMods(r);
    const byId = new Map(mods.map((m) => [m.cfg.ModId, m.cfg]));
    editEnabled(r, (set) => {
      if (on) {
        // Turn on the mod and everything it depends on.
        const stack = [id];
        while (stack.length) {
          const cur = stack.pop();
          if (set.has(cur) && cur !== id) continue;
          set.add(cur);
          const cfg = byId.get(cur);
          for (const d of (cfg && cfg.ModDependencies) || []) if (byId.has(d) && !set.has(d)) stack.push(d);
        }
      } else {
        set.delete(id); // the UI warns first when this is the FFT Mod Loader
      }
    });
  },

  async uninstall(gamePath, id, ctx) {
    const r = reloaded(gamePath);
    if (!r) return;
    for (const m of readMods(r)) if (m.cfg.ModId === id) rmrf(m.dir);
    editEnabled(r, (s) => s.delete(id));
    for (const appId of APP_IDS) {
      const f = appConfigPath(r, appId);
      const cfg = readJson(f, null);
      if (cfg) { cfg.SortedMods = (cfg.SortedMods || []).filter((x) => x !== id); writeJson(f, cfg); }
    }
  },

  async edit(gamePath, id, patch, ctx) { ctx.setMeta('fft', id, patch); },

  launch(gamePath) {
    const r = reloaded(gamePath);
    if (!r) throw new Error('Reloaded-II isn\'t set up yet (Frameworks).');
    ensureApps(r, gamePath);
    if (platform.isLinux) {
      // Steam Deck: Reloaded-II's ASI Loader (deployed once from Reloaded's Advanced Tools) loads the mods
      // when Steam starts the game.
      if (platform.steamRun(platform.appIdOf(gamePath))) return;
      throw new Error("Couldn't find FFT in your Steam library. Start it from Steam instead.");
    }
    spawn(r.launcher, ['--launch', path.join(gamePath, 'FFT_enhanced.exe')], { cwd: path.dirname(r.launcher), detached: true, stdio: 'ignore' }).unref();
  },

  modsFolder(gamePath) { const r = reloaded(gamePath); return r ? r.mods : null; },

  /** Steam Deck only: the launch option for Reloaded's ASI Loader. */
  deck(gamePath) { return platform.deckLaunch(gamePath, gamePath); },
};
