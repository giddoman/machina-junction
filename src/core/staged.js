'use strict';
/**
 * A per-game mod library for games where mods are plain files copied into the
 * game folder (Unreal Engine games like Resonance). Every mod's files are kept in
 * the library; turning a mod on copies them into the game, turning it off removes
 * exactly what was copied and restores anything that was overwritten.
 */
const fs = require('fs');
const path = require('path');
const { readJson, writeJson, exists, copyFile, rmrf, uid, slug } = require('./util');

const INI_BEGIN = (id) => `; >>> Machina Junction: ${id}`;
const INI_END = (id) => `; <<< Machina Junction: ${id}`;

class StagedLibrary {
  constructor(dataDir, gameId) {
    this.root = path.join(dataDir, 'library', gameId);
    this.indexFile = path.join(this.root, 'mods.json');
  }

  load() {
    const data = readJson(this.indexFile, { mods: [] });
    // Older libraries had no load order: number mods in install order.
    let next = Math.max(0, ...data.mods.map((m) => m.order || 0)) + 1;
    for (const m of data.mods) if (!m.order) m.order = next++;
    return data;
  }

  /** Pak files directly in ~mods are load-ordered via a numeric filename prefix. */
  isOrdered(rel) { return /\/content\/paks\/~mods\/[^/]+\.(pak|utoc|ucas|sig)$/i.test('/' + rel); }

  targetFor(rel, mod) {
    if (!this.isOrdered(rel)) return rel;
    const dir = path.posix.dirname(rel);
    return `${dir}/${String(mod.order).padStart(3, '0')}_${path.posix.basename(rel)}`;
  }
  save(data) { writeJson(this.indexFile, data); }
  modDir(id) { return path.join(this.root, id); }

  /** mapping: [{ src: absolute path, dest: path relative to game root }] */
  add({ name, author, version, nexusId, category, mapping, iniSrc, replaceId, framework }) {
    const data = this.load();
    const id = replaceId || `${slug(name)}-${uid()}`;
    const dir = this.modDir(id);
    rmrf(path.join(dir, 'payload'));
    for (const m of mapping) copyFile(m.src, path.join(dir, 'payload', m.dest));
    if (iniSrc) copyFile(iniSrc, path.join(dir, 'Engine.ini'));
    const entry = {
      id, name, author: author || null, version: version || null, nexusId: nexusId || null, category,
      files: mapping.map((m) => m.dest), ini: !!iniSrc, enabled: false, deployed: null, framework: framework || null,
      installedAt: new Date().toISOString(),
    };
    const i = data.mods.findIndex((m) => m.id === id);
    if (i >= 0) data.mods[i] = { ...data.mods[i], ...entry, enabled: false, deployed: null };
    else { entry.order = Math.max(0, ...data.mods.map((m) => m.order || 0)) + 1; data.mods.push(entry); }
    this.save(data);
    return entry;
  }

  update(id, patch) {
    const data = this.load();
    const m = data.mods.find((x) => x.id === id);
    if (!m) throw new Error('Mod not found');
    Object.assign(m, patch);
    this.save(data);
    return m;
  }

  deploy(gamePath, id, iniPath) {
    const data = this.load();
    const mod = data.mods.find((m) => m.id === id);
    if (!mod) throw new Error('Mod not found');
    if (mod.deployed) return mod;
    if (mod.ini && !iniPath) throw new Error("Engine.ini tweaks need the game's settings folder, which appears after the game has run once. Start the game through Steam once, then turn this mod on again.");
    const dep = { files: [], backups: [], createdDirs: [] };
    for (const rel of mod.files) {
      const actual = this.targetFor(rel, mod);
      const target = path.join(gamePath, actual);
      // Remember folders we create so they can be cleaned up later.
      let d = path.dirname(target);
      const made = [];
      while (!exists(d) && d.startsWith(gamePath) && d !== gamePath) { made.push(d); d = path.dirname(d); }
      if (exists(target)) {
        copyFile(target, path.join(this.modDir(id), '_backup', actual));
        dep.backups.push(actual);
      }
      copyFile(path.join(this.modDir(id), 'payload', rel), target);
      dep.files.push(actual);
      dep.createdDirs.push(...made);
    }
    if (mod.ini && iniPath) {
      this._iniAdd(iniPath, id, fs.readFileSync(path.join(this.modDir(id), 'Engine.ini'), 'utf8'));
    }
    mod.deployed = dep;
    mod.enabled = true;
    this.save(data);
    return mod;
  }

  undeploy(gamePath, id, iniPath) {
    const data = this.load();
    const mod = data.mods.find((m) => m.id === id);
    if (!mod) throw new Error('Mod not found');
    const dep = mod.deployed;
    if (dep) {
      for (const rel of dep.files) fs.rmSync(path.join(gamePath, rel), { force: true });
      for (const rel of dep.backups) {
        const b = path.join(this.modDir(id), '_backup', rel);
        if (exists(b)) copyFile(b, path.join(gamePath, rel));
      }
      rmrf(path.join(this.modDir(id), '_backup'));
      // Remove folders this mod created, deepest first, only if now empty.
      for (const d of [...new Set(dep.createdDirs)].sort((a, b) => b.length - a.length)) {
        try { if (fs.readdirSync(d).length === 0) fs.rmdirSync(d); } catch { /* gone or not empty */ }
      }
    }
    if (mod.ini && iniPath) this._iniRemove(iniPath, id);
    mod.deployed = null;
    mod.enabled = false;
    this.save(data);
    return mod;
  }

  /** ids: pak mods in the new order (first loads first, last wins). Redeploys changed enabled mods. */
  reorder(gamePath, ids, iniPath) {
    const data = this.load();
    const changed = [];
    ids.forEach((id, i) => {
      const m = data.mods.find((x) => x.id === id);
      if (m && m.order !== i + 1) { m.order = i + 1; changed.push(m); }
    });
    // Keep everyone else after the ordered ones.
    let next = ids.length + 1;
    for (const m of [...data.mods].sort((a, b) => a.order - b.order)) if (!ids.includes(m.id)) m.order = next++;
    const redo = changed.filter((m) => m.enabled && m.files.some((f) => this.isOrdered(f))).map((m) => m.id);
    const orders = Object.fromEntries(data.mods.map((m) => [m.id, m.order]));
    for (const id of redo) this.undeploy(gamePath, id, iniPath);
    const fresh = this.load();
    for (const m of fresh.mods) m.order = orders[m.id];
    this.save(fresh);
    for (const id of redo) this.deploy(gamePath, id, iniPath);
  }

  remove(gamePath, id, iniPath) {
    const mod = this.load().mods.find((m) => m.id === id);
    if (mod && mod.deployed) this.undeploy(gamePath, id, iniPath);
    const data = this.load();
    data.mods = data.mods.filter((m) => m.id !== id);
    this.save(data);
    rmrf(this.modDir(id));
  }

  _iniAdd(iniPath, id, body) {
    this._iniRemove(iniPath, id);
    const cur = exists(iniPath) ? fs.readFileSync(iniPath, 'utf8') : '';
    const block = `${INI_BEGIN(id)}\n${body.trim()}\n${INI_END(id)}\n`;
    fs.mkdirSync(path.dirname(iniPath), { recursive: true });
    fs.writeFileSync(iniPath, (cur && !cur.endsWith('\n') ? cur + '\n' : cur) + '\n' + block);
  }

  _iniRemove(iniPath, id) {
    if (!exists(iniPath)) return;
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\n?${esc(INI_BEGIN(id))}[\\s\\S]*?${esc(INI_END(id))}\\n?`, 'g');
    fs.writeFileSync(iniPath, fs.readFileSync(iniPath, 'utf8').replace(re, '\n'));
  }
}

module.exports = { StagedLibrary };
