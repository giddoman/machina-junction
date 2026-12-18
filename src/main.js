'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, screen } = require('electron');
const path = require('path');
const { Manager } = require('./core/manager');

const PKG = require('../package.json');
// Shown as v0.01 (ALPHA) … while in alpha, then v1.01, v1.02 … v1.99, v2.00.
const VERSION = (PKG.displayVersion || app.getVersion()) + (PKG.releaseStage ? ` (${PKG.releaseStage})` : '');
let win = null;
let mgr = null;

function createWindow() {
  // Fit smaller screens such as the Steam Deck's 1280×800 desktop.
  const area = screen.getPrimaryDisplay().workAreaSize;
  const width = Math.min(1340, area.width);
  const height = Math.min(860, area.height);
  win = new BrowserWindow({
    width,
    height,
    minWidth: Math.min(1080, width),
    minHeight: Math.min(700, height),
    backgroundColor: '#5f5f5b',
    title: `Machina Junction v${VERSION}`,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0b0b0a', symbolColor: '#e8c869', height: 40 },
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.webContents.on('will-navigate', (e) => e.preventDefault()); // dropping a file must not navigate
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

/** Registers an IPC handler that returns { ok, data } or { ok:false, error }. */
function handle(name, fn) {
  ipcMain.handle('mj:' + name, async (_e, ...args) => {
    try { return { ok: true, data: await fn(...args) }; } catch (err) {
      let msg = err && err.message ? err.message : String(err);
      if (/EPERM|EACCES/.test(msg)) msg = 'Windows blocked writing to the game folder. Close the game, or right-click Machina Junction and choose "Run as administrator".';
      if (/EBUSY/.test(msg)) msg = 'A file is in use. Close the game and try again.';
      return { ok: false, error: msg };
    }
  });
}

function registerIpc() {
  handle('version', () => VERSION);
  handle('state', () => mgr.state());
  handle('detect', async () => { await mgr.autoDetect(true); return mgr.state(); });
  handle('setLastGame', (id) => mgr.setLastGame(id));
  handle('pickGamePath', async (gameId) => {
    const r = await dialog.showOpenDialog(win, { title: 'Choose the game folder', properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return false;
    mgr.setGamePath(gameId, r.filePaths[0]);
    return true;
  });
  handle('pickFiles', async () => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Choose mod files',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Mods', extensions: ['zip', '7z', 'rar', 'ffrspack', 'pak', 'utoc', 'ucas', 'dll', 'asi', 'ini', 'lua'] }, { name: 'All files', extensions: ['*'] }],
    });
    return r.canceled ? [] : r.filePaths;
  });
  handle('pickFolder', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Choose a folder', properties: ['openDirectory'] });
    return r.canceled ? null : r.filePaths[0];
  });
  handle('install', (gameId, paths) => mgr.install(gameId, paths));
  handle('toggle', (gameId, modId, on) => mgr.toggle(gameId, modId, on));
  handle('reorder', (gameId, ids) => mgr.reorder(gameId, ids));
  handle('uninstall', (gameId, modId) => mgr.uninstall(gameId, modId));
  handle('edit', (gameId, modId, patch) => mgr.edit(gameId, modId, patch));
  handle('launch', (gameId) => mgr.launch(gameId));
  handle('setupFramework', (gameId) => mgr.setupFramework(gameId));
  handle('addModFolder', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Add a mod folder', properties: ['openDirectory'] });
    if (!r.canceled && r.filePaths[0]) mgr.addModFolder(r.filePaths[0]);
  });
  handle('removeModFolder', (dir) => mgr.removeModFolder(dir));
  handle('openPath', async (p) => { if (p) await shell.openPath(p); });
  handle('openUrl', (url) => { if (/^https:\/\//i.test(url)) shell.openExternal(url); });
  handle('copyText', (text) => { clipboard.writeText(String(text || '')); });
  handle('platform', () => (process.env.MJ_PLATFORM || process.platform));
  handle('dataFolder', () => mgr.dataDir);
}

if (process.env.MJ_DATA) app.setPath('userData', process.env.MJ_DATA);

app.whenReady().then(async () => {
  mgr = new Manager({
    dataDir: app.getPath('userData'),
    tmpDir: path.join(app.getPath('temp'), 'MachinaJunction'),
    onProgress: (p) => { if (win && !win.isDestroyed()) win.webContents.send('progress', p); },
  });
  registerIpc();
  createWindow();
  try { await mgr.autoDetect(false); } catch { /* the UI offers manual selection */ }
  if (process.env.MJ_SMOKE) {
    win.webContents.on('console-message', (e) => console.log('[renderer]', e.message || ''));
    win.webContents.once('did-finish-load', () => setTimeout(async () => {
      const img = await win.webContents.capturePage();
      require('fs').writeFileSync(process.env.MJ_SMOKE, img.toPNG());
      app.quit();
    }, 2500));
  }
});

app.on('window-all-closed', () => app.quit());
