'use strict';
// Exercises install / toggle / uninstall against fake game folders.
const fs = require('fs');
const path = require('path');
const os = require('os');
const assert = require('assert');
const { execFileSync } = require('child_process');

const T = fs.mkdtempSync(path.join(os.tmpdir(), 'mj-'));
process.env.MJ_PLATFORM = 'win32'; // these tests cover the Windows paths; test/deck.test.js covers Steam Deck
process.env.LOCALAPPDATA = path.join(T, 'Local');
process.env.APPDATA = path.join(T, 'Roaming');
const { Manager } = require('../src/core/manager');
const z = require('7zip-bin').path7za;
fs.chmodSync(z, 0o755);

function mk(base, files) {
  for (const [rel, body] of Object.entries(files)) {
    const p = path.join(base, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body);
  }
}
function zipOf(name, files) {
  const src = path.join(T, 'src-' + name);
  mk(src, files);
  const out = path.join(T, 'dl', name);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  execFileSync(z, ['a', '-bd', out, '.'], { cwd: src });
  return out;
}
const ls = (p) => fs.existsSync(p);

(async () => {
  // ---- Resonance ----
  const ffr = path.join(T, 'steam', 'FINAL FANTASY RESONANCE');
  mk(ffr, { 'FFRS.exe': 'x', 'FFRS/Binaries/Win64/FFRS-Win64-Shipping.exe': 'x', 'FFRS/Binaries/Win64/dxgi.dll': 'ORIGINAL' });
  const m = new Manager({ dataDir: path.join(T, 'data'), tmpDir: path.join(T, 'tmp') });
  m.setGamePath('ffr', ffr);

  const W = path.join(ffr, 'FFRS/Binaries/Win64');
  await m.install('ffr', [zipOf('UE4SS_v3.0.1.zip', { 'dwmapi.dll': 'p', 'ue4ss/UE4SS.dll': 'u', 'ue4ss/Mods/mods.txt': '' })]);
  assert(ls(path.join(W, 'ue4ss/UE4SS.dll')) && ls(path.join(W, 'dwmapi.dll')), 'ue4ss deployed');

  await m.install('ffr', [zipOf('Skip intro videos-12-1-0-1761234567.zip', { 'SkipIntro_P.pak': 'a', 'SkipIntro_P.utoc': 'b', 'SkipIntro_P.ucas': 'c', 'readme.txt': 'r' })]);
  assert(fs.readdirSync(path.join(ffr, 'FFRS/Content/Paks/~mods')).some((f) => /^\d{3}_SkipIntro_P\.pak$/.test(f)), 'pak deployed with order prefix');
  assert(!ls(path.join(ffr, 'FFRS/Content/Paks/~mods/readme.txt')), 'readme skipped');

  await m.install('ffr', [zipOf('FFR Bestiary-40-0-3-1761234567.zip', { 'FFRBestiary/Scripts/main.lua': 'print(1)', 'FFRBestiary/preview.png': 'img' })]);
  assert(ls(path.join(W, 'ue4ss/Mods/FFRBestiary/Scripts/main.lua')), 'script deployed');
  assert(ls(path.join(W, 'ue4ss/Mods/FFRBestiary/enabled.txt')), 'enabled.txt generated');

  await m.install('ffr', [zipOf('Ultrawide.zip', { 'dxgi.dll': 'MOD', 'UltrawideFix.ini': 'w=1' })]);
  assert.strictEqual(fs.readFileSync(path.join(W, 'dxgi.dll'), 'utf8'), 'MOD', 'dll overwritten');

  await m.install('ffr', [zipOf('Perfect Vision.zip', { 'Engine.ini': '[SystemSettings]\nr.Tonemapper.Sharpen=1\n' })]);
  const ini = path.join(process.env.LOCALAPPDATA, 'FFRS/Saved/Config/Windows/Engine.ini');
  assert(fs.readFileSync(ini, 'utf8').includes('r.Tonemapper.Sharpen=1'), 'ini merged');

  await m.install('ffr', [zipOf('Markers.zip', { 'FFRS/Binaries/Win64/ue4ss/Mods/Markers/Scripts/main.lua': 'x', 'FFRS/Content/Paks/LogicMods/Markers.pak': 'p' })]);
  assert(ls(path.join(ffr, 'FFRS/Content/Paks/LogicMods/Markers.pak')), 'mirror layout');

  let st = await m.state();
  let g = st.games.find((x) => x.id === 'ffr');
  const cats = Object.fromEntries(g.mods.map((x) => [x.name, x.category]));
  console.log('ffr categories', cats);
  assert.deepStrictEqual(cats, { 'UE4SS (experimental)': 'fw', 'Skip intro videos': 'pak', 'FFR Bestiary': 'script', Ultrawide: 'dll', 'Perfect Vision': 'ini', Markers: 'script' });
  assert(g.mods.find((x) => x.category === 'fw').essential, 'ue4ss marked essential');
  assert.strictEqual(g.mods.find((x) => x.name === 'FFR Bestiary').nexusUrl, 'https://www.nexusmods.com/finalfantasyresonance/mods/40');

  // toggle off restores original dll, removes ini block, cleans dirs
  const uw = g.mods.find((x) => x.name === 'Ultrawide');
  await m.toggle('ffr', uw.id, false);
  assert.strictEqual(fs.readFileSync(path.join(W, 'dxgi.dll'), 'utf8'), 'ORIGINAL', 'backup restored');
  const pv = g.mods.find((x) => x.name === 'Perfect Vision');
  await m.toggle('ffr', pv.id, false);
  assert(!fs.readFileSync(ini, 'utf8').includes('Sharpen'), 'ini block removed');
  const bt = g.mods.find((x) => x.name === 'FFR Bestiary');
  await m.toggle('ffr', bt.id, false);
  assert(!ls(path.join(W, 'ue4ss/Mods/FFRBestiary')), 'script folder cleaned');
  await m.toggle('ffr', bt.id, true);
  assert(ls(path.join(W, 'ue4ss/Mods/FFRBestiary/Scripts/main.lua')), 'redeployed');
  await m.uninstall('ffr', bt.id);
  assert(!ls(path.join(W, 'ue4ss/Mods/FFRBestiary')), 'uninstalled');
  await m.edit('ffr', uw.id, { author: 'Refilo' });
  st = await m.state();
  assert.strictEqual(st.games[0].mods.find((x) => x.id === uw.id).author, 'Refilo');


  // ---- .ffrspack (FFR Modding Tools packs) ----
  const { readPak } = require('../src/core/pak');
  const packOf = (name, files) => { const zp = zipOf(name.replace(/\.ffrspack$/, '.zip'), files); const dst = zp.replace(/\.zip$/, '.ffrspack'); fs.renameSync(zp, dst); return dst; };
  await m.install('ffr', [packOf('battleui.ffrspack', {
    'BetterBattleUI/pack.json': JSON.stringify({ name: 'Better Battle UI', author: 'Kanaruu Fan', version: '1.2.0', description: 'x' }),
    'BetterBattleUI/BetterBattleUI_P.utoc': 'toc', 'BetterBattleUI/BetterBattleUI_P.ucas': 'cas',
  })]);
  const modsDir = path.join(ffr, 'FFRS/Content/Paks/~mods');
  const packFiles = fs.readdirSync(modsDir).filter((f) => /BetterBattleUI_P/.test(f));
  console.log('ffrspack deployed', packFiles);
  assert.strictEqual(packFiles.length, 3, 'utoc + ucas + generated pak');
  const prefix = packFiles[0].slice(0, 4);
  assert(packFiles.every((f) => f.startsWith(prefix)), 'all three share the load-order prefix');
  const genPak = readPak(fs.readFileSync(path.join(modsDir, packFiles.find((f) => f.endsWith('.pak')))));
  assert(genPak.version === 11 && genPak.hashOk && genPak.entries === 0, 'generated pak is a valid empty v11 pak');
  assert(!fs.readdirSync(modsDir).includes('pack.json'), 'pack.json not deployed');
  st = await m.state();
  const bp = st.games[0].mods.find((x) => x.name === 'Better Battle UI');
  assert(bp && bp.author === 'Kanaruu Fan' && bp.version === '1.2.0' && bp.category === 'pak', 'name/author/version from pack.json');
  await m.toggle('ffr', bp.id, false);
  assert(!fs.readdirSync(modsDir).some((f) => /BetterBattleUI_P/.test(f)), 'pack files removed when off');
  await m.toggle('ffr', bp.id, true);
  assert.strictEqual(fs.readdirSync(modsDir).filter((f) => /BetterBattleUI_P/.test(f)).length, 3, 'pack back on');
  // A pack that already has its .pak keeps it.
  await m.install('ffr', [packOf('full.ffrspack', { 'pack.json': '{"title":"Full Pack"}', 'Full_P.pak': 'REALPAK', 'Full_P.utoc': 't', 'Full_P.ucas': 'c' })]);
  const fullPak = fs.readdirSync(modsDir).find((f) => /Full_P\.pak$/.test(f));
  assert.strictEqual(fs.readFileSync(path.join(modsDir, fullPak), 'utf8'), 'REALPAK', 'existing pak kept');
  // Data-table-only packs need FFR Modding Tools to build.
  await assert.rejects(m.install('ffr', [packOf('dt.ffrspack', { 'pack.json': '{"name":"Stat Tweaks"}', 'DT_SkillData.json': '{}' })]), /FFR Modding Tools/);
  // Not readable at all.
  const junk = path.join(T, 'dl', 'junk.ffrspack'); fs.writeFileSync(junk, Buffer.from('not an archive at all'));
  await assert.rejects(m.install('ffr', [junk]), /can't read yet/);

  // ---- Tactics ----
  const fft = path.join(T, 'steam', 'FFT');
  mk(fft, { 'FFT_enhanced.exe': 'x', 'FFT_classic.exe': 'x' });
  m.setGamePath('fft', fft);
  const own = path.join(process.env.LOCALAPPDATA, 'MachinaJunction', 'Reloaded-II');
  mk(own, { 'Reloaded-II.exe': 'x' });
  await m.install('fft', [zipOf('fftivc.utility.modloader.7z', { 'fftivc.utility.modloader/ModConfig.json': JSON.stringify({ ModId: 'fftivc.utility.modloader', ModName: 'FFT Mod Loader', ModAuthor: 'Nenkai', ModDll: 'x.dll', SupportedAppId: ['fft_enhanced.exe', 'fft_classic.exe'] }) })]);
  await m.install('fft', [zipOf('New Jobs-21-1-2-1761234567.zip', { 'ModConfig.json': JSON.stringify({ ModId: 'jobs.bluemage', ModName: 'New Jobs - Blue Mage', ModAuthor: 'Someone', ModDependencies: ['fftivc.utility.modloader'], SupportedAppId: ['fft_enhanced.exe'] }), 'FFTIVC/data/x.bin': 'b' })]);
  const app = JSON.parse(fs.readFileSync(path.join(own, 'Apps/fft_enhanced.exe/AppConfig.json'), 'utf8'));
  assert.deepStrictEqual(app.EnabledMods.sort(), ['fftivc.utility.modloader', 'jobs.bluemage']);
  assert.strictEqual(app.AppLocation, path.join(fft, 'FFT_enhanced.exe'));
  st = await m.state();
  g = st.games.find((x) => x.id === 'fft');
  console.log('fft mods', g.mods.map((x) => [x.name, x.author, x.category, x.enabled, x.locked]));
  assert(g.mods.find((x) => x.id === 'fftivc.utility.modloader').essential);
  assert.strictEqual(g.mods.find((x) => x.id === 'jobs.bluemage').author, null);
  assert.strictEqual(g.mods.find((x) => x.id === 'jobs.bluemage').nexusUrl, 'https://www.nexusmods.com/finalfantasytacticstheivalicechronicles/mods/21');
  await m.toggle('fft', 'fftivc.utility.modloader', false);
  await m.toggle('fft', 'fftivc.utility.modloader', true);
  await m.toggle('fft', 'jobs.bluemage', false);
  await m.uninstall('fft', 'jobs.bluemage');
  assert(!ls(path.join(own, 'Mods/New Jobs-21-1-2-1761234567')), 'fft uninstall');
  await assert.rejects(m.install('fft', [zipOf('notamod.zip', { 'a.txt': '1' })]), /isn't a Reloaded-II mod/);
  await assert.rejects(m.install('fft', [path.join(T, 'dl', 'battleui.ffrspack')]), /FF: Resonance mod packs/);

  // ---- Rebirth ----
  process.env.USERPROFILE = path.join(T, 'home');
  const r7 = path.join(T, 'steam', 'FINAL FANTASY VII REBIRTH');
  mk(r7, { 'ff7rebirth.exe': 'x', 'End/Content/Paks/pakchunk0-WindowsNoEditor.pak': 'base', 'End/Binaries/Win64/ff7rebirth_.exe': 'x' });
  m.setGamePath('ff7r', r7);
  const P7 = path.join(r7, 'End/Content/Paks/~mods');
  await m.install('ff7r', [zipOf('Tifa Outfit-101-1-0-1761234567.zip', { 'TifaOutfit_P.pak': 'a', 'TifaOutfit_P.utoc': 'b', 'TifaOutfit_P.ucas': 'c' })]);
  await m.install('ff7r', [zipOf('Tifa Recolor-102-1-0-1761234567.zip', { 'Recolor_P.pak': 'a' })]);
  console.log('ff7r ~mods', fs.readdirSync(P7).sort());
  assert(ls(path.join(P7, '001_TifaOutfit_P.pak')) && ls(path.join(P7, '001_TifaOutfit_P.ucas')) && ls(path.join(P7, '002_Recolor_P.pak')), 'order prefixes');
  await m.install('ff7r', [zipOf('Cloud Dress Code-150-1-0-1761234567.zip', { 'Mods/CloudSuit/outfit.json': '{}', 'Mods/CloudSuit/CloudSuit_P.pak': 'p', 'readme.txt': 'r' })]);
  assert(ls(path.join(r7, 'End/Mods/CloudSuit/outfit.json')), 'dress code to End/Mods');
  await m.install('ff7r', [zipOf('FFVIIHook-4-1-0-1761234567.zip', { 'dinput8.dll': 'h', 'FFVIIHook.ini': 'x' })]);
  assert(ls(path.join(r7, 'End/Binaries/Win64/dinput8.dll')), 'hook to Win64');
  await m.install('ff7r', [zipOf('Better Shadows.zip', { 'Engine.ini': '[SystemSettings]\nr.Shadow.DistanceScale=2\n' })]);
  const ini7 = path.join(T, 'home', 'Documents', 'My Games', 'FINAL FANTASY VII REBIRTH', 'Saved', 'Config', 'WindowsNoEditor', 'Engine.ini');
  assert(fs.readFileSync(ini7, 'utf8').includes('DistanceScale'), 'rebirth ini');
  st = await m.state();
  g = st.games.find((x) => x.id === 'ff7r');
  console.log('ff7r mods', g.mods.map((x) => [x.name, x.category, x.order, !!x.essential]));
  assert.strictEqual(g.mods.find((x) => x.name === 'FFVIIHook').category, 'fw');
  assert.strictEqual(g.mods.find((x) => x.name === 'Cloud Dress Code').category, 'dress');
  assert(g.frameworks.find((f) => f.id === 'hook').ok, 'hook framework ok');
  // reorder: recolor first, outfit second
  const outfit = g.mods.find((x) => x.name === 'Tifa Outfit'); const rec = g.mods.find((x) => x.name === 'Tifa Recolor');
  await m.reorder('ff7r', [rec.id, outfit.id]);
  console.log('after reorder', fs.readdirSync(P7).sort());
  assert(ls(path.join(P7, '001_Recolor_P.pak')) && ls(path.join(P7, '002_TifaOutfit_P.pak')) && !ls(path.join(P7, '001_TifaOutfit_P.pak')), 'reordered');
  await m.toggle('ff7r', outfit.id, false);
  assert(!ls(path.join(P7, '002_TifaOutfit_P.pak')), 'ordered undeploy');
  assert(ls(path.join(r7, 'End/Content/Paks/pakchunk0-WindowsNoEditor.pak')), 'base game untouched');

  // author detection from files inside the mod
  await m.install('ff7r', [zipOf('Barret Gold Skin.zip', { 'BarretGold_P.pak': 'p', 'ReadMe.txt': 'Barret Gold Skin\n\nAuthor: GoldSmithFF\nThanks for downloading!' })]);
  await m.install('ffr', [zipOf('Faster Chocobo.zip', { 'FasterChocobo/Scripts/main.lua': 'x', 'FasterChocobo/mod.json': '{"name":"Faster Chocobo","author":"KwehDev"}' })]);
  await m.install('ffr', [zipOf('No Credit.zip', { 'NoCredit_P.pak': 'p', 'notes.txt': 'Install into ~mods. Enjoy.' })]);
  st = await m.state();
  const au = (gid, n) => st.games.find((x) => x.id === gid).mods.find((x) => x.name === n).author;
  console.log('authors', au('ff7r', 'Barret Gold Skin'), au('ffr', 'Faster Chocobo'), au('ffr', 'No Credit'));
  assert.strictEqual(au('ff7r', 'Barret Gold Skin'), 'GoldSmithFF');
  assert.strictEqual(au('ffr', 'Faster Chocobo'), 'KwehDev');
  assert.strictEqual(au('ffr', 'No Credit'), null);

  // mod folders
  m.addModFolder(path.join(T, 'dl'));
  st = await m.state();
  console.log('folder files', st.modFolders[0].files.map((f) => [f.name, !!f.installed]));
  console.log('ALL TESTS PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
