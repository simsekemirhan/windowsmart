import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AppWindow, Archive, BarChart3, ChevronRight, Code2, Download, FileText, Film, Folder, Gamepad2, Globe, Image as ImageIcon, LayoutTemplate, Music, Ellipsis, Link as LinkIcon, File as FileIcon0, X } from 'lucide-react';
import type { Category, FileItem } from '../types';
import { useApp } from '../lib/store';
import { cn } from '../lib/utils';

/* ------------------------------ ikonlar ------------------------------ */
const CAT_ICONS: Record<string, typeof Globe> = {
  globe: Globe,
  layout: LayoutTemplate,
  chart: BarChart3,
  code: Code2,
  gamepad: Gamepad2,
  file: FileText,
  image: ImageIcon,
  video: Film,
  music: Music,
  archive: Archive,
  download: Download,
  app: AppWindow,
  folder: Folder,
  more: Ellipsis,
};
export const ICON_CHOICES = Object.keys(CAT_ICONS);

export function CategoryIcon({ cat, size = 18, className }: { cat?: Pick<Category, 'icon' | 'color'>; size?: number; className?: string }) {
  const I = (cat && CAT_ICONS[cat.icon]) || Folder;
  return <I size={size} color={cat?.color} className={className} strokeWidth={2} />;
}

const iconCache = new Map<string, string>();
const iconPending = new Map<string, Promise<string>>();

export function FileGlyph({ item, size = 40, color }: { item: FileItem; size?: number; color?: string }) {
  const { api } = useApp();
  const [src, setSrc] = useState(() => iconCache.get(item.path + '|' + item.mtime) || '');
  useEffect(() => {
    if (!api.isDesktopApp) return;
    const key = item.path + '|' + item.mtime;
    if (iconCache.has(key)) return setSrc(iconCache.get(key)!);
    let alive = true;
    let p = iconPending.get(key);
    if (!p) {
      p = api.getIcon(item.path).then((u) => {
        iconCache.set(key, u);
        iconPending.delete(key);
        return u;
      });
      iconPending.set(key, p);
    }
    p.then((u) => alive && setSrc(u));
    return () => {
      alive = false;
    };
  }, [api, item.path, item.mtime]);
  if (src) return <img src={src} width={size} height={size} draggable={false} className="object-contain drop-shadow-md" style={{ width: size, height: size }} />;
  const Ico = item.isDir ? Folder : item.kind === 'shortcut' ? LinkIcon : item.kind === 'archive' ? Archive : ['png', 'jpg', 'jpeg', 'svg', 'gif', 'webp'].includes(item.ext) ? ImageIcon : ['mp4', 'mkv', 'avi', 'mov'].includes(item.ext) ? Film : ['mp3', 'wav', 'flac'].includes(item.ext) ? Music : ['pdf', 'docx', 'doc', 'txt', 'xlsx'].includes(item.ext) ? FileText : item.kind === 'app' ? AppWindow : FileIcon0;
  return (
    <div className="grid place-items-center rounded-xl" style={{ width: size, height: size, background: (color || '#94a3b8') + '26' }}>
      <Ico size={size * 0.55} color={color || '#cbd5e1'} />
    </div>
  );
}

/* ------------------------------ küçük kontroller ------------------------------ */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)} />;
}

export function Row({ title, desc, children, icon }: { title: string; desc?: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex items-center gap-4 py-3">
      {icon && <div className="grid h-9 w-9 flex-none place-items-center rounded-lg bg-white/[0.06] text-white/80">{icon}</div>}
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-medium text-white">{title}</div>
        {desc && <div className="mt-0.5 text-xs leading-relaxed text-white/50">{desc}</div>}
      </div>
      <div className="flex flex-none items-center gap-2">{children}</div>
    </div>
  );
}

/* ------------------------- bağlam menüsü + diyaloglar ------------------------- */
export interface MenuItem {
  label?: string;
  icon?: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
  separator?: boolean;
  submenu?: MenuItem[];
  hint?: string;
}

interface UiApi {
  menu: (x: number, y: number, items: MenuItem[]) => void;
  prompt: (o: { title: string; label?: string; value?: string; confirm?: string; placeholder?: string }) => Promise<string | null>;
  dialog: (render: (close: () => void) => ReactNode) => void;
}
const UiCtx = createContext<UiApi | null>(null);
export const useUi = () => useContext(UiCtx)!;

export function UiProvider({ children }: { children: ReactNode }) {
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const [dlg, setDlg] = useState<((close: () => void) => ReactNode) | null>(null);
  const [pr, setPr] = useState<{ o: Parameters<UiApi['prompt']>[0]; res: (v: string | null) => void } | null>(null);

  useEffect(() => {
    const close = () => setMenu(null);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu(null);
        setDlg(null);
        setPr((p) => (p ? (p.res(null), null) : p));
      }
    };
    window.addEventListener('blur', close);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('blur', close);
      window.removeEventListener('keydown', key);
    };
  }, []);

  const api: UiApi = {
    menu: (x, y, items) => setMenu({ x, y, items }),
    prompt: (o) => new Promise((res) => setPr({ o, res })),
    dialog: (r) => setDlg(() => r),
  };

  return (
    <UiCtx.Provider value={api}>
      {children}
      {menu && <MenuLayer {...menu} onClose={() => setMenu(null)} />}
      {dlg && (
        <Modal onClose={() => setDlg(null)}>{dlg(() => setDlg(null))}</Modal>
      )}
      {pr && (
        <PromptModal
          {...pr.o}
          onDone={(v) => {
            pr.res(v);
            setPr(null);
          }}
        />
      )}
    </UiCtx.Provider>
  );
}

export function Modal({ children, onClose, wide }: { children: ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <div data-solid className="fixed inset-0 z-[100] grid place-items-center bg-black/45 backdrop-blur-[3px]" style={{ animation: 'fadein .15s both' }} onMouseDown={onClose} onContextMenu={(e) => e.preventDefault()}>
      <div className={cn('page-enter max-h-[86vh] overflow-auto rounded-2xl border border-white/12 bg-[#171c2b]/95 p-5 shadow-2xl scroll-thin', wide ? 'w-[620px]' : 'w-[440px]')} style={{ borderColor: 'rgba(255,255,255,.12)' }} onMouseDown={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

function PromptModal({ title, label, value = '', confirm = 'Tamam', placeholder, onDone }: { title: string; label?: string; value?: string; confirm?: string; placeholder?: string; onDone: (v: string | null) => void }) {
  const [v, setV] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const dot = value.lastIndexOf('.');
    el.setSelectionRange(0, dot > 0 ? dot : value.length);
  }, [value]);
  return (
    <Modal onClose={() => onDone(null)}>
      <div className="mb-1 flex items-center justify-between">
        <h3 className="text-base font-semibold text-white">{title}</h3>
        <button className="btn btn-icon !h-7 !w-7 !bg-transparent !border-transparent" onClick={() => onDone(null)}>
          <X size={15} />
        </button>
      </div>
      {label && <p className="mb-3 text-xs text-white/55">{label}</p>}
      <input ref={ref} className="input" value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && v.trim() && onDone(v.trim())} />
      <div className="mt-4 flex justify-end gap-2">
        <button className="btn" onClick={() => onDone(null)}>
          Vazgeç
        </button>
        <button className="btn btn-accent" disabled={!v.trim()} onClick={() => onDone(v.trim())}>
          {confirm}
        </button>
      </div>
    </Modal>
  );
}

function MenuLayer({ x, y, items, onClose }: { x: number; y: number; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });
  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    setPos({ x: Math.max(6, Math.min(x, window.innerWidth - r.width - 8)), y: Math.max(6, Math.min(y, window.innerHeight - r.height - 8)) });
  }, [x, y]);
  return (
    <div data-solid className="fixed inset-0 z-[110]" onMouseDown={onClose} onContextMenu={(e) => (e.preventDefault(), onClose())}>
      <div ref={ref} className="absolute" style={{ left: pos.x, top: pos.y }} onMouseDown={(e) => e.stopPropagation()}>
        <MenuList items={items} onClose={onClose} flip={pos.x > window.innerWidth - 480} />
      </div>
    </div>
  );
}

function MenuList({ items, onClose, flip }: { items: MenuItem[]; onClose: () => void; flip?: boolean }) {
  const [open, setOpen] = useState(-1);
  return (
    <div className="menu max-h-[70vh]">
      {items.map((it, i) =>
        it.separator ? (
          <div key={i} className="my-1 h-px bg-white/10" />
        ) : (
          <div
            key={i}
            className={cn('menu-item', it.disabled && 'pointer-events-none opacity-40', it.danger && '!text-red-300')}
            onMouseEnter={() => setOpen(it.submenu ? i : -1)}
            onClick={() => {
              if (it.submenu) return;
              onClose();
              it.onClick?.();
            }}
          >
            <span className="grid w-4 place-items-center text-white/70">{it.icon}</span>
            <span className="flex-1 truncate">{it.label}</span>
            {it.hint && <span className="text-[11px] text-white/40">{it.hint}</span>}
            {it.submenu && <ChevronRight size={14} className="text-white/50" />}
            {it.submenu && open === i && (
              <div className="absolute top-[-6px] max-h-[60vh] overflow-auto scroll-thin" style={flip ? { right: '100%', paddingRight: 4 } : { left: '100%', paddingLeft: 4 }}>
                <MenuList items={it.submenu} onClose={onClose} flip={flip} />
              </div>
            )}
          </div>
        ),
      )}
    </div>
  );
}

export function Toast() {
  const { toastMsg } = useApp();
  if (!toastMsg) return null;
  return (
    <div data-solid className="fixed bottom-6 left-1/2 z-[200] -translate-x-1/2 rounded-xl border border-white/15 bg-[#1b2133]/95 px-4 py-2.5 text-[13px] text-white shadow-2xl" style={{ animation: 'pop .2s both' }}>
      {toastMsg}
    </div>
  );
}
