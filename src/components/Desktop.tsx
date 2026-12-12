import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type PointerEvent as RPointerEvent } from 'react';
import { ChevronDown, ChevronUp, RefreshCw, Search, Settings as SettingsIcon, X } from 'lucide-react';
import type { Category, FileItem, Layout } from '../types';
import { useApp } from '../lib/store';
import { cn, searchItems } from '../lib/utils';
import { useItemActions } from './actions';
import { CategoryIcon, FileGlyph } from './ui';

const PANEL_W = 328;
const GAP = 16;
const TOP = 96;
const MIN_W = 220;
const MIN_H = 110;
const HEAD = 46;

function sortItems(items: FileItem[]): FileItem[] {
  return items.slice().sort((a, b) => {
    const fa = a.familyId || a.base.toLowerCase();
    const fb = b.familyId || b.base.toLowerCase();
    if (fa !== fb) return fa.localeCompare(fb, 'tr');
    return b.mtime - a.mtime;
  });
}

function autoLayout(cats: Category[], counts: Record<string, number>, saved: Record<string, Layout>, W: number, view: 'grid' | 'list') {
  const cols = Math.max(1, Math.floor((W - 48 + GAP) / (PANEL_W + GAP)));
  const bottoms = Array<number>(cols).fill(TOP);
  const xOf = (i: number) => 24 + i * (PANEL_W + GAP);
  const out: Record<string, Layout> = {};
  for (const c of cats) {
    const s = saved[c.id];
    if (!s) continue;
    for (let i = 0; i < cols; i++) if (s.x < xOf(i) + PANEL_W && s.x + s.w > xOf(i)) bottoms[i] = Math.max(bottoms[i], s.y + (s.collapsed ? HEAD : s.h) + GAP);
  }
  for (const c of cats) {
    if (saved[c.id]) {
      out[c.id] = saved[c.id];
      continue;
    }
    const n = counts[c.id] || 0;
    const per = Math.max(1, Math.floor((PANEL_W - 20) / 88));
    const rows = view === 'grid' ? Math.ceil(n / per) * 88 : n * 30;
    const h = Math.max(130, Math.min(HEAD + 20 + rows, 330));
    let best = 0;
    for (let i = 1; i < cols; i++) if (bottoms[i] < bottoms[best]) best = i;
    out[c.id] = { x: xOf(best), y: bottoms[best], w: PANEL_W, h };
    bottoms[best] += h + GAP;
  }
  return out;
}

export function Desktop({ preview }: { preview?: boolean }) {
  const { api, env, snap, settings, wallpaper, grouped, patch, rescan, scanning, toast } = useApp();
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [live, setLive] = useState<Record<string, Layout>>({});
  const [dragId, setDragId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [dropCat, setDropCat] = useState<string | null>(null);
  const actions = useItemActions();

  useEffect(() => {
    const f = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);

  // Gerçek masaüstü katmanı: yalnızca panellerin üstündeyken fare olaylarını yakala
  useEffect(() => {
    if (!api.isDesktopApp || preview) return;
    let ignoring = true;
    const set = (v: boolean) => {
      if (v !== ignoring) {
        ignoring = v;
        api.setIgnoreMouse(v);
      }
    };
    const move = (e: MouseEvent) => set(!(e.target as Element | null)?.closest?.('[data-solid]'));
    const leave = () => set(true);
    document.addEventListener('mousemove', move, { passive: true });
    document.addEventListener('mouseleave', leave);
    return () => {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseleave', leave);
    };
  }, [api, preview]);

  const cats = useMemo(() => snap.categories.filter((c) => !c.disabled && ((grouped.get(c.id)?.length ?? 0) > 0 || c.custom)), [snap.categories, grouped]);
  const counts = useMemo(() => Object.fromEntries(cats.map((c) => [c.id, grouped.get(c.id)?.length ?? 0])), [cats, grouped]);
  const layouts = useMemo(() => autoLayout(cats, counts, settings.layouts, size.w, settings.panelView), [cats, counts, settings.layouts, settings.panelView, size]);

  const commit = useCallback(
    (id: string, l: Layout) => {
      patch({ layouts: { ...settings.layouts, [id]: l } });
      setLive((s) => {
        const n = { ...s };
        delete n[id];
        return n;
      });
    },
    [patch, settings.layouts],
  );

  const startMove = (e: RPointerEvent, id: string) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const o = layouts[id];
    const sx = e.clientX,
      sy = e.clientY;
    setDragId(id);
    let last = o;
    const mv = (ev: PointerEvent) => {
      last = { ...o, x: Math.round(Math.max(0, Math.min(size.w - 80, o.x + ev.clientX - sx)) / 4) * 4, y: Math.round(Math.max(0, Math.min(size.h - 50, o.y + ev.clientY - sy)) / 4) * 4 };
      setLive((s) => ({ ...s, [id]: last }));
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      setDragId(null);
      if (last !== o) commit(id, last);
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };

  const startResize = (e: RPointerEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    const o = layouts[id];
    const sx = e.clientX,
      sy = e.clientY;
    setDragId(id);
    let last = o;
    const mv = (ev: PointerEvent) => {
      last = { ...o, w: Math.round(Math.max(MIN_W, Math.min(size.w - o.x, o.w + ev.clientX - sx)) / 4) * 4, h: Math.round(Math.max(MIN_H, Math.min(size.h - o.y, o.h + ev.clientY - sy)) / 4) * 4 };
      setLive((s) => ({ ...s, [id]: last }));
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      setDragId(null);
      if (last !== o) commit(id, last);
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };

  const toggleCollapse = (id: string) => {
    const l = layouts[id];
    commit(id, { ...l, collapsed: !l.collapsed });
  };

  // Klavye: F2 yeniden adlandır, Enter aç
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const it = snap.items.find((i) => i.id === selected);
      if (!it) return;
      if (e.key === 'F2') actions.rename(it);
      else if (e.key === 'Enter') actions.open(it);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [selected, snap.items, actions]);

  // Sürükle-bırak
  const onDropTo = async (e: DragEvent, cat: Category) => {
    e.preventDefault();
    setDropCat(null);
    const internal = e.dataTransfer.getData('application/x-mog-item');
    if (internal) {
      await api.assign(internal, cat.id);
      toast(`Sanal olarak "${cat.name}" kategorisine taşındı`);
      return;
    }
    const files = Array.from(e.dataTransfer.files);
    if (files.length) {
      const paths = files.map((f) => api.pathForFile(f)).filter(Boolean);
      if (!paths.length) return toast('Önizleme modunda dosya bırakma desteklenmez');
      const r = await api.importFiles(paths, cat.id);
      toast(r.ok ? `${r.count} öğe masaüstüne kopyalandı → ${cat.name}` : 'İçe aktarılamadı');
    }
  };

  const wpStyle = useMemo<CSSProperties>(() => {
    const d = env.display;
    if (preview || env.demo) return { ['--wp' as string]: 'radial-gradient(1200px 800px at 20% 10%, #7c3aed99, transparent 60%), radial-gradient(1000px 700px at 90% 80%, #0ea5e9aa, transparent 60%), linear-gradient(135deg,#1e1b4b,#312e81 40%,#0c4a6e)', ['--wp-size' as string]: '100vw 100vh', ['--wp-pos' as string]: '0 0' };
    return { ['--wp' as string]: wallpaper ? `url("${wallpaper}")` : 'none', ['--wp-size' as string]: `${d.bounds.width}px ${d.bounds.height}px`, ['--wp-pos' as string]: `${d.bounds.x - d.workArea.x}px ${d.bounds.y - d.workArea.y}px` };
  }, [env, wallpaper, preview]);

  return (
    <div className="fixed inset-0 overflow-hidden" style={{ ...wpStyle, background: preview || env.demo ? 'var(--wp)' : 'transparent' }} onMouseDown={(e) => e.target === e.currentTarget && setSelected(null)}>
      <TopBar scanning={scanning} onRescan={rescan} onSettings={() => api.showMain('settings')} onOpen={actions.open} />
      {cats.map((c) => {
        const l = live[c.id] || layouts[c.id];
        if (!l) return null;
        return (
          <Panel
            key={c.id}
            cat={c}
            items={grouped.get(c.id) || []}
            layout={l}
            view={settings.panelView}
            dragging={dragId === c.id}
            dropActive={dropCat === c.id}
            selected={selected}
            onSelect={setSelected}
            onMoveStart={(e) => startMove(e, c.id)}
            onResizeStart={(e) => startResize(e, c.id)}
            onCollapse={() => toggleCollapse(c.id)}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('application/x-mog-item') || e.dataTransfer.types.includes('Files')) {
                e.preventDefault();
                setDropCat(c.id);
              }
            }}
            onDragLeave={() => setDropCat((d) => (d === c.id ? null : d))}
            onDrop={(e) => onDropTo(e, c)}
            actions={actions}
          />
        );
      })}
      {preview && (
        <div data-solid className="absolute bottom-4 right-4 rounded-xl bg-black/50 px-3 py-2 text-xs text-white/80 backdrop-blur">
          Masaüstü katmanı önizlemesi — paneller sürüklenebilir, boyutlandırılabilir, küçültülebilir.
        </div>
      )}
    </div>
  );
}

function TopBar({ scanning, onRescan, onSettings, onOpen }: { scanning: boolean; onRescan: () => void; onSettings: () => void; onOpen: (i: FileItem) => void }) {
  const { snap } = useApp();
  const [now, setNow] = useState(new Date());
  const [q, setQ] = useState('');
  const [focus, setFocus] = useState(false);
  const [idx, setIdx] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(t);
  }, []);
  const results = useMemo(() => (q.trim() ? searchItems(snap, q, 9) : []), [snap, q]);
  useEffect(() => setIdx(0), [q]);
  const catOf = (id: string) => snap.categories.find((c) => c.id === id);

  return (
    <div data-solid className="absolute left-1/2 top-4 z-50 w-[min(760px,calc(100vw-48px))] -translate-x-1/2">
      <div className="topbar flex h-[56px] items-center gap-3 rounded-2xl px-4">
        <div className="flex min-w-[92px] flex-col leading-tight">
          <span className="text-[22px] font-semibold tracking-tight text-white">{now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</span>
          <span className="text-[11px] text-white/60">{now.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
        </div>
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50" />
          <input
            ref={ref}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onFocus={() => setFocus(true)}
            onBlur={() => setTimeout(() => setFocus(false), 150)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') (setQ(''), ref.current?.blur());
              else if (e.key === 'ArrowDown') (e.preventDefault(), setIdx((i) => Math.min(i + 1, results.length - 1)));
              else if (e.key === 'ArrowUp') (e.preventDefault(), setIdx((i) => Math.max(i - 1, 0)));
              else if (e.key === 'Enter' && results[idx]) (onOpen(results[idx]), setQ(''));
            }}
            placeholder="Masaüstünde ara — ad, kategori, içerik, sürüm…"
            className="h-10 w-full rounded-xl border border-white/12 bg-black/25 pl-9 pr-8 text-[13px] text-white outline-none placeholder:text-white/40 focus:border-[var(--accent)]"
          />
          {q && (
            <button className="absolute right-2 top-1/2 -translate-y-1/2 text-white/50 hover:text-white" onClick={() => setQ('')}>
              <X size={14} />
            </button>
          )}
        </div>
        <button className="btn btn-icon !h-10 !w-10" title="Şimdi tara" onClick={onRescan}>
          <RefreshCw size={16} className={cn(scanning && 'spin')} />
        </button>
        <button className="btn btn-icon !h-10 !w-10" title="Ayarlar" onClick={onSettings}>
          <SettingsIcon size={16} />
        </button>
      </div>
      {focus && q.trim() && (
        <div className="topbar mt-2 max-h-[60vh] overflow-auto rounded-2xl p-1.5 scroll-thin" style={{ animation: 'pop .15s both' }}>
          {results.length === 0 && <div className="px-3 py-4 text-center text-sm text-white/60">“{q}” için sonuç yok</div>}
          {results.map((r, i) => (
            <button key={r.id} onMouseEnter={() => setIdx(i)} onMouseDown={() => (onOpen(r), setQ(''))} className={cn('flex w-full items-center gap-3 rounded-xl px-2.5 py-1.5 text-left', i === idx && 'bg-white/12')}>
              <FileGlyph item={r} size={28} color={catOf(r.category)?.color} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] text-white">{r.name}</div>
                <div className="truncate text-[11px] text-white/50">{r.snippet || r.path}</div>
              </div>
              <span className="flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/80">
                <CategoryIcon cat={catOf(r.category)} size={11} />
                {catOf(r.category)?.name}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface PanelProps {
  cat: Category;
  items: FileItem[];
  layout: Layout;
  view: 'grid' | 'list';
  dragging: boolean;
  dropActive: boolean;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onMoveStart: (e: RPointerEvent) => void;
  onResizeStart: (e: RPointerEvent) => void;
  onCollapse: () => void;
  onDragOver: (e: DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: DragEvent) => void;
  actions: ReturnType<typeof useItemActions>;
}

function Panel({ cat, items, layout, view, dragging, dropActive, selected, onSelect, onMoveStart, onResizeStart, onCollapse, onDragOver, onDragLeave, onDrop, actions }: PanelProps) {
  const sorted = useMemo(() => sortItems(items), [items]);
  const [dragItem, setDragItem] = useState<string | null>(null);
  const collapsed = !!layout.collapsed;
  return (
    <div
      data-solid
      className={cn('dpanel flex flex-col', dragging && 'dragging', dropActive && 'drop-target')}
      style={{ left: layout.x, top: layout.y, width: layout.w, height: collapsed ? HEAD : layout.h, zIndex: dragging ? 60 : 10 }}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="flex h-[46px] flex-none cursor-grab items-center gap-2.5 px-3.5 active:cursor-grabbing" onPointerDown={onMoveStart} onDoubleClick={onCollapse}>
        <span className="grid h-7 w-7 place-items-center rounded-lg" style={{ background: cat.color + '2e' }}>
          <CategoryIcon cat={cat} size={15} />
        </span>
        <span className="flex-1 truncate text-[13.5px] font-semibold tracking-tight">{cat.name}</span>
        <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-medium tabular-nums">{items.length}</span>
        <button className="grid h-6 w-6 place-items-center rounded-md opacity-70 hover:bg-white/15 hover:opacity-100" title={collapsed ? 'Genişlet' : 'Küçült'} onClick={onCollapse}>
          {collapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
        </button>
      </div>
      {!collapsed && (
        <>
          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2 pb-2" onMouseDown={(e) => e.target === e.currentTarget && onSelect(null)}>
            {items.length === 0 && <div className="grid h-full place-items-center px-4 text-center text-xs opacity-60">Dosyaları buraya sürükleyin</div>}
            <div className={view === 'grid' ? 'grid grid-cols-[repeat(auto-fill,minmax(80px,1fr))] gap-0.5' : 'flex flex-col'}>
              {sorted.map((it) => (
                <Tile key={it.id} it={it} color={cat.color} view={view} selected={selected === it.id} dim={dragItem === it.id} onSelect={() => onSelect(it.id)} actions={actions} onDragState={(d) => setDragItem(d ? it.id : null)} />
              ))}
            </div>
          </div>
          <div className="absolute bottom-0 right-0 h-5 w-5 cursor-nwse-resize" onPointerDown={onResizeStart}>
            <svg viewBox="0 0 20 20" className="h-full w-full opacity-40">
              <path d="M16 6L6 16M16 11L11 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </div>
        </>
      )}
    </div>
  );
}

function Tile({ it, color, view, selected, dim, onSelect, actions, onDragState }: { it: FileItem; color: string; view: 'grid' | 'list'; selected: boolean; dim: boolean; onSelect: () => void; actions: ReturnType<typeof useItemActions>; onDragState: (d: boolean) => void }) {
  const tip = `${it.name}\n${it.manual ? 'Elle taşındı' : it.reasons[0] || ''}${it.version ? '\nSürüm: ' + it.version : ''}`;
  const common = {
    title: tip,
    draggable: true,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.setData('application/x-mog-item', it.path);
      e.dataTransfer.effectAllowed = 'move';
      onDragState(true);
    },
    onDragEnd: () => onDragState(false),
    onClick: onSelect,
    onDoubleClick: () => actions.open(it),
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onSelect();
      actions.menuFor(it, e.clientX, e.clientY);
    },
  };
  if (view === 'list')
    return (
      <div {...common} className={cn('tile flex items-center gap-2 px-2 py-1', selected && 'selected', dim && 'dragging-item')}>
        <FileGlyph item={it} size={20} color={color} />
        <span className="flex-1 truncate text-[12.5px]">{it.name}</span>
        {it.familyId && it.version && <span className="rounded bg-white/15 px-1.5 text-[10px]">{it.version}</span>}
      </div>
    );
  return (
    <div {...common} className={cn('tile flex flex-col items-center px-1 pb-1.5 pt-2', selected && 'selected', dim && 'dragging-item')}>
      <div className="relative">
        <FileGlyph item={it} size={40} color={color} />
        {it.familyId && it.version && <span className="absolute -bottom-1 -right-3 max-w-[48px] truncate rounded-md px-1 text-[9px] font-semibold text-white shadow" style={{ background: color }}>{it.version}</span>}
      </div>
      <span className="mt-1.5 line-clamp-2 w-full break-words text-center text-[11.5px] leading-[1.15]" style={{ textShadow: '0 1px 2px rgba(0,0,0,.35)' }}>
        {it.name}
      </span>
    </div>
  );
}

