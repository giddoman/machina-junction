'use strict';
const fs = require('fs');
const path = require('path');
const { readJson, writeJson, exists, isDir, rmrf, parseArchiveName, uid, readPackMeta, walk } = require('./util');
const archive = require('./archive');
const steam = require('./steam');

const GAMES = [require('./games/resonance'), require('./games/tactics'), require('./games/rebirth')];

class Manager {
  constructor({ dataDir, tmpDir, onProgress }) {
    this.dataDir = dataDir;
    this.tmpDir = tmpDir;
    this.onProgress = onProgress || (() => {});
    this.file = path.join(dataDir, 'settings.json');
    this.settings = { games: {}, modFolders: [], meta: {}, lastGame: 'ffr', ...readJson(this.file, {}) };
    fs.mkdirSync(tmpDir, { recursive: true });
  }

  save() { writeJson(this.file, this.settings); }
  game(id) {
    const g = GAMES.find((x) => x.id === id);
    if (!g) throw new Error('Unknown game');
    return g;
  }
  gamePath(id) { return (this.settings.games[id] || {}).path || null; }

  ctx() {
    return {
      dataDir: this.dataDir,
      tmpDir: this.tmpDir,
      progress: (text, pct) => this.onProgress({ text, pct }),
      meta: (g, id) => ((this.settings.meta[g] || {})[id]) || {},
      setMeta: (g, id, patch) => {
        this.settings.meta[g] = this.settings.meta[g] || {};
        this.settings.meta[g][id] = { ...(this.settings.meta[g][id] || {}), ...patch };
        this.save();
      },
    };
  }

  async autoDetect(force = false) {
    for (const g of GAMES) {
      const cur = this.gamePath(g.id);
      if (!force && cur && g.detect(cur)) continue;
      const found = await steam.findGame(g);
      if (found) this.settings.games[g.id] = { ...(this.settings.games[g.id] || {}), path: found };
    }
    this.save();
  }

  setGamePath(id, p) {
    const g = this.game(id);
    if (!g.detect(p)) {
      const hint = { ffr: 'the FFRS folder', fft: 'FFT_enhanced.exe', ff7r: 'the End folder' }[id] || 'the game files';
      throw new Error(`That folder doesn't look like ${g.short}. Pick the folder that contains ${hint}.`);
    }
    this.settings.games[id] = { ...(this.settings.games[id] || {}), path: p };
    this.save();
  }

  setLastGame(id) { this.settings.lastGame = id; this.save(); }

  async state() {
    const ctx = this.ctx();
    const games = [];
    for (const g of GAMES) {
      const p = this.gamePath(g.id);
      const found = !!p && g.detect(p);
      let mods = [];
      try { mods = found ? await g.list(p, ctx) : []; } catch (e) { mods = []; }
      for (const m of mods) {
        m.nexusUrl = m.nexusId
          ? `https://www.nexusmods.com/${g.nexusDomain}/mods/${m.nexusId}`
          : `https://www.nexusmods.com/games/${g.nexusDomain}/mods`;
      }
      games.push({
        id: g.id, name: g.name, short: g.short, tab: g.tab || g.id.toUpperCase(), engine: g.engine, launcher: g.launcher,
        loadOrder: !!g.loadOrder,
        path: p, found, categories: g.categories, frameworks: g.frameworks(found ? p : null, ctx),
        mods, modsFolder: found ? g.modsFolder(p) : null,
        deck: found && g.deck ? g.deck(p) : null,
        nexusUrl: `https://www.nexusmods.com/games/${g.nexusDomain}/mods`,
      });
    }
    return { games, lastGame: this.settings.lastGame, modFolders: this.modFolders(games) };
  }

  modFolders(games) {
    const names = new Set();
    const ids = new Set();
    for (const g of games) for (const m of g.mods) { names.add(m.name.toLowerCase()); if (m.nexusId) ids.add(String(m.nexusId)); }
    return this.settings.modFolders.map((dir) => {
      let files = [];
      if (isDir(dir)) {
        try {
          files = fs.readdirSync(dir)
            .filter((f) => archive.isArchive(f))
            .map((f) => {
              const full = path.join(dir, f);
              const info = parseArchiveName(f);
              let size = 0; let mtime = 0;
              try { const st = fs.statSync(full); size = st.size; mtime = st.mtimeMs; } catch { /* ignore */ }
              return { name: info.name, file: f, full, size, mtime, installed: names.has(info.name.toLowerCase()) || (info.nexusId && ids.has(info.nexusId)) };
            })
            .sort((a, b) => b.mtime - a.mtime);
        } catch { files = []; }
      }
      return { path: dir, ok: isDir(dir), files };
    });
  }

  addModFolder(dir) {
    if (!this.settings.modFolders.includes(dir)) this.settings.modFolders.push(dir);
    this.save();
  }

  removeModFolder(dir) {
    this.settings.modFolders = this.settings.modFolders.filter((d) => d !== dir);
    this.save();
  }

  /** Turns dropped paths into extracted folders: [{ root, info }]. */
  async stage(paths) {
    const roots = [];
    const loose = [];
    for (const p of paths) {
      if (isDir(p)) roots.push({ root: p, info: { name: path.basename(p), nexusId: null, version: null } });
      else if (archive.isArchive(p)) {
        const out = path.join(this.tmpDir, 'x-' + uid());
        this.onProgress({ text: `Unpacking ${path.basename(p)}…`, pct: 0.3 });
        await archive.extract(p, out);
        let info = parseArchiveName(p);
        // FFR Modding Tools packs carry their own name, author and version in pack.json.
        const meta = readPackMeta(out);
        if (meta && (archive.isPack(p) || walk(out).some((f) => /\.utoc$/i.test(f)))) {
          info = { ...info, name: meta.name || info.name, version: meta.version || info.version, author: meta.author || null };
        }
        if (archive.isPack(p)) info = { ...info, pack: true };
        roots.push({ root: out, info });
      } else if (exists(p)) loose.push(p);
    }
    if (loose.length) {
      const out = path.join(this.tmpDir, 'loose-' + uid());
      fs.mkdirSync(out, { recursive: true });
      for (const f of loose) fs.copyFileSync(f, path.join(out, path.basename(f)));
      const first = path.basename(loose[0]).replace(/\.[^.]+$/, '');
      roots.push({ root: out, info: { name: first, nexusId: null, version: null } });
    }
    return roots;
  }

  async install(gameId, paths) {
    const g = this.game(gameId);
    const p = this.gamePath(gameId);
    if (!p || !g.detect(p)) throw new Error(`Set the ${g.short} game folder first.`);
    if (gameId !== 'ffr' && paths.some((f) => archive.isPack(f))) throw new Error('.ffrspack files are FF: Resonance mod packs. Choose FF: Resonance on the left, then drop the pack again.');
    try {
      const roots = await this.stage(paths);
      if (!roots.length) throw new Error('Nothing to install there.');
      this.onProgress({ text: 'Installing…', pct: 0.7 });
      const added = await g.installRoots(p, roots, this.ctx());
      this.onProgress({ text: 'Done', pct: 1 });
      return added;
    } finally {
      this.cleanTmp();
    }
  }

  async setupFramework(gameId) {
    const g = this.game(gameId);
    try { await g.setupFramework(this.gamePath(gameId), this.ctx()); } finally { this.cleanTmp(); }
  }

  async toggle(gameId, modId, on) { await this.game(gameId).toggle(this.gamePath(gameId), modId, on, this.ctx()); }
  async reorder(gameId, ids) {
    const g = this.game(gameId);
    if (!g.reorder) throw new Error(`${g.short} doesn't use a load order here.`);
    await g.reorder(this.gamePath(gameId), ids, this.ctx());
  }

  async uninstall(gameId, modId) { await this.game(gameId).uninstall(this.gamePath(gameId), modId, this.ctx()); }
  async edit(gameId, modId, patch) { await this.game(gameId).edit(this.gamePath(gameId), modId, patch, this.ctx()); }
  launch(gameId) {
    const p = this.gamePath(gameId);
    if (!p) throw new Error('Set the game folder first.');
    this.game(gameId).launch(p);
  }

  cleanTmp() {
    try { for (const f of fs.readdirSync(this.tmpDir)) rmrf(path.join(this.tmpDir, f)); } catch { /* ignore */ }
  }
}

module.exports = { Manager, GAMES };
