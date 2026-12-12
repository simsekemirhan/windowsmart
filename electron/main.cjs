'use strict';
/**
 * MOG Desktop - Ana süreç
 * - Masaüstünü yerel olarak tarar/analiz eder, değişiklikleri izler
 * - Windows masaüstü simgelerini (yalnızca uygulama açıkken) gizler, çıkışta/çökmede/kaldırmada geri getirir
 * - Duvar kâğıdının üzerinde şeffaf panel katmanı (overlay) ve yönetim penceresi sunar
 */
const { app, BrowserWindow, Tray, Menu, ipcMain, shell, screen, nativeImage, protocol, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile, execFileSync, spawn } = require('child_process');
const { createAnalyzer, BUILTIN_CATEGORIES } = require('./analyzer.cjs');
const native = require('./native.cjs');

const IS_WIN = process.platform === 'win32';
const APP_NAME = 'MOG Desktop';
app.setName(APP_NAME);
app.setPath('userData', path.join(app.getPath('appData'), APP_NAME));

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

const START_HIDDEN = process.argv.includes('--hidden');
const USER_DATA = app.getPath('userData');
const STATE_FILE = path.join(USER_DATA, 'state.json');
const SETTINGS_FILE = path.join(USER_DATA, 'settings.json');
const LOG_DIR = path.join(USER_DATA, 'logs');
const LOG_FILE = path.join(LOG_DIR, 'main.log');
const PS_SCRIPT = app.isPackaged ? path.join(process.resourcesPath, 'scripts', 'desktop-icons.ps1') : path.join(__dirname, 'scripts', 'desktop-icons.ps1');
const DIST = path.join(__dirname, '..', 'dist');
const ICON_PATH = path.join(__dirname, 'assets', 'icon.png');
const TRAY_PATH = path.join(__dirname, 'assets', 'tray.png');

/* ------------------------------- günlük ------------------------------- */
function log(...args) {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    try {
      if (fs.statSync(LOG_FILE).size > 512 * 1024) fs.renameSync(LOG_FILE, LOG_FILE + '.old');
    } catch {}
    fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${args.map((a) => (a instanceof Error ? a.stack : typeof a === 'string' ? a : JSON.stringify(a))).join(' ')}\n`);
  } catch {}
}

/* ------------------------------- ayarlar ------------------------------- */
const DEFAULTS = {
  overlayEnabled: true,
  hideIcons: true,
  autoStart: true,
  closeToTray: true,
  watchdog: true,
  accent: '#3b82f6',
  glass: 0.42,
  blur: 22,
  theme: 'dark',
  panelView: 'grid',
  contentAnalysis: true,
  ignoredPatterns: [],
  rules: [],
  customCategories: [],
  disabledCategories: [],
  assignments: {},
  layouts: {},
  updateUrl: '',
  autoUpdate: false,
  firstRun: true,
};
let settings = { ...DEFAULTS };
function loadSettings() {
  try {
    settings = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) };
  } catch {
    settings = { ...DEFAULTS };
  }
}
let saveTimer = null;
function saveSettings() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(USER_DATA, { recursive: true });
      fs.writeFileSync(SETTINGS_FILE + '.tmp', JSON.stringify(settings, null, 2));
      fs.renameSync(SETTINGS_FILE + '.tmp', SETTINGS_FILE);
    } catch (e) {
      log('settings save error', e);
    }
  }, 250);
}
function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    return {};
  }
}

/* ------------------------- Windows masaüstü simgeleri ------------------------- */
let iconsHiddenNow = false;
let watchdogStarted = false;
const psArgs = (action) => ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', PS_SCRIPT, '-Action', action, '-StateFile', STATE_FILE];

function runPs(action) {
  return new Promise((resolve) => {
    if (!IS_WIN) return resolve({ ok: true, hidden: false, skipped: true });
    execFile('powershell.exe', psArgs(action), { windowsHide: true, timeout: 25000 }, (err, stdout) => {
      if (err) {
        log('ps error', action, err.message);
        return resolve({ ok: false, error: err.message });
      }
      try {
        resolve(JSON.parse(String(stdout).trim().split(/\r?\n/).pop()));
      } catch {
        resolve({ ok: true });
      }
    });
  });
}
function runPsSync(action) {
  if (!IS_WIN) return;
  try {
    execFileSync('powershell.exe', psArgs(action), { windowsHide: true, timeout: 20000, stdio: 'ignore' });
  } catch (e) {
    log('ps sync error', action, e.message);
  }
}
function startWatchdog() {
  if (!IS_WIN || watchdogStarted || !settings.watchdog) return;
  try {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', PS_SCRIPT, '-Action', 'Watch', '-StateFile', STATE_FILE, '-WaitPid', String(process.pid)], { detached: true, stdio: 'ignore', windowsHide: true });
    child.unref();
    watchdogStarted = true;
  } catch (e) {
    log('watchdog error', e);
  }
}
let policyBusy = Promise.resolve();
function applyIconPolicy() {
  policyBusy = policyBusy.then(async () => {
    const want = !!(settings.overlayEnabled && settings.hideIcons);
    if (want && !iconsHiddenNow) {
      const r = await runPs('Hide');
      iconsHiddenNow = !!r.ok && IS_WIN;
      if (iconsHiddenNow) startWatchdog();
    } else if (!want && (iconsHiddenNow || readState().hiddenByApp)) {
      const r = await runPs('Restore');
      if (r.ok) iconsHiddenNow = false;
    }
    broadcastSnapshot();
  });
  return policyBusy;
}
function restoreIconsSync() {
  if (iconsHiddenNow || readState().hiddenByApp) {
    runPsSync('Restore');
    iconsHiddenNow = false;
  }
}

/* ------------------------------- tarama ------------------------------- */
const analyzer = createAnalyzer({
  readLink: (p) => {
    try {
      return shell.readShortcutLink(p);
    } catch {
      return null;
    }
  },
});
let lastScan = { items: [], families: [], duplicates: [] };
let scannedAt = 0;
let scanning = false;
let scanQueued = false;

function desktopDirs() {
  if (process.env.MOG_DESKTOP_DIRS) return process.env.MOG_DESKTOP_DIRS.split(path.delimiter).map((d) => ({ dir: d }));
  const dirs = [{ dir: app.getPath('desktop') }];
  if (IS_WIN) dirs.push({ dir: path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'Desktop'), public: true });
  return dirs.filter((d) => {
    try {
      return fs.statSync(d.dir).isDirectory();
    } catch {
      return false;
    }
  });
}

function allCategories() {
  const disabled = new Set(settings.disabledCategories);
  return [...BUILTIN_CATEGORIES.map((c) => ({ ...c, disabled: disabled.has(c.id) && c.id !== 'other' })), ...settings.customCategories.map((c) => ({ ...c, custom: true }))];
}

function compose() {
  const cats = allCategories();
  const active = new Set(cats.filter((c) => !c.disabled).map((c) => c.id));
  const items = lastScan.items.map((it) => {
    let cat = settings.assignments[it.path];
    let manual = false;
    if (cat && active.has(cat)) manual = true;
    else {
      cat = it.autoCategory;
      if (!active.has(cat)) cat = it.isDir ? 'folders' : it.kind === 'shortcut' ? 'apps' : 'other';
      if (!active.has(cat)) cat = 'other';
    }
    return { ...it, category: cat, manual };
  });
  return {
    items,
    categories: cats,
    families: lastScan.families,
    duplicates: lastScan.duplicates,
    scannedAt,
    desktopPaths: desktopDirs().map((d) => d.dir),
    iconsHidden: iconsHiddenNow,
    scanning,
  };
}

function broadcast(channel, payload) {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(channel, payload);
}
function broadcastSnapshot() {
  broadcast('snapshot', compose());
  rebuildTray();
}

async function doScan() {
  if (scanning) {
    scanQueued = true;
    return;
  }
  scanning = true;
  broadcast('scanning', true);
  try {
    const r = await analyzer.scan({ dirs: desktopDirs(), settings });
    lastScan = r;
    scannedAt = Date.now();
  } catch (e) {
    log('scan error', e);
  } finally {
    scanning = false;
    broadcast('scanning', false);
    broadcastSnapshot();
    if (scanQueued) {
      scanQueued = false;
      setTimeout(doScan, 300);
    }
  }
}

let watchers = [];
let debounce = null;
function startWatching() {
  for (const w of watchers) {
    try {
      w.close();
    } catch {}
  }
  watchers = [];
  for (const d of desktopDirs()) {
    try {
      const w = fs.watch(d.dir, { persistent: false }, () => {
        clearTimeout(debounce);
        debounce = setTimeout(doScan, 700);
      });
      w.on('error', () => {});
      watchers.push(w);
    } catch (e) {
      log('watch error', d.dir, e.message);
    }
  }
}

/* ----------------------------- duvar kâğıdı ----------------------------- */
let wallpaperPath = '';
let wallpaperStamp = 0;
function regWallpaper() {
  return new Promise((resolve) => {
    if (!IS_WIN) return resolve('');
    execFile('reg', ['query', 'HKCU\\Control Panel\\Desktop', '/v', 'WallPaper'], { windowsHide: true }, (err, out) => {
      const m = !err && /REG_SZ\s+(.+)/.exec(String(out));
      resolve(m ? m[1].trim() : '');
    });
  });
}
async function refreshWallpaper(notify) {
  let p = '';
  if (IS_WIN) {
    const t = path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Themes', 'TranscodedWallpaper');
    if (fs.existsSync(t)) p = t;
  }
  if (!p) {
    const r = await regWallpaper();
    if (r && fs.existsSync(r)) p = r;
  }
  let stamp = 0;
  try {
    stamp = p ? fs.statSync(p).mtimeMs : 0;
  } catch {}
  if (p !== wallpaperPath || stamp !== wallpaperStamp) {
    wallpaperPath = p;
    wallpaperStamp = stamp;
    if (notify) broadcast('wallpaper', wallpaperUrl());
  }
}
const wallpaperUrl = () => (wallpaperPath ? `app://mog/__wallpaper?t=${Math.round(wallpaperStamp)}` : '');

/* --------------------------------- pencereler --------------------------------- */
let mainWin = null;
let overlayWin = null;
let tray = null;
let quitting = false;
const isWin11 = IS_WIN && parseInt(os.release().split('.')[2] || '0', 10) >= 22000;

const webPrefs = { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, backgroundThrottling: true };

function lockNavigation(win) {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('app://')) e.preventDefault();
  });
  win.on('session-end', () => restoreIconsSync());
}

function createMainWindow(page) {
  if (mainWin && !mainWin.isDestroyed()) {
    if (mainWin.isMinimized()) mainWin.restore();
    mainWin.show();
    mainWin.focus();
    if (page) mainWin.webContents.send('navigate', page);
    return mainWin;
  }
  mainWin = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 920,
    minHeight: 620,
    show: false,
    title: APP_NAME,
    icon: ICON_PATH,
    backgroundColor: isWin11 ? '#00000000' : '#0f1420',
    ...(isWin11 ? { backgroundMaterial: 'mica' } : {}),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#e5e7eb', height: 44 },
    webPreferences: webPrefs,
  });
  lockNavigation(mainWin);
  mainWin.setMenuBarVisibility(false);
  mainWin.loadURL('app://mog/index.html#/' + (page || ''));
  mainWin.once('ready-to-show', () => mainWin.show());
  mainWin.on('close', (e) => {
    if (!quitting && settings.closeToTray && tray) {
      e.preventDefault();
      mainWin.hide();
    }
  });
  mainWin.on('closed', () => (mainWin = null));
  return mainWin;
}

let overlayCrashes = [];
function createOverlay() {
  if (overlayWin && !overlayWin.isDestroyed()) return;
  const disp = screen.getPrimaryDisplay();
  const wa = disp.workArea;
  overlayWin = new BrowserWindow({
    x: wa.x,
    y: wa.y,
    width: wa.width,
    height: wa.height,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    show: false,
    thickFrame: false,
    backgroundColor: '#00000000',
    title: APP_NAME + ' Masaüstü',
    type: IS_WIN ? 'toolbar' : undefined,
    webPreferences: webPrefs,
  });
  lockNavigation(overlayWin);
  overlayWin.setIgnoreMouseEvents(true, { forward: true });
  overlayWin.loadURL('app://mog/index.html#/desktop');
  overlayWin.once('ready-to-show', () => {
    overlayWin.showInactive();
    native.sendToBottom(overlayWin);
  });
  // Gerçek masaüstü davranışı: etkileşimden sonra her zaman diğer pencerelerin altına in.
  const down = () => setTimeout(() => native.sendToBottom(overlayWin), 0);
  overlayWin.on('focus', down);
  overlayWin.on('show', down);
  overlayWin.webContents.on('render-process-gone', (_e, d) => {
    log('overlay render gone', d);
    const now = Date.now();
    overlayCrashes = overlayCrashes.filter((t) => now - t < 60000).concat(now);
    if (overlayCrashes.length >= 3) {
      settings.overlayEnabled = false;
      saveSettings();
      destroyOverlay();
      applyIconPolicy();
      createMainWindow('settings');
      dialog.showErrorBox(APP_NAME, 'Masaüstü paneli tekrar tekrar çöktü. Güvenlik için panel kapatıldı ve Windows masaüstü simgeleri geri getirildi.');
    } else {
      restoreIconsSync();
      iconsHiddenNow = false;
      destroyOverlay();
      setTimeout(() => {
        createOverlay();
        applyIconPolicy();
      }, 800);
    }
  });
  overlayWin.on('closed', () => (overlayWin = null));
}
function destroyOverlay() {
  if (overlayWin && !overlayWin.isDestroyed()) overlayWin.destroy();
  overlayWin = null;
}
function syncOverlay() {
  if (settings.overlayEnabled) createOverlay();
  else destroyOverlay();
}
function fitOverlay() {
  if (overlayWin && !overlayWin.isDestroyed()) {
    overlayWin.setBounds(screen.getPrimaryDisplay().workArea);
    native.sendToBottom(overlayWin);
    overlayWin.webContents.send('wallpaper', wallpaperUrl());
  }
}

/* ---------------------------------- tepsi ---------------------------------- */
function rebuildTray() {
  if (!tray) return;
  const snap = lastScan.items.length;
  const menu = Menu.buildFromTemplate([
    { label: `${APP_NAME} — ${snap} öğe`, enabled: false },
    { type: 'separator' },
    { label: settings.overlayEnabled ? 'Masaüstü panellerini gizle' : 'Masaüstü panellerini göster', click: () => updateSettings({ overlayEnabled: !settings.overlayEnabled }) },
    { label: 'Şimdi tara', click: () => doScan() },
    { label: 'Yönetim penceresini aç', click: () => createMainWindow('') },
    {
      label: 'Kategorileri aç',
      submenu: allCategories()
        .filter((c) => !c.disabled)
        .map((c) => ({ label: c.name, click: () => createMainWindow('categories/' + c.id) })),
    },
    { label: 'Ayarlar', click: () => createMainWindow('settings') },
    { type: 'separator' },
    { label: 'Windows simgelerini şimdi geri getir (acil)', click: () => emergencyRestore() },
    { type: 'separator' },
    { label: 'Çıkış', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
}
function createTray() {
  try {
    tray = new Tray(nativeImage.createFromPath(TRAY_PATH));
    tray.setToolTip(APP_NAME);
    tray.on('click', () => createMainWindow(''));
    rebuildTray();
  } catch (e) {
    log('tray error', e);
  }
}
async function emergencyRestore() {
  const r = await runPs('ForceShow');
  iconsHiddenNow = false;
  settings.hideIcons = false;
  saveSettings();
  broadcast('settings', settings);
  broadcastSnapshot();
  return r;
}

/* --------------------------------- ayarlar akışı --------------------------------- */
function applyLoginItem() {
  if (!app.isPackaged || !IS_WIN) return;
  try {
    app.setLoginItemSettings({ openAtLogin: !!settings.autoStart, args: ['--hidden'], name: APP_NAME });
  } catch (e) {
    log('login item error', e);
  }
}
async function updateSettings(patch) {
  const prev = settings;
  settings = { ...settings, ...patch };
  saveSettings();
  broadcast('settings', settings);
  const rescanKeys = ['rules', 'contentAnalysis', 'ignoredPatterns'];
  if (rescanKeys.some((k) => k in patch && JSON.stringify(prev[k]) !== JSON.stringify(patch[k]))) doScan();
  else if (['customCategories', 'disabledCategories', 'assignments'].some((k) => k in patch)) broadcastSnapshot();
  if ('autoStart' in patch) applyLoginItem();
  if ('overlayEnabled' in patch) syncOverlay();
  if ('overlayEnabled' in patch || 'hideIcons' in patch) await applyIconPolicy();
  rebuildTray();
  return settings;
}

/* ------------------------------ güvenli dosya işlemleri ------------------------------ */
function known(p) {
  if (typeof p !== 'string') return false;
  const r = path.resolve(p);
  return lastScan.items.some((i) => path.resolve(i.path) === r);
}
const iconCache = new Map();
async function getIcon(p) {
  const it = lastScan.items.find((i) => i.path === p);
  if (!it) return '';
  const key = p + '|' + it.mtime;
  if (iconCache.has(key)) return iconCache.get(key);
  let url = '';
  try {
    if (!it.isDir && ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'mp4', 'mkv', 'avi', 'mov', 'pdf'].includes(it.ext) && nativeImage.createThumbnailFromPath && it.size < 60 * 1024 * 1024) {
      try {
        url = (await nativeImage.createThumbnailFromPath(p, { width: 96, height: 96 })).toDataURL();
      } catch {}
    }
    if (!url) url = (await app.getFileIcon(p, { size: 'large' })).toDataURL();
  } catch {}
  if (iconCache.size > 600) iconCache.delete(iconCache.keys().next().value);
  iconCache.set(key, url);
  return url;
}

function registerIpc() {
  ipcMain.handle('env:get', () => {
    const d = screen.getPrimaryDisplay();
    return {
      platform: process.platform,
      isWin11,
      packaged: app.isPackaged,
      version: app.getVersion(),
      wallpaper: wallpaperUrl(),
      display: { bounds: d.bounds, workArea: d.workArea, scale: d.scaleFactor },
      hasNativeLayer: IS_WIN,
      userData: USER_DATA,
      loginItem: app.isPackaged ? app.getLoginItemSettings().openAtLogin : false,
    };
  });
  ipcMain.handle('snapshot:get', () => compose());
  ipcMain.handle('snapshot:rescan', async () => {
    await doScan();
    return compose();
  });
  ipcMain.handle('settings:get', () => settings);
  ipcMain.handle('settings:set', (_e, patch) => (patch && typeof patch === 'object' ? updateSettings(patch) : settings));
  ipcMain.handle('file:open', async (_e, p) => {
    if (!known(p)) return 'Bilinmeyen yol';
    return shell.openPath(p);
  });
  ipcMain.handle('file:reveal', (_e, p) => {
    if (known(p)) shell.showItemInFolder(p);
  });
  ipcMain.handle('file:rename', async (_e, p, newName) => {
    if (!known(p)) return { ok: false, error: 'Bilinmeyen yol' };
    const name = String(newName || '').trim();
    if (!name || /[\\/:*?"<>|]/.test(name) || /[. ]$/.test(name) || /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(name)) return { ok: false, error: 'Geçersiz dosya adı' };
    const dest = path.join(path.dirname(p), name);
    if (fs.existsSync(dest) && dest.toLowerCase() !== p.toLowerCase()) return { ok: false, error: 'Bu adla bir öğe zaten var' };
    try {
      await fs.promises.rename(p, dest);
      if (settings.assignments[p]) {
        const a = { ...settings.assignments };
        a[dest] = a[p];
        delete a[p];
        await updateSettings({ assignments: a });
      }
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });
  ipcMain.handle('file:trash', async (_e, p) => {
    if (!known(p)) return { ok: false, error: 'Bilinmeyen yol' };
    const { response } = await dialog.showMessageBox({ type: 'warning', buttons: ['Geri Dönüşüm Kutusuna Gönder', 'Vazgeç'], defaultId: 1, cancelId: 1, title: APP_NAME, message: `"${path.basename(p)}" geri dönüşüm kutusuna gönderilsin mi?`, detail: 'Dosya kalıcı olarak silinmez; geri dönüşüm kutusundan geri alınabilir.' });
    if (response !== 0) return { ok: false, cancelled: true };
    try {
      await shell.trashItem(p);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });
  ipcMain.handle('file:assign', (_e, p, cat) => {
    if (!known(p)) return false;
    const a = { ...settings.assignments };
    if (cat) a[p] = cat;
    else delete a[p];
    updateSettings({ assignments: a });
    return true;
  });
  ipcMain.handle('file:import', async (_e, paths, cat) => {
    // Dışarıdan bırakılan öğeler masaüstü klasörüne KOPYALANIR (orijinal dokunulmaz).
    const dirs = desktopDirs();
    const target = dirs[0] && dirs[0].dir;
    if (!target || !Array.isArray(paths)) return { ok: false };
    const assign = { ...settings.assignments };
    let n = 0;
    for (const src of paths.slice(0, 200)) {
      try {
        if (typeof src !== 'string' || !path.isAbsolute(src)) continue;
        const inDesktop = dirs.some((d) => path.resolve(path.dirname(src)).toLowerCase() === path.resolve(d.dir).toLowerCase());
        let finalPath = src;
        if (!inDesktop) {
          let dest = path.join(target, path.basename(src));
          let i = 1;
          while (fs.existsSync(dest)) {
            const ext = path.extname(src);
            dest = path.join(target, `${path.basename(src, ext)} (${i++})${ext}`);
          }
          await fs.promises.cp(src, dest, { recursive: true, errorOnExist: true });
          finalPath = dest;
        }
        if (cat) assign[finalPath] = cat;
        n++;
      } catch (e) {
        log('import error', e.message);
      }
    }
    settings.assignments = assign;
    saveSettings();
    await doScan();
    return { ok: true, count: n };
  });
  ipcMain.handle('icon:get', (_e, p) => getIcon(p));
  ipcMain.on('overlay:ignore-mouse', (e, ignore) => {
    if (overlayWin && !overlayWin.isDestroyed() && e.sender === overlayWin.webContents) overlayWin.setIgnoreMouseEvents(!!ignore, { forward: true });
  });
  ipcMain.handle('win:show-main', (_e, page) => {
    createMainWindow(page || '');
  });
  ipcMain.handle('app:quit', () => app.quit());
  ipcMain.handle('desktop:restore', () => emergencyRestore());
  ipcMain.handle('app:open-logs', () => shell.openPath(LOG_DIR));
  ipcMain.handle('update:check', () => checkUpdates());
  ipcMain.handle('update:download', async () => {
    try {
      await updater().downloadUpdate();
    } catch (e) {
      sendUpdate({ status: 'error', message: e.message });
    }
  });
  ipcMain.handle('update:install', () => {
    quitting = true;
    restoreIconsSync();
    updater().quitAndInstall(false, true);
  });
}

/* --------------------------------- güncelleme --------------------------------- */
let _updater = null;
function updater() {
  if (_updater) return _updater;
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = false;
  autoUpdater.logger = null;
  autoUpdater.on('update-available', (i) => sendUpdate({ status: 'available', version: i.version }));
  autoUpdater.on('update-not-available', () => sendUpdate({ status: 'latest' }));
  autoUpdater.on('download-progress', (p) => sendUpdate({ status: 'downloading', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (i) => sendUpdate({ status: 'ready', version: i.version }));
  autoUpdater.on('error', (e) => sendUpdate({ status: 'error', message: String(e && e.message ? e.message : e).slice(0, 200) }));
  _updater = autoUpdater;
  return autoUpdater;
}
function sendUpdate(s) {
  broadcast('update:status', s);
}
async function checkUpdates() {
  if (!app.isPackaged) return sendUpdate({ status: 'dev' });
  if (!/^https:\/\//i.test(settings.updateUrl || '')) return sendUpdate({ status: 'no-url' });
  try {
    const u = updater();
    u.setFeedURL({ provider: 'generic', url: settings.updateUrl });
    sendUpdate({ status: 'checking' });
    await u.checkForUpdates();
  } catch (e) {
    sendUpdate({ status: 'error', message: e.message });
  }
}

/* ----------------------------- uygulama yaşam döngüsü ----------------------------- */
const crashFile = path.join(USER_DATA, 'crashes.json');
function fatal(err) {
  log('FATAL', err);
  restoreIconsSync();
  try {
    let c = [];
    try {
      c = JSON.parse(fs.readFileSync(crashFile, 'utf8'));
    } catch {}
    const now = Date.now();
    c = c.filter((t) => now - t < 10 * 60000).concat(now);
    fs.writeFileSync(crashFile, JSON.stringify(c));
    if (c.length < 3) app.relaunch({ args: process.argv.slice(1) });
    else {
      settings.overlayEnabled = false;
      fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
    }
  } catch {}
  app.exit(1);
}
process.on('uncaughtException', fatal);
process.on('unhandledRejection', (e) => log('unhandledRejection', e));

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => createMainWindow(''));

  app.whenReady().then(async () => {
    loadSettings();
    // CSP + yerel protokol: Arayüz dışarıya hiçbir istek yapamaz.
    protocol.handle('app', async (req) => {
      const u = new URL(req.url);
      const headers = {
        'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'",
      };
      try {
        if (u.pathname === '/__wallpaper') {
          if (!wallpaperPath) return new Response('', { status: 404 });
          return new Response(await fs.promises.readFile(wallpaperPath), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'no-store' } });
        }
        let rel = decodeURIComponent(u.pathname);
        if (rel === '/' || rel === '') rel = '/index.html';
        const file = path.normalize(path.join(DIST, rel));
        if (!file.startsWith(DIST)) return new Response('forbidden', { status: 403 });
        const ext = path.extname(file).toLowerCase();
        const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2' };
        return new Response(await fs.promises.readFile(file), { headers: { ...headers, 'content-type': types[ext] || 'application/octet-stream' } });
      } catch {
        return new Response('not found', { status: 404 });
      }
    });

    registerIpc();
    createTray();
    applyLoginItem();
    await refreshWallpaper(false);
    syncOverlay();
    if (!START_HIDDEN || settings.firstRun) createMainWindow('');
    if (settings.firstRun) {
      settings.firstRun = false;
      saveSettings();
    }
    startWatching();
    doScan();
    applyIconPolicy();
    setInterval(() => refreshWallpaper(true), 30000).unref();
    if (settings.autoUpdate) setTimeout(checkUpdates, 15000);

    screen.on('display-metrics-changed', fitOverlay);
    screen.on('display-added', fitOverlay);
    screen.on('display-removed', fitOverlay);
  });

  let restoredOnQuit = false;
  app.on('before-quit', () => {
    quitting = true;
    if (!restoredOnQuit) {
      restoredOnQuit = true;
      restoreIconsSync(); // Çıkışta orijinal simgeleri geri getir
    }
  });
  app.on('window-all-closed', () => {
    /* tepside çalışmaya devam et */
  });
}
