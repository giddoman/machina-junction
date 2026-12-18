'use strict';
// Zips dist/win-unpacked as a "Machina Junction" folder for Nexus (no self-extracting exe).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const pkg = require('../package.json');
const z = require('7zip-bin').path7za;
const dist = path.join(__dirname, '..', 'dist');
const stage = path.join(dist, 'stage-win');
const folder = path.join(stage, 'Machina Junction');
const out = path.join(dist, `MachinaJunction-v${pkg.displayVersion}-${pkg.releaseStage.toLowerCase()}-Windows.zip`);
fs.rmSync(stage, { recursive: true, force: true });
fs.rmSync(out, { force: true });
fs.mkdirSync(stage, { recursive: true });
fs.cpSync(path.join(dist, 'win-unpacked'), folder, { recursive: true });
execFileSync(z, ['a', '-tzip', '-mx=9', '-bd', out, 'Machina Junction'], { cwd: stage, stdio: 'inherit' });
fs.rmSync(stage, { recursive: true, force: true });
console.log('packed', out);
