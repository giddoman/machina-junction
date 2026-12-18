'use strict';
// Steam Deck (Linux) paths: Steam libraries incl. an SD card, Proton prefixes, launch options,
// and Reloaded-II installed inside FFT's Proton folder. Runs on any OS by faking a Linux home.
const fs = require('fs');
const path = require('path');
const os = require('os');
const assert = require('assert');
const { execFileSync } = require('child_process');

const T = fs.mkdtempSync(path.join(os.tmpdir(), 'mjdeck-'));
process.env.MJ_PLATFORM = 'linux';
process.env.HOME = path.join(T, 'home');
const HOME = process.env.HOME;
const { Manager } = require('../src/core/manager');
const platform = require('../src/core/platform');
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
const read = (p) => fs.readFileSync(p, 'utf8');

(async () => {
  assert(platform.isLinux, 'running the Steam Deck code path');

  // Steam in ~/.local/share/Steam, plus an SD card library.
  const steam = path.join(HOME, '.local/share/Steam');
  const sd = path.join(T, 'run/media/mmcblk0p1');
  mk(steam, {
    'steamapps/libraryfolders.vdf': `"libraryfolders"\n{\n "0"\n {\n  "path"  "${steam}"\n }\n "1"\n {\n  "path"  "${sd}"\n }\n}\n`,
    'userdata/1234/config/localconfig.vdf': '"UserLocalConfigStore"\n{\n "Software"\n {\n  "Valve"\n  {\n   "Steam"\n   {\n    "apps"\n    {\n     "3000001"\n     {\n      "cloud" { "last_sync_state" "synchronized" }\n      "LaunchOptions"  ""\n     }\n    }\n   }\n  }\n }\n}\n',
  });
  // FF: Resonance on the SD card, already run once (Proton prefix exists).
  const ffr = path.join(sd, 'steamapps/common/FINAL FANTASY RESONANCE');
  mk(sd, {
    'steamapps/appmanifest_3000001.acf': '"AppState"\n{\n "appid"  "3000001"\n "installdir"  "FINAL FANTASY RESONANCE"\n}\n',
    'steamapps/compatdata/3000001/pfx/drive_c/users/steamuser/AppData/Local/.keep': '',
    'steamapps/compatdata/3000001/pfx/drive_c/users/steamuser/Documents/.keep': '',
  });
  mk(ffr, { 'FFRS/Binaries/Win64/FFRS-Win64-Shipping.exe': 'x', 'FFRS/Content/Paks/base.pak': 'x' });
  // FF7: Rebirth in the main library, never started (no prefix yet).
  const reb = path.join(steam, 'steamapps/common/FINAL FANTASY VII REBIRTH');
  mk(steam, { 'steamapps/appmanifest_2909400.acf': '"AppState"\n{\n "appid" "2909400"\n "installdir" "FINAL FANTASY VII REBIRTH"\n}\n' });
  mk(reb, { 'End/Content/Paks/a.pak': 'x', 'End/Binaries/Win64/ff7rebirth_.exe': 'x' });

  assert.strictEqual(platform.appIdOf(ffr), '3000001', 'app id from appmanifest');
  assert(platform.protonPrefix(ffr).endsWith(path.join('compatdata', '3000001', 'pfx')), 'prefix on the SD card');
  assert.strictEqual(platform.toWinPath('/home/deck/x y'), 'Z:\\home\\deck\\x y');
  assert.strictEqual(platform.fromWinPath('Z:\\home\\deck\\x y'), '/home/deck/x y');
  assert(platform.optionsCover('WINEDLLOVERRIDES="dwmapi,dinput8=n,b" %command%', ['dwmapi']));
  assert(!platform.optionsCover('WINEDLLOVERRIDES="dwmapi=b" %command%', ['dwmapi']));
  assert(!platform.optionsCover('', ['dwmapi']));

  const m = new Manager({ dataDir: path.join(T, 'data'), tmpDir: path.join(T, 'tmp') });
  await m.autoDetect(true);
  let st = await m.state();
  const gf = (id) => st.games.find((x) => x.id === id);
  assert.strictEqual(gf('ffr').path, ffr, 'Resonance found on the SD card');
  assert.strictEqual(gf('ff7r').path, reb, 'Rebirth found in the main library');
  assert.deepStrictEqual(gf('ffr').deck.needed, [], 'no launch option needed yet');

  // Engine.ini goes into the game's Proton folder.
  await m.install('ffr', [zipOf('Perfect Vision.zip', { 'Engine.ini': '[SystemSettings]\nr.Tonemapper.Sharpen=1\n' })]);
  const ini = path.join(sd, 'steamapps/compatdata/3000001/pfx/drive_c/users/steamuser/AppData/Local/FFRS/Saved/Config/Windows/Engine.ini');
  assert(read(ini).includes('r.Tonemapper.Sharpen=1'), 'ini merged inside the Proton prefix');

  // UE4SS adds dwmapi.dll, so Steam needs a launch option.
  await m.install('ffr', [zipOf('UE4SS_v3.0.1.zip', { 'dwmapi.dll': 'p', 'ue4ss/UE4SS.dll': 'u' })]);
  st = await m.state();
  assert.deepStrictEqual(gf('ffr').deck.needed, ['dwmapi']);
  assert.strictEqual(gf('ffr').deck.option, 'WINEDLLOVERRIDES="dwmapi=n,b" %command%');
  assert.strictEqual(gf('ffr').deck.ok, false, 'not set in Steam yet');
  console.log('deck launch option', gf('ffr').deck.option);

  // Once the player pastes it into Steam, it shows as set.
  const lc = path.join(steam, 'userdata/1234/config/localconfig.vdf');
  fs.writeFileSync(lc, read(lc).replace('"LaunchOptions"  ""', '"LaunchOptions"  "WINEDLLOVERRIDES=\\"dwmapi=n,b\\" %command%"'));
  st = await m.state();
  assert.strictEqual(gf('ffr').deck.ok, true, 'launch option read back from Steam');

  // Rebirth has never run: pak mods work, Engine.ini mods explain what to do.
  await m.install('ff7r', [zipOf('Tifa Outfit.zip', { 'Tifa_P.pak': 'p' })]);
  assert(fs.readdirSync(path.join(reb, 'End/Content/Paks/~mods')).some((f) => /Tifa_P\.pak$/.test(f)), 'pak works without a prefix');
  await assert.rejects(m.install('ff7r', [zipOf('Rebirth ini.zip', { 'Engine.ini': '[SystemSettings]\nx=1\n' })]), /run once|Start the game through Steam/i);

  // Rebirth after its first run: Engine.ini goes to Documents inside the prefix.
  mk(steam, { 'steamapps/compatdata/2909400/pfx/drive_c/users/steamuser/Documents/.keep': '' });
  st = await m.state();
  const rebIni = gf('ff7r').mods.find((x) => x.category === 'ini');
  await m.toggle('ff7r', rebIni.id, true);
  assert(read(path.join(steam, 'steamapps/compatdata/2909400/pfx/drive_c/users/steamuser/Documents/My Games/FINAL FANTASY VII REBIRTH/Saved/Config/WindowsNoEditor/Engine.ini')).includes('x=1'), 'Rebirth ini in prefix Documents');

  // FFT: Reloaded-II not installed in Proton yet → guide, no download.
  const fft = path.join(steam, 'steamapps/common/FINAL FANTASY TACTICS - The Ivalice Chronicles');
  mk(steam, { 'steamapps/appmanifest_1004640.acf': '"AppState"\n{\n "appid" "1004640"\n "installdir" "FINAL FANTASY TACTICS - The Ivalice Chronicles"\n}\n' });
  mk(fft, { 'FFT_enhanced.exe': 'x', 'FFT_classic.exe': 'x' });
  m.setGamePath('fft', fft);
  st = await m.state();
  assert(gf('fft').frameworks.some((f) => f.deckSetup), 'FFT shows the Steam Deck setup guide');
  assert.strictEqual(gf('fft').launcher, 'Steam');
  await assert.rejects(m.setupFramework('fft'), /Protontricks/);

  // Reloaded-II installed in FFT's prefix by Protontricks (Windows paths in its settings).
  const pfx = path.join(steam, 'steamapps/compatdata/1004640/pfx');
  const rdir = path.join(pfx, 'drive_c/users/steamuser/Desktop/Reloaded-II');
  mk(rdir, { 'Reloaded-II.exe': 'x', 'Mods/.keep': '', 'Apps/.keep': '' });
  mk(pfx, { 'drive_c/users/steamuser/AppData/Roaming/Reloaded-Mod-Loader-II/ReloadedII.json': JSON.stringify({
    LauncherPath: platform.toWinPath(path.join(rdir, 'Reloaded-II.exe')),
    ModConfigDirectory: platform.toWinPath(path.join(rdir, 'Mods')),
    ApplicationConfigDirectory: platform.toWinPath(path.join(rdir, 'Apps')),
  }) });
  await m.install('fft', [zipOf('Better Jobs.zip', { 'better.jobs/ModConfig.json': JSON.stringify({ ModId: 'better.jobs', ModName: 'Better Jobs', ModAuthor: 'Ramza', ModVersion: '1.0' }) })]);
  assert(fs.existsSync(path.join(rdir, 'Mods/better.jobs/ModConfig.json')), 'FFT mod installed into Reloaded inside Proton');
  const app = JSON.parse(read(path.join(rdir, 'Apps/fft_enhanced.exe/AppConfig.json')));
  assert(/^Z:\\/.test(app.AppLocation), 'AppConfig uses the Windows path Reloaded sees: ' + app.AppLocation);
  st = await m.state();
  assert(!gf('fft').frameworks.some((f) => f.deckSetup), 'guide hidden once Reloaded-II is found');

  console.log('DECK TESTS PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
