'use strict';
// The app name is a brand: "Machina Junction" in every language, never translated or transliterated.
const fs = require('fs');
const path = require('path');
const assert = require('assert');

global.window = {};
global.localStorage = { getItem() {}, setItem() {} };
// Node already has a read-only navigator; the i18n code only reads its language.
global.document = { documentElement: {} };
require('../src/ui/i18n.js');
const I = window.MJI18n;

const src = fs.readFileSync(path.join(__dirname, '../src/ui/i18n.js'), 'utf8');
const T = eval(src.match(/const T = (\[[\s\S]*?\n  \]);/)[1]);
const english = T.map((r) => r[0]);
const NAME = 'Machina Junction';
const LOOKALIKES = /マキナ|ジャンクション|마키나|정션|Махина|Машина|Джанкшн|玛奇纳|机械交|機械交/;

let checked = 0;
for (const { id } of I.LANGS) {
  I.setLang(id);
  for (const key of english) {
    const en = /^[A-Z]+_[A-Z_]+$/.test(key) ? T.find((r) => r[0] === key)[1] : key;
    const out = I.t(key);
    if (en.includes(NAME)) { assert(out.includes(NAME), `${id}: "${out}" lost the name ${NAME}`); checked++; }
    assert(!LOOKALIKES.test(out), `${id}: "${out}" translates the app name`);
  }
}
const html = fs.readFileSync(path.join(__dirname, '../src/ui/index.html'), 'utf8');
assert(/<title>Machina Junction<\/title>/.test(html), 'window title stays Machina Junction');
console.log(`app name kept in ${checked} strings across ${I.LANGS.length} languages`);
console.log('I18N TESTS PASSED');
