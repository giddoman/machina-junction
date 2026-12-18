'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

function readJson(file, fallback) {
  try {
    let txt = fs.readFileSync(file, 'utf8');
    if (txt.charCodeAt(0) === 0xfeff) txt = txt.slice(1); // strip BOM (Reloaded writes one)
    return JSON.parse(txt);
  } catch {
    return fallback;
  }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

function exists(p) {
  try { fs.accessSync(p); return true; } catch { return false; }
}

function isDir(p) {
  try { return fs.statSync(p).isDirectory(); } catch { return false; }
}

/** All files under dir, as forward-slash paths relative to dir. */
function walk(dir, base = dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full, base, out);
    else if (ent.isFile()) out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

function copyFile(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const rel of walk(src)) copyFile(path.join(src, rel), path.join(dest, rel));
}

function rmrf(p) {
  fs.rmSync(p, { recursive: true, force: true });
}

function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'mod';
}

function localAppData() {
  return process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
}

function roamingAppData() {
  return process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
}

/**
 * Nexus downloads are named like "Mod Name-123-1-2-1712345678.zip".
 * Returns { name, nexusId, version } (nexusId/version may be null).
 */
function parseArchiveName(file) {
  const base = path.basename(file).replace(/\.(zip|7z|rar)$/i, '');
  const m = base.match(/^(.*?)-(\d+)-([0-9a-z]+(?:-[0-9a-z]+)*)-(\d{9,11})$/i);
  if (m) {
    return { name: tidyName(m[1]), nexusId: m[2], version: m[3].replace(/-/g, '.') };
  }
  return { name: tidyName(base), nexusId: null, version: null };
}

function tidyName(s) {
  return s.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Unnamed mod';
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/**
 * Looks inside an extracted mod for its author: "Author: X" / "Created by X" lines in
 * readme, credits or info files, or an "author" field in JSON. Returns null if nothing credible.
 */
function findAuthor(root) {
  let files = [];
  try { files = walk(root); } catch { return null; }
  const rank = (f) => (/readme|credit|author|info|about|mod\.json|manifest/i.test(f) ? 0 : /\.json$/i.test(f) ? 1 : 2);
  const candidates = files.filter((f) => /\.(txt|md|nfo|json|ini|cfg|toml|ya?ml)$/i.test(f)).sort((a, b) => rank(a) - rank(b)).slice(0, 40);
  const clean = (v) => {
    let a = String(v).replace(/[*_`#>\[\]]/g, '').replace(/\(?https?:\/\/\S+\)?/g, '').replace(/\s+/g, ' ').trim().replace(/[.,;:!\-–]+$/, '').trim();
    a = a.replace(/^(?:the\s+)?(?:mod\s+)?author\s*[:\-]\s*/i, '');
    if (a.length < 2 || a.length > 48 || a.split(' ').length > 5) return null;
    if (/^(unknown|someone|n\/a|none|you|me|your name|todo)$/i.test(a)) return null;
    return a;
  };
  for (const rel of candidates) {
    const full = path.join(root, rel);
    let txt;
    try { if (fs.statSync(full).size > 200 * 1024) continue; txt = fs.readFileSync(full, 'utf8'); } catch { continue; }
    if (txt.charCodeAt(0) === 0xfeff) txt = txt.slice(1);
    let m = txt.match(/"(?:mod_?)?authors?"\s*:\s*"([^"]{2,60})"/i) || txt.match(/"authors?"\s*:\s*\[\s*"([^"]{2,60})"/i);
    if (m && clean(m[1])) return clean(m[1]);
    m = txt.match(/^[\s*\-#>]*(?:mod\s+)?authors?\s*[:=\-–]\s*(.+)$/im)
      || txt.match(/^[\s*\-#>]*(?:created|made|developed|written|modded)\s+by\s*[:\-]?\s*(.+)$/im);
    if (m && clean(m[1])) return clean(m[1]);
  }
  return null;
}


/**
 * Reads pack.json from an FFR Modding Tools pack (.ffrspack), if there is one.
 * Field names vary, so several common spellings are accepted.
 */
function readPackMeta(root) {
  let file = null;
  for (const rel of walk(root)) {
    if (path.posix.basename(rel).toLowerCase() !== 'pack.json') continue;
    if (!file || rel.split('/').length < file.split('/').length) file = rel;
  }
  if (!file) return null;
  const j = readJson(path.join(root, file));
  if (!j || typeof j !== 'object') return null;
  const src = j.pack && typeof j.pack === 'object' ? { ...j, ...j.pack } : j;
  const pick = (...keys) => {
    for (const k of keys) {
      const hit = Object.keys(src).find((x) => x.toLowerCase() === k.toLowerCase());
      const v = hit && src[hit];
      if (typeof v === 'string' && v.trim()) return v.trim();
      if (typeof v === 'number') return String(v);
      if (Array.isArray(v) && v.length) return v.map((x) => (typeof x === 'string' ? x : x && x.name)).filter(Boolean).join(', ') || null;
    }
    return null;
  };
  return {
    name: pick('name', 'title', 'packName', 'modName', 'displayName'),
    author: pick('author', 'authors', 'creator', 'createdBy', 'by'),
    version: pick('version', 'packVersion', 'modVersion'),
    description: pick('description', 'summary'),
  };
}

module.exports = {
  readPackMeta,
  findAuthor,
  readJson, writeJson, exists, isDir, walk, copyFile, copyDir, rmrf, slug,
  localAppData, roamingAppData, parseArchiveName, uid,
};
