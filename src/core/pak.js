'use strict';
/**
 * Minimal Unreal .pak (version 11, UE 4.27 / UE5) support.
 *
 * UE5 IoStore mods ship as three files: .utoc + .ucas hold the data and a
 * small .pak with the same name tells the game to mount them. Some mod packs
 * leave that .pak out; emptyPak() writes a valid pak with no files in it.
 *
 * Layout follows the open pak format (as documented by trumank/repak):
 *   [index] [path hash index] [full directory index] [footer]
 */
const crypto = require('crypto');

const MAGIC = 0x5a6f12e1;
const VERSION = 11; // PakFile_Version_Fnv64BugFix
const FOOTER_SIZE = 16 + 1 + 4 + 4 + 8 + 8 + 20 + 5 * 32; // 221

const sha1 = (b) => crypto.createHash('sha1').update(b).digest();

class W {
  constructor() { this.parts = []; this.len = 0; }
  push(b) { this.parts.push(b); this.len += b.length; return this; }
  u32(v) { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return this.push(b); }
  u64(v) { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(v)); return this.push(b); }
  u8(v) { return this.push(Buffer.from([v])); }
  str(s) { const a = Buffer.from(s, 'ascii'); this.u32(a.length + 1); this.push(a); return this.u8(0); }
  buf() { return Buffer.concat(this.parts, this.len); }
}

/** A valid version-11 pak that contains no files. */
function emptyPak(mountPoint = '../../../') {
  // Path hash index: no entries, no collisions.
  const phi = new W().u32(0).u32(0).buf();
  // Full directory index: just the root directory, holding no files.
  const fdi = new W().u32(1).str('/').u32(0).buf();

  const indexOffset = 0; // no file data precedes the index
  const header = (phiOff, fdiOff) => new W()
    .str(mountPoint)
    .u32(0) // entry count
    .u64(0) // path hash seed
    .u32(1).u64(phiOff).u64(phi.length).push(sha1(phi))
    .u32(1).u64(fdiOff).u64(fdi.length).push(sha1(fdi))
    .u32(0) // encoded entries size
    .u32(0) // non-encoded entry count
    .buf();
  const size = header(0, 0).length;
  const index = header(indexOffset + size, indexOffset + size + phi.length);

  const footer = new W()
    .push(Buffer.alloc(16)) // encryption key guid: none
    .u8(0) // index not encrypted
    .u32(MAGIC).u32(VERSION)
    .u64(indexOffset).u64(index.length).push(sha1(index))
    .push(Buffer.alloc(5 * 32)) // no compression methods
    .buf();
  return Buffer.concat([index, phi, fdi, footer]);
}

/** Reads a v11 pak's footer and index (used by the tests and to sanity-check paks). */
function readPak(buf) {
  if (buf.length < FOOTER_SIZE) throw new Error('Not a pak file');
  let o = buf.length - FOOTER_SIZE + 17;
  const magic = buf.readUInt32LE(o); o += 4;
  if (magic !== MAGIC) throw new Error('Not a pak file');
  const version = buf.readUInt32LE(o); o += 4;
  const indexOffset = Number(buf.readBigUInt64LE(o)); o += 8;
  const indexSize = Number(buf.readBigUInt64LE(o)); o += 8;
  const indexHash = buf.subarray(o, o + 20);
  const index = buf.subarray(indexOffset, indexOffset + indexSize);
  const hashOk = sha1(index).equals(indexHash);
  let p = 0;
  const u32 = () => { const v = index.readUInt32LE(p); p += 4; return v; };
  const u64 = () => { const v = Number(index.readBigUInt64LE(p)); p += 8; return v; };
  const str = (b, at) => { const n = b.readInt32LE(at.p); at.p += 4; const s = b.subarray(at.p, at.p + n - 1).toString('ascii'); at.p += n; return s; };
  const at = { p: 0 };
  const mountPoint = str(index, at); p = at.p;
  const entries = u32();
  u64(); // seed
  const sec = () => (u32() ? { off: u64(), size: u64(), hash: index.subarray((p += 20) - 20, p) } : null);
  const phi = sec();
  const fdi = sec();
  let dirs = [];
  if (fdi) {
    const b = buf.subarray(fdi.off, fdi.off + fdi.size);
    const c = { p: 0 };
    const n = b.readUInt32LE(0); c.p = 4;
    for (let i = 0; i < n; i++) {
      const dir = str(b, c);
      const files = b.readUInt32LE(c.p); c.p += 4;
      const names = [];
      for (let k = 0; k < files; k++) { names.push(str(b, c)); c.p += 4; }
      dirs.push({ dir, files: names });
    }
  }
  return { version, mountPoint, entries, hashOk, phiOk: !phi || sha1(buf.subarray(phi.off, phi.off + phi.size)).equals(phi.hash), dirs };
}

module.exports = { emptyPak, readPak };
