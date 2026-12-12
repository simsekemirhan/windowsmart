'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const on = (channel) => (cb) => {
  const h = (_e, data) => cb(data);
  ipcRenderer.on(channel, h);
  return () => ipcRenderer.removeListener(channel, h);
};

contextBridge.exposeInMainWorld('mog', {
  isDesktopApp: true,
  getEnv: () => ipcRenderer.invoke('env:get'),
  getSnapshot: () => ipcRenderer.invoke('snapshot:get'),
  rescan: () => ipcRenderer.invoke('snapshot:rescan'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  open: (p) => ipcRenderer.invoke('file:open', p),
  reveal: (p) => ipcRenderer.invoke('file:reveal', p),
  rename: (p, name) => ipcRenderer.invoke('file:rename', p, name),
  trash: (p) => ipcRenderer.invoke('file:trash', p),
  assign: (p, cat) => ipcRenderer.invoke('file:assign', p, cat),
  importFiles: (paths, cat) => ipcRenderer.invoke('file:import', paths, cat),
  getIcon: (p) => ipcRenderer.invoke('icon:get', p),
  pathForFile: (f) => {
    try {
      return webUtils.getPathForFile(f);
    } catch {
      return '';
    }
  },
  setIgnoreMouse: (v) => ipcRenderer.send('overlay:ignore-mouse', !!v),
  showMain: (page) => ipcRenderer.invoke('win:show-main', page),
  quit: () => ipcRenderer.invoke('app:quit'),
  restoreDesktop: () => ipcRenderer.invoke('desktop:restore'),
  checkUpdates: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  openLogs: () => ipcRenderer.invoke('app:open-logs'),
  onSnapshot: on('snapshot'),
  onSettings: on('settings'),
  onWallpaper: on('wallpaper'),
  onNavigate: on('navigate'),
  onUpdate: on('update:status'),
  onScanning: on('scanning'),
});
