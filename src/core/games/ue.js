'use strict';
/**
 * Shared logic for Unreal Engine games (FF: Resonance, FF7 Rebirth).
 * makeUnrealGame(cfg) returns a game adapter. Mod types:
 *   pak     .pak/.utoc/.ucas            → <root>\Content\Paks\~mods   (load-ordered)
 *   script  UE4SS Lua/C++ mods           → <root>\Binaries\Win64\ue4ss\Mods\<name>
 *   dll     .dll/.asi + their configs    → <root>\Binaries\Win64
 *   ini     Engine.ini tweaks            → merged into the game's Engine.ini
 *   dress   Dress Code mods (Rebirth)    → <root>\Mods
 *   fw      frameworks (UE4SS / FFVIIHook)
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { exists, walk, findAuthor } = require('../util');
const { StagedLibrary } = require('../staged');
const net = require('../net');
const archive = require('../archive');
const { emptyPak } = require('../pak');
const platform = require('../platform');

const README = /\.(png|jpe?g|webp|gif|md|url|txt|pdf|html?)$/i;

function makeUnrealGame(cfg) {
  const R = cfg.root; // e.g. 'FFRS' or 'End'
  // Engine.ini lives in the user's folders; on Steam Deck inside the game's Proton folder (null until it has run once).
  const iniFor = (gamePath) => (gamePath ? cfg.iniPath(gamePath) : null);
  const exeDir = (gamePath) => path.join(gamePath, R, 'Binaries', 'Win64');
  const WIN64 = `${R}/Binaries/Win64`;
  const PAKS = `${R}/Content/Paks/~mods`;
  const LOGIC = `${R}/Content/Paks/LogicMods`;
  const UE4SS_MODS = `${WIN64}/ue4ss/Mods`;
  const DRESS = `${R}/Mods`;
  const lib = (ctx) => new StagedLibrary(ctx.dataDir, cfg.id);

  function ue4ssInstalled(gamePath) {
    const w = path.join(gamePath, ...WIN64.split('/'));
    return exists(path.join(w, 'ue4ss')) && (exists(path.join(w, 'dwmapi.dll')) || exists(path.join(w, 'xinput1_3.dll')));
  }

  function hookMod(ctx) {
    return cfg.hook ? lib(ctx).load().mods.find((m) => m.category === 'fw') : null;
  }

  /** Works out where every file in an extracted mod should go. */
  function classify(root, name) {
    const files = walk(root);
    const lower = files.map((f) => f.toLowerCase());
    const mapping = [];
    const used = new Set();
    const take = (i, dest) => { mapping.push({ src: path.join(root, files[i]), dest }); used.add(i); };

    // UE4SS itself.
    if (cfg.ue4ss) {
      const hasCore = lower.some((f) => /(^|\/)ue4ss\.dll$/.test(f));
      const proxy = lower.findIndex((f) => /(^|\/)(dwmapi|xinput1_3)\.dll$/.test(f));
      if (hasCore && proxy >= 0) {
        const base = path.posix.dirname(files[proxy]);
        files.forEach((f, i) => {
          if (base === '.' || f.startsWith(base + '/')) take(i, `${WIN64}/${base === '.' ? f : f.slice(base.length + 1)}`);
        });
        return { category: 'fw', mapping, iniSrc: null, framework: 'ue4ss' };
      }
    }

    // A hook framework (FFVIIHook): recognised by its name; its files go next to the exe.
    if (cfg.hook && (cfg.hook.match.test(name) || lower.some((f) => cfg.hook.match.test(path.posix.basename(f))))) {
      const dll = lower.findIndex((f) => /\.(dll|asi)$/.test(f));
      const base = dll >= 0 ? path.posix.dirname(files[dll]) : '.';
      files.forEach((f, i) => {
        if (README.test(f) && !/\.txt$/i.test(f)) return;
        if (base === '.' || f.startsWith(base + '/')) take(i, `${WIN64}/${base === '.' ? f : f.slice(base.length + 1)}`);
      });
      return { category: 'fw', mapping, iniSrc: null, framework: 'hook' };
    }

    // 1) Files that already mirror the game's folder layout.
    const rootLower = R.toLowerCase();
    files.forEach((f, i) => {
      const s = f.split('/'); const l = s.map((x) => x.toLowerCase());
      let dest = null;
      const iR = l.findIndex((x, k) => x === rootLower && ['content', 'binaries', 'mods'].includes(l[k + 1]));
      const iC = l.findIndex((x, k) => x === 'content' && l[k + 1] === 'paks');
      const iB = l.findIndex((x, k) => x === 'binaries' && l[k + 1] === 'win64');
      const iU = l.findIndex((x, k) => x === 'ue4ss' && l[k + 1] === 'mods');
      if (iR >= 0) dest = R + '/' + s.slice(iR + 1).join('/');
      else if (iC >= 0) dest = `${R}/` + s.slice(iC).join('/');
      else if (iB >= 0) dest = `${R}/` + s.slice(iB).join('/');
      else if (cfg.ue4ss && iU >= 0) dest = `${UE4SS_MODS}/` + s.slice(iU + 2).join('/');
      if (dest) take(i, dest);
    });

    // 2) Dress Code mods (FF7 Rebirth): a top "Mods" folder, or a name that says Dress Code.
    if (cfg.dress) {
      const isDress = /dress\s*code/i.test(name);
      lower.forEach((f, i) => {
        if (used.has(i) || /\.(pak|utoc|ucas|sig)$/.test(f) || (README.test(f) && !f.includes('/'))) return;
        const m = f.match(/^(?:.*\/)?mods\/(.+)$/);
        if (m) take(i, `${DRESS}/${files[i].slice(f.length - m[1].length)}`);
        else if (isDress) take(i, `${DRESS}/${files[i]}`);
      });
    }

    // 3) UE4SS script mods: a folder holding Scripts/*.lua, dlls/main.dll or enabled.txt.
    if (cfg.ue4ss) {
      const roots = new Set();
      lower.forEach((f, i) => {
        if (used.has(i)) return;
        const m = f.match(/^(?:(.*)\/)?scripts\/[^/]+\.lua$/) || f.match(/^(?:(.*)\/)?dlls\/main\.dll$/) || f.match(/^(?:(.*)\/)?enabled\.txt$/);
        if (m) roots.add(files[i].slice(0, (m[1] || '').length));
      });
      const safeName = name.replace(/[<>:"/\\|?*]+/g, '').trim() || 'Mod';
      for (const r of [...roots].sort((a, b) => b.length - a.length)) {
        const folder = r ? path.posix.basename(r) : safeName;
        files.forEach((f, i) => {
          if (used.has(i) || !(r === '' || f.startsWith(r + '/'))) return;
          const rel = r === '' ? f : f.slice(r.length + 1);
          if (/\.(png|jpe?g|webp|gif|md|url)$/i.test(rel) && !rel.includes('/')) return;
          take(i, `${UE4SS_MODS}/${folder}/${rel}`);
        });
      }
      const depth = UE4SS_MODS.split('/').length;
      const scriptFolders = new Set(mapping.filter((m) => m.dest.startsWith(UE4SS_MODS + '/')).map((m) => m.dest.split('/')[depth]));
      for (const folder of scriptFolders) {
        if (!mapping.some((m) => m.dest.toLowerCase() === `${UE4SS_MODS}/${folder}/enabled.txt`.toLowerCase())) {
          mapping.push({ src: null, dest: `${UE4SS_MODS}/${folder}/enabled.txt`, generated: '' });
        }
      }
    }

    // 4) Loose paks (LogicMods paks keep their folder).
    lower.forEach((f, i) => {
      if (used.has(i) || !/\.(pak|utoc|ucas|sig)$/.test(f)) return;
      take(i, (/(^|\/)logicmods\//.test(f) ? LOGIC : PAKS) + '/' + path.posix.basename(files[i]));
    });

    // 4b) UE5 IoStore: a .utoc/.ucas pair is only mounted when a .pak with the same name sits
    //     beside it. Some packs (e.g. .ffrspack) leave it out, so add an empty one.
    if (cfg.ioStore) {
      const dests = new Set(mapping.map((m) => m.dest.toLowerCase()));
      for (const m of [...mapping]) {
        if (!/\.utoc$/i.test(m.dest)) continue;
        const pak = m.dest.replace(/\.utoc$/i, '.pak');
        if (!dests.has(pak.toLowerCase())) { mapping.push({ src: null, dest: pak, generated: emptyPak() }); dests.add(pak.toLowerCase()); }
      }
    }

    // 5) Engine.ini tweak.
    let iniSrc = null;
    lower.forEach((f, i) => {
      if (!used.has(i) && path.posix.basename(f) === 'engine.ini') { iniSrc = path.join(root, files[i]); used.add(i); }
    });

    // 6) DLL / ASI mods plus their config files, next to the game exe.
    const dllDirs = new Set();
    lower.forEach((f, i) => { if (!used.has(i) && /\.(dll|asi)$/.test(f)) dllDirs.add(path.posix.dirname(files[i])); });
    for (const d of dllDirs) {
      files.forEach((f, i) => {
        if (used.has(i)) return;
        if (!(d === '.' || f.startsWith(d + '/')) || !/\.(dll|asi|ini|toml|json|cfg|yaml|yml|fx|fxh)$/i.test(f)) return;
        take(i, `${WIN64}/${d === '.' ? f : f.slice(d.length + 1)}`);
      });
    }

    const has = (pre) => mapping.some((m) => m.dest.startsWith(pre));
    const category = has(DRESS + '/') ? 'dress'
      : has(UE4SS_MODS) ? 'script'
        : has(`${R}/Content/Paks`) ? 'pak'
          : mapping.some((m) => /\.(dll|asi)$/i.test(m.dest)) ? 'dll'
            : iniSrc ? 'ini' : null;
    return { category, mapping, iniSrc, framework: null };
  }

  function materialize(mapping, tmpDir) {
    return mapping.map((m) => {
      if (m.src) return m;
      const p = path.join(tmpDir, '__generated', m.dest);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, m.generated || '');
      return { src: p, dest: m.dest };
    });
  }

  function essentialText(m, mods) {
    if (m.category !== 'fw') return null;
    if (m.framework === 'hook' || (cfg.hook && !cfg.ue4ss)) {
      const iniOn = mods.some((x) => x.enabled && x.category === 'ini');
      return `Engine.ini tweaks need ${cfg.hook.name}.${iniOn ? ' With it off, your Engine.ini tweaks won\'t apply.' : ''}`;
    }
    const scriptOn = mods.some((x) => x.enabled && x.category === 'script');
    return `Script mods need UE4SS.${scriptOn ? ' With it off, your script mods won\'t run.' : ''}`;
  }

  return {
    id: cfg.id,
    name: cfg.name,
    short: cfg.short,
    tab: cfg.tab,
    engine: cfg.engine,
    launcher: cfg.launcher,
    nexusDomain: cfg.nexusDomain,
    folderHints: cfg.folderHints,
    categories: cfg.categories,
    loadOrder: true,
    classify,
    detect: cfg.detect,

    frameworks(gamePath, ctx) {
      const out = [];
      if (cfg.ue4ss) {
        const ok = !!gamePath && ue4ssInstalled(gamePath);
        out.push({ id: 'ue4ss', name: 'UE4SS (experimental)', ok, auto: true, detail: ok ? 'Installed next to the game' : 'Needed for script mods. One click installs it from GitHub.' });
      }
      if (cfg.hook) {
        const h = ctx ? hookMod(ctx) : null;
        const ok = !!(h && h.enabled);
        out.push({ id: 'hook', name: cfg.hook.name, ok, auto: false, url: cfg.hook.url, optional: true,
          detail: ok ? 'Installed' : `Only needed for Engine.ini tweaks. Download it from Nexus, then drop the file onto this window.` });
      }
      return out;
    },

    async setupFramework(gamePath, ctx) {
      if (!cfg.ue4ss) throw new Error(`Download ${cfg.hook.name} from Nexus, then drop it onto this window.`);
      ctx.progress('Finding the latest UE4SS build…', 0.05);
      const re = /^UE4SS[_-]v?\d.*\.zip$/i; // e.g. UE4SS_v3.0.1-394-g437a8ff.zip (zDEV- is the developer build)
      let a;
      try { a = await net.githubAsset('UE4SS-RE/RE-UE4SS', re, 'experimental-latest'); } catch (e) {
        a = await net.githubAsset('UE4SS-RE/RE-UE4SS', re, 'latest');
      }
      const zip = path.join(ctx.tmpDir, a.name);
      await net.download(a.url, zip, (p) => ctx.progress(`Downloading ${a.name}…`, 0.05 + p * 0.8));
      ctx.progress('Installing UE4SS…', 0.9);
      const out = path.join(ctx.tmpDir, 'ue4ss-' + Date.now());
      await archive.extract(zip, out);
      await this.installRoots(gamePath, [{ root: out, info: { name: 'UE4SS (experimental)', version: a.version } }], ctx, { enable: true });
      ctx.progress('UE4SS installed', 1);
    },

    async list(gamePath, ctx) {
      const L = lib(ctx);
      const mods = L.load().mods;
      return mods.map((m) => ({
        id: m.id, name: m.name, author: m.author, version: m.version, category: m.category,
        enabled: !!m.enabled, locked: false, essential: essentialText(m, mods),
        nexusId: m.nexusId, order: m.order, hasPak: m.files.some((f) => L.isOrdered(f)),
        dest: m.category === 'ini' ? (platform.isLinux ? (iniFor(gamePath) || cfg.iniLabel) : cfg.iniLabel) : (m.files[0] ? path.join(gamePath || '', path.dirname(m.files[0])) : ''),
        folder: L.modDir(m.id),
      }));
    },

    async installRoots(gamePath, roots, ctx, opts = {}) {
      const L = lib(ctx);
      const added = [];
      for (const r of roots) {
        let { info } = r;
        const c = classify(r.root, info.name);
        if (c.framework === 'ue4ss') {
          const v = (info.name.match(/v\d[\w.]*/i) || [])[0];
          info = { ...info, name: 'UE4SS (experimental)', version: info.version || (v ? v.replace(/^v/i, '') : null), author: 'UE4SS team' };
        }
        if (c.framework === 'hook') info = { ...info, author: info.author || cfg.hook.author };
        if (!c.category && info.pack) throw new Error(`"${info.name}" has no ready-to-use game files. Packs that only hold data-table edits are built by FFR Modding Tools, so install this one there.`);
        if (!c.category) throw new Error(`"${info.name}" doesn't contain any files ${cfg.short} can use.`);
        const existing = L.load().mods.find((m) => (info.nexusId && m.nexusId === info.nexusId) || m.name === info.name || (c.framework && m.category === 'fw'));
        if (existing && existing.enabled) L.undeploy(gamePath, existing.id, iniFor(gamePath));
        const entry = L.add({
          name: info.name, version: info.version, nexusId: info.nexusId, category: c.category,
          mapping: materialize(c.mapping, ctx.tmpDir), iniSrc: c.iniSrc, replaceId: existing && existing.id,
          author: (existing && existing.author) || info.author || findAuthor(r.root), framework: c.framework,
        });
        if (opts.enable !== false) L.deploy(gamePath, entry.id, iniFor(gamePath));
        added.push(entry.name);
      }
      return added;
    },

    async toggle(gamePath, id, on, ctx) {
      const L = lib(ctx);
      if (on) {
        const mod = L.load().mods.find((m) => m.id === id);
        if (mod && mod.category === 'script' && !ue4ssInstalled(gamePath)) throw new Error('This is a UE4SS script mod. Install UE4SS first (Frameworks).');
        L.deploy(gamePath, id, iniFor(gamePath));
      } else {
        L.undeploy(gamePath, id, iniFor(gamePath));
      }
    },

    async reorder(gamePath, ids, ctx) { lib(ctx).reorder(gamePath, ids, iniFor(gamePath)); },
    async uninstall(gamePath, id, ctx) { lib(ctx).remove(gamePath, id, iniFor(gamePath)); },
    async edit(gamePath, id, patch, ctx) { lib(ctx).update(id, patch); },

    launch(gamePath) {
      if (platform.isLinux) {
        // Steam Deck: the game has to run through Steam/Proton (with its launch options).
        if (platform.steamRun(cfg.steamAppId || platform.appIdOf(gamePath))) return;
        throw new Error(`Couldn't find ${cfg.short} in your Steam library. Start it from Steam instead.`);
      }
      const exe = cfg.findExe(gamePath);
      if (exe) { spawn(exe, [], { cwd: path.dirname(exe), detached: true, stdio: 'ignore' }).unref(); return; }
      if (cfg.steamAppId && process.platform === 'win32') {
        spawn('cmd', ['/c', 'start', '', `steam://rungameid/${cfg.steamAppId}`], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
        return;
      }
      throw new Error(`Couldn't find the ${cfg.short} exe in the game folder.`);
    },

    modsFolder(gamePath) { return path.join(gamePath, R, 'Content', 'Paks'); },

    /** Steam Deck only: the launch option this game needs for DLL-based mods. */
    deck(gamePath) { return platform.deckLaunch(gamePath, exeDir(gamePath)); },
  };
}

module.exports = { makeUnrealGame };
