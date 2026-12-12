import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Env, MogApi, Settings, Snapshot, UpdateStatus } from '../types';
import { createDemoApi } from './demo';
import { groupByCategory, hexToRgb } from './utils';

interface Ctx {
  api: MogApi;
  env: Env;
  snap: Snapshot;
  settings: Settings;
  scanning: boolean;
  update: UpdateStatus | null;
  wallpaper: string;
  grouped: Map<string, import('../types').FileItem[]>;
  patch: (p: Partial<Settings>) => void;
  rescan: () => Promise<void>;
  toast: (msg: string) => void;
  toastMsg: string;
}

const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => {
  const c = useContext(AppCtx);
  if (!c) throw new Error('AppProvider yok');
  return c;
};

const boot = (() => {
  if (typeof window !== 'undefined' && window.mog) return null;
  return createDemoApi();
})();

export function AppProvider({ children }: { children: ReactNode }) {
  const api = (window.mog ?? boot!.api) as MogApi;
  const [env, setEnv] = useState<Env | null>(boot ? boot.env : null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [scanning, setScanning] = useState(false);
  const [update, setUpdate] = useState<UpdateStatus | null>(null);
  const [wallpaper, setWallpaper] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const toastT = useRef<number>(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [e, s, st] = await Promise.all([api.getEnv(), api.getSnapshot(), api.getSettings()]);
      if (!alive) return;
      setEnv(e);
      setSnap(s);
      setSettings(st);
      setWallpaper(e.wallpaper);
      setScanning(s.scanning);
    })();
    const offs = [api.onSnapshot((s) => setSnap(s)), api.onSettings((s) => setSettings(s)), api.onWallpaper((u) => setWallpaper(u)), api.onUpdate((u) => setUpdate(u)), api.onScanning((b) => setScanning(b))];
    return () => {
      alive = false;
      offs.forEach((o) => o());
    };
  }, [api]);

  // Kişiselleştirme -> CSS değişkenleri
  useEffect(() => {
    if (!settings) return;
    const r = document.documentElement;
    r.style.setProperty('--accent', settings.accent);
    r.style.setProperty('--accent-rgb', hexToRgb(settings.accent));
    r.style.setProperty('--glass', String(settings.glass));
    r.style.setProperty('--blur', settings.blur + 'px');
    r.dataset.theme = settings.theme;
  }, [settings]);

  const patch = useCallback(
    (p: Partial<Settings>) => {
      setSettings((s) => (s ? { ...s, ...p } : s)); // iyimser güncelleme
      api.setSettings(p);
    },
    [api],
  );
  const rescan = useCallback(async () => {
    setScanning(true);
    const s = await api.rescan();
    setSnap(s);
    setScanning(false);
  }, [api]);
  const toast = useCallback((m: string) => {
    setToastMsg(m);
    window.clearTimeout(toastT.current);
    toastT.current = window.setTimeout(() => setToastMsg(''), 2600);
  }, []);

  const grouped = useMemo(() => (snap ? groupByCategory(snap) : new Map()), [snap]);

  if (!env || !snap || !settings) return <div className="grid h-screen place-items-center text-sm text-white/60">Yükleniyor…</div>;
  return <AppCtx.Provider value={{ api, env, snap, settings, scanning, update, wallpaper, grouped, patch, rescan, toast, toastMsg }}>{children}</AppCtx.Provider>;
}
