export interface FileItem {
  id: string;
  path: string;
  name: string;
  base: string;
  ext: string;
  isDir: boolean;
  size: number;
  mtime: number;
  kind: 'file' | 'folder' | 'shortcut' | 'app' | 'archive';
  target?: string;
  public?: boolean;
  snippet?: string;
  tags: string[];
  reasons: string[];
  score: number;
  autoCategory: string;
  category: string;
  manual: boolean;
  familyId?: string;
  version?: string;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  icon: string;
  custom?: boolean;
  disabled?: boolean;
}

export interface Family {
  id: string;
  name: string;
  key: string;
  categoryId: string;
  members: string[];
}

export interface DupGroup {
  id: string;
  size: number;
  items: string[];
}

export interface Snapshot {
  items: FileItem[];
  categories: Category[];
  families: Family[];
  duplicates: DupGroup[];
  scannedAt: number;
  desktopPaths: string[];
  iconsHidden: boolean;
  scanning: boolean;
}

export interface Rule {
  id: string;
  kind: 'name' | 'ext' | 'content';
  value: string;
  categoryId: string;
  enabled?: boolean;
}

export interface Layout {
  x: number;
  y: number;
  w: number;
  h: number;
  collapsed?: boolean;
}

export interface Settings {
  overlayEnabled: boolean;
  hideIcons: boolean;
  autoStart: boolean;
  closeToTray: boolean;
  watchdog: boolean;
  accent: string;
  glass: number;
  blur: number;
  theme: 'dark' | 'light';
  panelView: 'grid' | 'list';
  contentAnalysis: boolean;
  ignoredPatterns: string[];
  rules: Rule[];
  customCategories: Category[];
  disabledCategories: string[];
  assignments: Record<string, string>;
  layouts: Record<string, Layout>;
  updateUrl: string;
  autoUpdate: boolean;
  firstRun: boolean;
}

export interface Env {
  platform: string;
  isWin11: boolean;
  packaged: boolean;
  version: string;
  wallpaper: string;
  display: { bounds: Rect; workArea: Rect; scale: number };
  hasNativeLayer: boolean;
  userData: string;
  loginItem: boolean;
  demo?: boolean;
}
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface UpdateStatus {
  status: 'dev' | 'no-url' | 'checking' | 'available' | 'latest' | 'downloading' | 'ready' | 'error';
  version?: string;
  percent?: number;
  message?: string;
}

export interface MogApi {
  isDesktopApp: boolean;
  getEnv(): Promise<Env>;
  getSnapshot(): Promise<Snapshot>;
  rescan(): Promise<Snapshot>;
  getSettings(): Promise<Settings>;
  setSettings(patch: Partial<Settings>): Promise<Settings>;
  open(p: string): Promise<string | void>;
  reveal(p: string): Promise<void>;
  rename(p: string, name: string): Promise<{ ok: boolean; error?: string }>;
  trash(p: string): Promise<{ ok: boolean; error?: string; cancelled?: boolean }>;
  assign(p: string, cat: string | null): Promise<boolean>;
  importFiles(paths: string[], cat?: string): Promise<{ ok: boolean; count?: number }>;
  getIcon(p: string): Promise<string>;
  pathForFile(f: File): string;
  setIgnoreMouse(v: boolean): void;
  showMain(page?: string): Promise<void>;
  quit(): Promise<void>;
  restoreDesktop(): Promise<unknown>;
  checkUpdates(): Promise<void>;
  downloadUpdate(): Promise<void>;
  installUpdate(): Promise<void>;
  openLogs(): Promise<void>;
  onSnapshot(cb: (s: Snapshot) => void): () => void;
  onSettings(cb: (s: Settings) => void): () => void;
  onWallpaper(cb: (url: string) => void): () => void;
  onNavigate(cb: (page: string) => void): () => void;
  onUpdate(cb: (u: UpdateStatus) => void): () => void;
  onScanning(cb: (b: boolean) => void): () => void;
}

declare global {
  interface Window {
    mog?: MogApi;
  }
}
