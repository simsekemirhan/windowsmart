'use strict';
/**
 * Küçük, isteğe bağlı Win32 yardımcıları (koffi ile). Yüklenemezse sessizce devre dışı kalır.
 * Amaç: masaüstü panel katmanını diğer pencerelerin ALTINDA tutmak (gerçek masaüstü davranışı).
 */
let user32 = null;
let SetWindowPos = null;

function init() {
  if (process.platform !== 'win32' || SetWindowPos) return !!SetWindowPos;
  try {
    const koffi = require('koffi');
    user32 = koffi.load('user32.dll');
    SetWindowPos = user32.func('bool __stdcall SetWindowPos(intptr hWnd, intptr hWndInsertAfter, int X, int Y, int cx, int cy, uint32 uFlags)');
    return true;
  } catch (e) {
    SetWindowPos = null;
    return false;
  }
}

const HWND_BOTTOM = 1;
const SWP_NOSIZE = 0x1,
  SWP_NOMOVE = 0x2,
  SWP_NOACTIVATE = 0x10;

function hwndOf(win) {
  const b = win.getNativeWindowHandle();
  return b.length >= 8 ? Number(b.readBigUInt64LE(0)) : b.readUInt32LE(0);
}

function sendToBottom(win) {
  if (!win || win.isDestroyed() || !init()) return false;
  try {
    return SetWindowPos(hwndOf(win), HWND_BOTTOM, 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE);
  } catch {
    return false;
  }
}

module.exports = { sendToBottom };
