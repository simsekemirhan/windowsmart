import { ExternalLink, FolderOpen, FolderInput, Info, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import type { FileItem } from '../types';
import { useApp } from '../lib/store';
import { formatSize } from '../lib/utils';
import { CategoryIcon, FileGlyph, useUi, type MenuItem } from './ui';

export function useItemActions() {
  const { api, snap, toast } = useApp();
  const ui = useUi();

  const open = async (it: FileItem) => {
    const err = await api.open(it.path);
    if (err) toast('Açılamadı: ' + err);
    else if (!api.isDesktopApp) toast('Önizleme modunda dosyalar açılmaz');
  };

  const rename = async (it: FileItem) => {
    const v = await ui.prompt({ title: 'Yeniden adlandır', label: 'Bu işlem dosyayı Windows üzerinde gerçekten yeniden adlandırır.', value: it.name, confirm: 'Yeniden adlandır' });
    if (!v || v === it.name) return;
    const r = await api.rename(it.path, v);
    toast(r.ok ? 'Yeniden adlandırıldı' : r.error || 'Yeniden adlandırılamadı');
  };

  const trash = async (it: FileItem) => {
    const r = await api.trash(it.path);
    if (r.ok) toast('Geri dönüşüm kutusuna gönderildi');
    else if (!r.cancelled) toast(r.error || 'İşlem yapılamadı');
  };

  const info = (it: FileItem) => {
    const fam = it.familyId ? snap.families.find((f) => f.id === it.familyId) : undefined;
    const cat = snap.categories.find((c) => c.id === it.category);
    const rows: [string, string][] = [
      ['Konum', it.path],
      ['Tür', it.isDir ? 'Klasör' : it.kind === 'shortcut' ? 'Kısayol' : `.${it.ext || '—'} dosyası`],
      ['Boyut', it.isDir ? '—' : formatSize(it.size)],
      ['Değiştirilme', new Date(it.mtime).toLocaleString('tr-TR')],
    ];
    if (it.target) rows.push(['Hedef', it.target]);
    ui.dialog((close) => (
      <div>
        <div className="flex items-center gap-3">
          <FileGlyph item={it} size={44} color={cat?.color} />
          <div className="min-w-0">
            <div className="truncate text-base font-semibold text-white">{it.name}</div>
            <div className="flex items-center gap-1.5 text-xs text-white/60">
              <CategoryIcon cat={cat} size={13} /> {cat?.name} {it.manual ? '· elle taşındı' : '· otomatik'}
            </div>
          </div>
        </div>
        <div className="mt-4 rounded-xl bg-white/[0.05] p-3">
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-white/50">Neden bu kategoride?</div>
          <ul className="space-y-1 text-[13px] text-white/85">
            {(it.manual ? ['Kategoriye elle atandı (sanal gruplandırma)'] : it.reasons).map((r, i) => (
              <li key={i}>• {r}</li>
            ))}
          </ul>
          {it.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {it.tags.map((t) => (
                <span key={t} className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/75">
                  #{t}
                </span>
              ))}
            </div>
          )}
        </div>
        {it.snippet && <div className="mt-3 rounded-lg border border-white/10 p-2.5 text-xs italic text-white/60">“{it.snippet}”</div>}
        <dl className="mt-3 grid grid-cols-[90px_1fr] gap-x-3 gap-y-1.5 text-[12.5px]">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-white/45">{k}</dt>
              <dd className="break-all text-white/90">{v}</dd>
            </div>
          ))}
        </dl>
        {fam && (
          <div className="mt-3">
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-white/50">İlişkili sürümler · {fam.name}</div>
            <div className="space-y-1">
              {fam.members.map((id) => {
                const m = snap.items.find((x) => x.id === id);
                if (!m) return null;
                return (
                  <div key={id} className="flex items-center gap-2 rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-[12.5px]">
                    <span className="flex-1 truncate">{m.name}</span>
                    <span className="rounded bg-white/10 px-1.5 text-[11px]">{m.version}</span>
                    <span className="text-white/45">{new Date(m.mtime).toLocaleDateString('tr-TR')}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <div className="mt-4 flex justify-end">
          <button className="btn" onClick={close}>
            Kapat
          </button>
        </div>
      </div>
    ));
  };

  const menuFor = (it: FileItem, x: number, y: number) => {
    const cats = snap.categories.filter((c) => !c.disabled);
    const items: MenuItem[] = [
      { label: 'Aç', icon: <ExternalLink size={14} />, onClick: () => open(it), hint: 'Enter' },
      { label: 'Dosya konumunu göster', icon: <FolderOpen size={14} />, onClick: () => api.reveal(it.path) },
      { separator: true },
      {
        label: 'Kategoriye taşı (sanal)',
        icon: <FolderInput size={14} />,
        submenu: cats.map((c) => ({
          label: c.name + (c.id === it.category ? '  ✓' : ''),
          icon: <CategoryIcon cat={c} size={14} />,
          onClick: () => {
            api.assign(it.path, c.id);
            toast(`"${it.name}" → ${c.name}`);
          },
        })),
      },
      ...(it.manual ? [{ label: 'Otomatik kategoriye döndür', icon: <RotateCcw size={14} />, onClick: () => api.assign(it.path, null) } as MenuItem] : []),
      { separator: true },
      { label: 'Yeniden adlandır', icon: <Pencil size={14} />, onClick: () => rename(it), hint: 'F2' },
      { label: 'Neden bu kategoride?', icon: <Info size={14} />, onClick: () => info(it) },
      { separator: true },
      { label: 'Geri dönüşüm kutusuna gönder', icon: <Trash2 size={14} />, danger: true, onClick: () => trash(it) },
    ];
    ui.menu(x, y, items);
  };

  return { open, rename, trash, info, menuFor };
}
