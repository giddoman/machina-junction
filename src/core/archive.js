'use strict';
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const ARCHIVE_RE = /\.(zip|7z|rar|ffrspack)$/i;
const PACK_RE = /\.ffrspack$/i; // FF: Resonance mod pack (FFR Modding Tools)

function sevenZipPath() {
  let p = require('7zip-bin').path7za;
  // Inside a packaged app the binary lives in app.asar.unpacked.
  p = p.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
  try { if (process.platform !== 'win32') fs.chmodSync(p, 0o755); } catch { /* read-only is fine */ }
  return p;
}

function run7z(args) {
  return new Promise((resolve, reject) => {
    execFile(sevenZipPath(), args, { windowsHide: true, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) reject(new Error((stderr || stdout || err.message).toString().trim().split('\n').slice(-3).join(' ')));
      else resolve(stdout);
    });
  });
}

async function extractRar(file, outDir) {
  const { createExtractorFromFile } = require('node-unrar-js');
  const extractor = await createExtractorFromFile({ filepath: file, targetPath: outDir });
  const { files } = extractor.extract();
  // eslint-disable-next-line no-unused-vars
  for (const _ of files) { /* iterating performs the extraction */ }
}

/** Extracts zip / 7z / rar into outDir. */
async function extract(file, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  if (/\.rar$/i.test(file)) return extractRar(file, outDir);
  try {
    // 7-Zip finds the real format from the file itself, so .ffrspack opens like a .zip.
    await run7z(['x', '-y', '-bd', `-o${outDir}`, file]);
  } catch (e) {
    if (PACK_RE.test(file)) throw new Error(`Couldn't open ${path.basename(file)}. This .ffrspack is stored in a way Machina Junction can't read yet.`);
    throw e;
  }
}

function isArchive(file) {
  return ARCHIVE_RE.test(file);
}

function isPack(file) {
  return PACK_RE.test(file);
}

module.exports = { extract, isArchive, isPack, ARCHIVE_RE };
