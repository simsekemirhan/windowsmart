import type { Category, DupGroup, Env, Family, FileItem, MogApi, Settings, Snapshot, UpdateStatus } from '../types';

/**
 * Tarayıcı önizleme modu: Gerçek Windows uygulamasının dışında (ör. tarayıcıda) arayüzü
 * örnek verilerle gösterir. Gerçek tarama / masaüstü entegrasyonu yalnızca kurulu uygulamada çalışır.
 */
const CATS: Category[] = [
  { id: 'wordpress', name: 'WordPress', color: '#3b82f6', icon: 'globe' },
  { id: 'web', name: 'Web Projeleri', color: '#06b6d4', icon: 'layout' },
  { id: 'mogstats', name: 'MOG STATS', color: '#f59e0b', icon: 'chart' },
  { id: 'code', name: 'Yazılım & Kod', color: '#8b5cf6', icon: 'code' },
  { id: 'games', name: 'Oyunlar', color: '#ef4444', icon: 'gamepad' },
  { id: 'documents', name: 'Belgeler', color: '#38bdf8', icon: 'file' },
  { id: 'images', name: 'Görseller', color: '#22c55e', icon: 'image' },
  { id: 'videos', name: 'Videolar', color: '#ec4899', icon: 'video' },
  { id: 'audio', name: 'Müzik & Ses', color: '#a855f7', icon: 'music' },
  { id: 'archives', name: 'Arşivler', color: '#eab308', icon: 'archive' },
  { id: 'installers', name: 'Kurulum Dosyaları', color: '#14b8a6', icon: 'download' },
  { id: 'apps', name: 'Uygulamalar & Kısayollar', color: '#60a5fa', icon: 'app' },
  { id: 'folders', name: 'Klasörler', color: '#f97316', icon: 'folder' },
  { id: 'other', name: 'Diğer', color: '#94a3b8', icon: 'more' },
];

// ad, kategori, dir?, boyut(KB), yaş(gün), sebep, aile, sürüm, snippet
type Spec = [string, string, boolean, number, number, string, string?, string?, string?];
const SPECS: Spec[] = [
  ['klinik-site', 'wordpress', true, 0, 2, 'wp-config / wp-content yapısı bulundu', 'klinik site', 'v3'],
  ['klinik-site-v2', 'wordpress', true, 0, 40, 'wp-config / wp-content yapısı bulundu', 'klinik site', 'v2'],
  ['klinik-site-v1.zip', 'wordpress', false, 184000, 95, 'Aynı proje ailesi: "klinik-site" ile ilişkili', 'klinik site', 'v1'],
  ['yedek-wp-2024.wpress', 'wordpress', false, 512000, 61, 'All-in-One WP Migration yedeği'],
  ['restoran-tema', 'wordpress', true, 0, 12, 'WordPress tema başlığı bulundu', 'restoran tema', 'v1'],
  ['portfolio-react', 'web', true, 0, 4, 'package.json: web paketleri (react, vite, tailwindcss)', 'portfolio react', 'v2'],
  ['portfolio-react-v1.zip', 'web', false, 42000, 33, 'Arşiv içinde web projesi (package.json, src/)', 'portfolio react', 'v1'],
  ['landing-page', 'web', true, 0, 18, 'index.html / vite yapılandırması bulundu'],
  ['index.html', 'web', false, 12, 6, '.html web dosyası'],
  ['MOG STATS', 'mogstats', true, 0, 1, 'package.json adı MOG STATS', 'mog stats', 'v4'],
  ['MOG STATS v3', 'mogstats', true, 0, 24, 'Ad "MOG STATS" içeriyor', 'mog stats', 'v3'],
  ['MOG STATS v2.zip', 'mogstats', false, 96000, 70, 'Arşiv içinde MOG STATS dosyaları', 'mog stats', 'v2'],
  ['mog-stats-rapor.xlsx', 'mogstats', false, 820, 3, 'Ad "MOG STATS" içeriyor'],
  ['mog-notlar.txt', 'mogstats', false, 4, 5, 'İçerik: "MOG STATS" ifadesi bulundu', undefined, undefined, 'MOG STATS yol haritası: canlı maç verisi, oyuncu kartları ve sezon karşılaştırma ekranı.'],
  ['api-server', 'code', true, 0, 9, 'Yazılım proje dosyaları (.git/.sln/…) bulundu'],
  ['script.py', 'code', false, 6, 20, '.py kod dosyası'],
  ['Steam.url', 'games', false, 1, 120, 'Kısayol hedefi bir oyun kütüphanesinde'],
  ['Valorant.lnk', 'games', false, 2, 90, 'Ad oyun/oyun platformu ile eşleşti'],
  ['Minecraft Launcher.lnk', 'games', false, 2, 80, 'Ad oyun/oyun platformu ile eşleşti'],
  ['Cyberpunk 2077.lnk', 'games', false, 2, 45, 'Kısayol hedefi bir oyun kütüphanesinde'],
  ['Epic Games Launcher.lnk', 'games', false, 2, 130, 'Ad oyun/oyun platformu ile eşleşti'],
  ['Sözleşme.pdf', 'documents', false, 640, 8, '.pdf belge dosyası'],
  ['Fatura-Mart.pdf', 'documents', false, 310, 22, '.pdf belge dosyası', 'fatura', 'mart'],
  ['Fatura-Nisan.pdf', 'documents', false, 295, 6, '.pdf belge dosyası', 'fatura', 'nisan'],
  ['Teklif_v1.docx', 'documents', false, 88, 30, '.docx belge dosyası', 'teklif', 'v1'],
  ['Teklif_v2.docx', 'documents', false, 91, 14, '.docx belge dosyası', 'teklif', 'v2'],
  ['Teklif_final.docx', 'documents', false, 92, 2, '.docx belge dosyası', 'teklif', 'final'],
  ['bütçe.xlsx', 'documents', false, 140, 11, '.xlsx belge dosyası'],
  ['notlar.txt', 'documents', false, 2, 1, '.txt belge dosyası', undefined, undefined, 'Pazartesi toplantısı: yeni panel tasarımı, kategori renkleri, sürüm ilişkilendirme…'],
  ['Ekran görüntüsü 1.png', 'images', false, 1200, 1, '.png görsel dosyası'],
  ['Ekran görüntüsü 2.png', 'images', false, 1100, 1, '.png görsel dosyası'],
  ['logo.svg', 'images', false, 18, 50, '.svg görsel dosyası'],
  ['banner.jpg', 'images', false, 2400, 16, '.jpg görsel dosyası'],
  ['Tatil Fotoğrafları', 'images', true, 0, 140, "İçeriğin %100'ü görsel"],
  ['tanıtım.mp4', 'videos', false, 84000, 12, '.mp4 video dosyası'],
  ['ders-kaydı.mkv', 'videos', false, 410000, 44, '.mkv video dosyası'],
  ['playlist.mp3', 'audio', false, 7200, 66, '.mp3 ses dosyası'],
  ['proje-dosyalari.rar', 'archives', false, 220000, 10, '.rar arşivi'],
  ['fotograflar.7z', 'archives', false, 640000, 200, '.7z arşivi'],
  ['Chrome-Setup.exe', 'installers', false, 1400, 7, 'Kurulum dosyası adı (setup/install)'],
  ['node-v22-x64.msi', 'installers', false, 31000, 28, 'Windows kurulum paketi'],
  ['Visual Studio Code.lnk', 'apps', false, 2, 300, 'Kısayol / uygulama'],
  ['Google Chrome.lnk', 'apps', false, 2, 300, 'Kısayol / uygulama'],
  ['Discord.lnk', 'apps', false, 2, 250, 'Kısayol / uygulama'],
  ['Spotify.lnk', 'apps', false, 2, 250, 'Kısayol / uygulama'],
  ['Yeni klasör', 'folders', true, 0, 3, 'Genel klasör'],
  ['İş Arşivi', 'folders', true, 0, 180, 'Genel klasör'],
  ['rastgele.dat', 'other', false, 5, 90, 'Tanınan bir desen bulunamadı'],
];

const DEFAULTS: Settings = {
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
  firstRun: false,
};

export function createDemoApi(): { api: MogApi; env: Env } {
  let settings: Settings = { ...DEFAULTS };
  const base = 'C:\\Users\\Kullanıcı\\Desktop\\';
  const now = Date.now();
  const raw: FileItem[] = SPECS.map(([name, cat, dir, kb, age, why, fam, ver, snip]) => {
    const ext = dir || !name.includes('.') ? '' : name.split('.').pop()!.toLowerCase();
    const kind: FileItem['kind'] = dir ? 'folder' : ['lnk', 'url'].includes(ext) ? 'shortcut' : ext === 'exe' ? 'app' : ['zip', 'rar', '7z'].includes(ext) ? 'archive' : 'file';
    return {
      id: base + name,
      path: base + name,
      name,
      base: dir ? name : name.replace(/\.[^.]+$/, ''),
      ext,
      isDir: dir,
      size: kb * 1024,
      mtime: now - age * 86400000,
      kind,
      tags: cat === 'mogstats' ? ['mog-stats'] : cat === 'wordpress' ? ['wordpress'] : [],
      reasons: [why],
      score: 8,
      autoCategory: cat,
      category: cat,
      manual: false,
      familyId: fam ? 'fam:' + fam : undefined,
      version: ver,
      snippet: snip,
    };
  });
  const families: Family[] = [];
  for (const it of raw) {
    if (!it.familyId) continue;
    let f = families.find((x) => x.id === it.familyId);
    if (!f) families.push((f = { id: it.familyId, key: it.familyId.slice(4), name: it.familyId.slice(4), categoryId: it.autoCategory, members: [] }));
    f.members.push(it.id);
  }
  const duplicates: DupGroup[] = [
    { id: 'd1', size: 1200 * 1024, items: [base + 'Ekran görüntüsü 1.png', base + 'Ekran görüntüsü 2.png'] },
    { id: 'd2', size: 88 * 1024, items: [base + 'Teklif_v1.docx', base + 'Teklif_v2.docx'] },
  ];
  const listeners = { snap: new Set<(s: Snapshot) => void>(), set: new Set<(s: Settings) => void>() };

  const compose = (): Snapshot => {
    const cats: Category[] = [...CATS.map((c) => ({ ...c, disabled: settings.disabledCategories.includes(c.id) })), ...settings.customCategories.map((c) => ({ ...c, custom: true }))];
    const active = new Set(cats.filter((c) => !c.disabled).map((c) => c.id));
    const items = raw.map((it) => {
      const a = settings.assignments[it.path];
      if (a && active.has(a)) return { ...it, category: a, manual: true };
      return { ...it, category: active.has(it.autoCategory) ? it.autoCategory : 'other', manual: false };
    });
    return { items, categories: cats, families, duplicates, scannedAt: now - 120000, desktopPaths: [base.slice(0, -1)], iconsHidden: true, scanning: false };
  };
  const emit = () => {
    const s = compose();
    listeners.snap.forEach((f) => f(s));
    listeners.set.forEach((f) => f(settings));
  };
  const sub = <T,>(set: Set<(v: T) => void>) => (cb: (v: T) => void) => {
    set.add(cb);
    return () => void set.delete(cb);
  };
  const none = () => () => {};

  const api: MogApi = {
    isDesktopApp: false,
    getEnv: async () => env,
    getSnapshot: async () => compose(),
    rescan: async () => {
      await new Promise((r) => setTimeout(r, 700));
      return compose();
    },
    getSettings: async () => settings,
    setSettings: async (patch) => {
      settings = { ...settings, ...patch };
      emit();
      return settings;
    },
    open: async () => {},
    reveal: async () => {},
    rename: async (p, name) => {
      const it = raw.find((r) => r.path === p);
      if (!it) return { ok: false, error: 'Bulunamadı' };
      it.name = name;
      it.base = it.isDir ? name : name.replace(/\.[^.]+$/, '');
      it.id = it.path;
      emit();
      return { ok: true };
    },
    trash: async () => ({ ok: false, cancelled: true }),
    assign: async (p, cat) => {
      const a = { ...settings.assignments };
      if (cat) a[p] = cat;
      else delete a[p];
      settings = { ...settings, assignments: a };
      emit();
      return true;
    },
    importFiles: async () => ({ ok: true, count: 0 }),
    getIcon: async () => '',
    pathForFile: () => '',
    setIgnoreMouse: () => {},
    showMain: async () => {},
    quit: async () => {},
    restoreDesktop: async () => {},
    checkUpdates: async () => {},
    downloadUpdate: async () => {},
    installUpdate: async () => {},
    openLogs: async () => {},
    onSnapshot: sub(listeners.snap),
    onSettings: sub(listeners.set),
    onWallpaper: none,
    onNavigate: none,
    onUpdate: (cb: (u: UpdateStatus) => void) => {
      void cb;
      return () => {};
    },
    onScanning: none,
  };
  const env: Env = {
    platform: 'preview',
    isWin11: false,
    packaged: false,
    version: '1.0.0',
    wallpaper: '',
    display: { bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 }, scale: 1 },
    hasNativeLayer: false,
    userData: '',
    loginItem: false,
    demo: true,
  };
  return { api, env };
}
