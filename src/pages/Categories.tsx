import { useEffect, useMemo, useState } from 'react';
import { FolderPlus, Pencil, Search, Trash2, Eye, EyeOff } from 'lucide-react';
import { useApp } from '../lib/store';
import { cn, formatSize, PALETTE } from '../lib/utils';
import { CategoryIcon, FileGlyph, ICON_CHOICES, Modal, useUi } from '../components/ui';
import { useItemActions } from '../components/actions';
import type { Category } from '../types';

function CategoryEditor({ initial, onClose, onSave }: { initial?: Category; onClose: () => void; onSave: (c: Category) => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [color, setColor] = useState(initial?.color ?? PALETTE[0]);
  const [icon, setIcon] = useState(initial?.icon ?? 'folder');
  return (
    <Modal onClose={onClose}>
      <h3 className="mb-3 text-base font-semibold text-white">{initial ? 'Kategoriyi düzenle' : 'Özel kategori oluştur'}</h3>
      <label className="mb-1 block text-xs text-white/55">Ad</label>
      <input autoFocus className="input mb-3" value={name} onChange={(e) => setName(e.target.value)} placeholder="ör. Müşteri Projeleri" />
      <label className="mb-1 block text-xs text-white/55">Renk</label>
      <div className="mb-3 flex flex-wrap gap-2">
        {PALETTE.map((c) => (
          <button key={c} onClick={() => setColor(c)} className={cn('h-7 w-7 rounded-full border-2 transition-transform hover:scale-110', color === c ? 'border-white' : 'border-transparent')} style={{ background: c }} />
        ))}
      </div>
      <label className="mb-1 block text-xs text-white/55">Simge</label>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {ICON_CHOICES.map((i) => (
          <button key={i} onClick={() => setIcon(i)} className={cn('grid h-9 w-9 place-items-center rounded-lg border', icon === i ? 'border-white/60 bg-white/15' : 'border-white/10 bg-white/5 hover:bg-white/10')}>
            <CategoryIcon cat={{ icon: i, color }} size={17} />
          </button>
        ))}
      </div>
      <p className="mb-4 text-xs text-white/45">Dosyaları bu kategoriye sürükleyerek veya “Akıllı Kurallar” sayfasındaki kurallarla otomatik ekleyebilirsiniz.</p>
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={onClose}>
          Vazgeç
        </button>
        <button className="btn btn-accent" disabled={!name.trim()} onClick={() => onSave({ id: initial?.id ?? 'custom-' + Date.now().toString(36), name: name.trim(), color, icon, custom: true })}>
          {initial ? 'Kaydet' : 'Oluştur'}
        </button>
      </div>
    </Modal>
  );
}

export function Categories({ selected, go }: { selected: string; go: (r: string) => void }) {
  const { snap, settings, patch, grouped, toast } = useApp();
  const actions = useItemActions();
  const ui = useUi();
  const [q, setQ] = useState('');
  const [editor, setEditor] = useState<{ cat?: Category } | null>(null);
  const cats = snap.categories;
  const current = cats.find((c) => c.id === selected) ?? cats.find((c) => (grouped.get(c.id)?.length ?? 0) > 0) ?? cats[0];
  useEffect(() => setQ(''), [current?.id]);
  const items = useMemo(() => {
    const list = (grouped.get(current?.id) || []).filter((i) => !q || i.name.toLowerCase().includes(q.toLowerCase()));
    return list.sort((a, b) => (a.familyId || a.base).localeCompare(b.familyId || b.base, 'tr') || b.mtime - a.mtime);
  }, [grouped, current, q]);

  const save = (c: Category) => {
    const exists = settings.customCategories.some((x) => x.id === c.id);
    patch({ customCategories: exists ? settings.customCategories.map((x) => (x.id === c.id ? c : x)) : [...settings.customCategories, c] });
    setEditor(null);
    go('categories/' + c.id);
    toast(exists ? 'Kategori güncellendi' : 'Kategori oluşturuldu');
  };
  const remove = async (c: Category) => {
    const ok = await ui.prompt({ title: `"${c.name}" silinsin mi?`, label: 'Dosyalarınız silinmez; yalnızca bu sanal kategori kaldırılır. Onaylamak için kategori adını yazın.', placeholder: c.name, confirm: 'Kategoriyi kaldır' });
    if (ok !== c.name) return ok !== null && toast('Ad eşleşmedi');
    const assignments = Object.fromEntries(Object.entries(settings.assignments).filter(([, v]) => v !== c.id));
    patch({ customCategories: settings.customCategories.filter((x) => x.id !== c.id), assignments, rules: settings.rules.filter((r) => r.categoryId !== c.id) });
    go('categories');
  };

  return (
    <div className="page-enter flex h-full gap-4">
      <div className="card flex w-[250px] flex-none flex-col overflow-hidden">
        <div className="flex items-center justify-between px-3.5 pb-2 pt-3.5">
          <h2 className="text-[15px] font-semibold text-white">Kategoriler</h2>
          <button className="btn btn-icon !h-8 !w-8" title="Özel kategori oluştur" onClick={() => setEditor({})}>
            <FolderPlus size={15} />
          </button>
        </div>
        <div className="scroll-thin flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
          {cats.map((c) => {
            const n = grouped.get(c.id)?.length ?? 0;
            return (
              <button key={c.id} onClick={() => go('categories/' + c.id)} className={cn('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors', current?.id === c.id ? 'bg-white/12 text-white' : 'text-white/75 hover:bg-white/[0.07]', (c.disabled || n === 0) && 'opacity-50')}>
                <CategoryIcon cat={c} size={16} />
                <span className="flex-1 truncate">{c.name}</span>
                <span className="text-[11px] tabular-nums text-white/50">{n}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="card flex min-w-0 flex-1 flex-col overflow-hidden">
        {current && (
          <>
            <div className="flex items-center gap-3 border-b border-white/[0.07] p-4">
              <div className="grid h-11 w-11 place-items-center rounded-xl" style={{ background: current.color + '26' }}>
                <CategoryIcon cat={current} size={22} />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-semibold text-white">{current.name}</h2>
                <p className="text-xs text-white/50">
                  {items.length} öğe{current.custom ? ' · özel kategori' : ' · otomatik algılanan kategori'}
                  {current.disabled ? ' · devre dışı' : ''}
                </p>
              </div>
              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-white/45" />
                <input className="input !h-9 !w-48 !pl-8" placeholder="Bu kategoride ara" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              {current.custom ? (
                <>
                  <button className="btn btn-icon" title="Düzenle" onClick={() => setEditor({ cat: current })}>
                    <Pencil size={15} />
                  </button>
                  <button className="btn btn-icon btn-danger" title="Kategoriyi kaldır" onClick={() => remove(current)}>
                    <Trash2 size={15} />
                  </button>
                </>
              ) : (
                current.id !== 'other' && (
                  <button className="btn" onClick={() => patch({ disabledCategories: current.disabled ? settings.disabledCategories.filter((x) => x !== current.id) : [...settings.disabledCategories, current.id] })}>
                    {current.disabled ? <Eye size={15} /> : <EyeOff size={15} />}
                    {current.disabled ? 'Etkinleştir' : 'Devre dışı bırak'}
                  </button>
                )
              )}
            </div>
            <div className="scroll-thin flex-1 overflow-y-auto p-2">
              {items.length === 0 && <div className="grid h-40 place-items-center text-sm text-white/45">Bu kategoride öğe yok. Dosyaları panellere sürükleyerek ekleyebilirsiniz.</div>}
              {items.map((it) => (
                <div key={it.id} onDoubleClick={() => actions.open(it)} onContextMenu={(e) => (e.preventDefault(), actions.menuFor(it, e.clientX, e.clientY))} className="group flex items-center gap-3 rounded-xl px-2.5 py-2 hover:bg-white/[0.06]">
                  <FileGlyph item={it} size={34} color={current.color} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[13.5px] font-medium text-white">{it.name}</span>
                      {it.familyId && it.version && (
                        <span className="rounded-md px-1.5 text-[10.5px] font-semibold" style={{ background: current.color + '30', color: current.color }}>
                          {it.version}
                        </span>
                      )}
                      {it.manual && <span className="rounded-md bg-white/10 px-1.5 text-[10.5px] text-white/65">elle</span>}
                    </div>
                    <div className="truncate text-xs text-white/45">{it.snippet || (it.manual ? 'Elle taşındı' : it.reasons[0])}</div>
                  </div>
                  <div className="hidden text-right text-xs text-white/45 sm:block">
                    <div>{it.isDir ? 'Klasör' : formatSize(it.size)}</div>
                    <div>{new Date(it.mtime).toLocaleDateString('tr-TR')}</div>
                  </div>
                  <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    <button className="btn !h-8" onClick={() => actions.open(it)}>
                      Aç
                    </button>
                    <button className="btn btn-icon !h-8 !w-8" onClick={(e) => actions.menuFor(it, e.clientX, e.clientY)}>
                      ⋯
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      {editor && <CategoryEditor initial={editor.cat} onClose={() => setEditor(null)} onSave={save} />}
    </div>
  );
}
