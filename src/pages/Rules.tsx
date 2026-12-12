import { useState } from 'react';
import { Copy, FolderOpen, GitBranch, Plus, ScanSearch, Trash2, Wand2 } from 'lucide-react';
import { useApp } from '../lib/store';
import { cn, formatSize } from '../lib/utils';
import { CategoryIcon, FileGlyph, Switch } from '../components/ui';
import { useItemActions } from '../components/actions';
import type { Rule } from '../types';

const TABS = [
  { id: 'rules', label: 'Özel Kurallar', icon: Wand2 },
  { id: 'detect', label: 'Algılama', icon: ScanSearch },
  { id: 'families', label: 'Proje Aileleri', icon: GitBranch },
  { id: 'dups', label: 'Çift Dosyalar', icon: Copy },
];

const DETECT: Record<string, string> = {
  wordpress: 'wp-config.php / wp-content klasörleri, tema-eklenti başlıkları, .wpress yedekleri, ZIP içindeki WordPress yapısı',
  web: 'index.html, package.json (react, vue, vite, tailwind…), HTML/CSS/JS ağırlıklı klasörler',
  mogstats: 'Ad, package.json, README, metin içeriği ve ZIP içinde "MOG STATS" ifadesi',
  code: '.git, .sln, pom.xml, Cargo.toml, requirements.txt ve kod dosyaları',
  games: 'Steam / Epic / Riot kısayolları, UnityPlayer.dll, steam_api.dll, oyun adları',
  documents: 'PDF, Word, Excel, PowerPoint, TXT, Markdown',
  images: 'JPG, PNG, SVG, WEBP… ve çoğunluğu görsel olan klasörler',
  videos: 'MP4, MKV, AVI, MOV…',
  audio: 'MP3, WAV, FLAC…',
  archives: 'ZIP, RAR, 7Z, ISO',
  installers: 'setup / install adlı EXE, MSI paketleri',
  apps: 'Kısayollar (.lnk, .url) ve çalıştırılabilir dosyalar',
  folders: 'Başka bir desene uymayan klasörler',
  other: 'Tanınmayan dosyalar',
};

export function Rules({ tab, go }: { tab: string; go: (r: string) => void }) {
  const t = TABS.some((x) => x.id === tab) ? tab : 'rules';
  return (
    <div className="page-enter flex h-full flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">Akıllı Kurallar</h1>
        <p className="text-[13px] text-white/50">Dosya adları, uzantılar ve okunabilir içerikler yerel olarak analiz edilir. Kendi kurallarınızı ekleyin.</p>
      </div>
      <div className="flex gap-1.5">
        {TABS.map((x) => (
          <button key={x.id} onClick={() => go('rules/' + x.id)} className={cn('flex items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] transition-colors', t === x.id ? 'bg-white/14 text-white' : 'text-white/65 hover:bg-white/[0.07]')}>
            <x.icon size={15} /> {x.label}
          </button>
        ))}
      </div>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto pr-1">
        {t === 'rules' && <CustomRules />}
        {t === 'detect' && <Detect />}
        {t === 'families' && <Families />}
        {t === 'dups' && <Dups />}
      </div>
    </div>
  );
}

function CustomRules() {
  const { snap, settings, patch, toast } = useApp();
  const [kind, setKind] = useState<Rule['kind']>('name');
  const [value, setValue] = useState('');
  const [cat, setCat] = useState('');
  const cats = snap.categories.filter((c) => !c.disabled);
  const add = () => {
    if (!value.trim()) return;
    const r: Rule = { id: 'r' + Date.now().toString(36), kind, value: value.trim(), categoryId: cat || cats[0].id, enabled: true };
    patch({ rules: [...settings.rules, r] });
    setValue('');
    toast('Kural eklendi, masaüstü yeniden taranıyor');
  };
  const label = { name: 'Dosya adı şunu içerirse', ext: 'Uzantı şuysa', content: 'İçerik şunu içerirse' };
  return (
    <div className="space-y-4">
      <div className="card p-4">
        <h3 className="mb-3 text-sm font-semibold text-white">Yeni kural</h3>
        <div className="grid gap-2 md:grid-cols-[190px_1fr_220px_auto]">
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value as Rule['kind'])}>
            {(Object.keys(label) as Rule['kind'][]).map((k) => (
              <option key={k} value={k}>
                {label[k]}
              </option>
            ))}
          </select>
          <input className="input" placeholder={kind === 'ext' ? 'psd' : kind === 'name' ? 'fatura' : 'müşteri adı'} value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <select className="input" value={cat || cats[0]?.id} onChange={(e) => setCat(e.target.value)}>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                → {c.name}
              </option>
            ))}
          </select>
          <button className="btn btn-accent" onClick={add}>
            <Plus size={15} /> Ekle
          </button>
        </div>
        <p className="mt-2 text-xs text-white/45">Özel kurallar yerleşik algılamadan önceliklidir. “İçerik” kuralları yalnızca küçük metin dosyalarında ve “içerik analizi” açıkken çalışır.</p>
      </div>
      <div className="card divide-y divide-white/[0.07]">
        {settings.rules.length === 0 && <div className="p-6 text-center text-sm text-white/45">Henüz özel kural yok.</div>}
        {settings.rules.map((r) => {
          const c = snap.categories.find((x) => x.id === r.categoryId);
          return (
            <div key={r.id} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
              <Switch checked={r.enabled !== false} onChange={(v) => patch({ rules: settings.rules.map((x) => (x.id === r.id ? { ...x, enabled: v } : x)) })} />
              <span className="text-white/55">{label[r.kind]}</span>
              <code className="rounded bg-white/10 px-1.5 py-0.5 text-white">{r.value}</code>
              <span className="text-white/40">→</span>
              <span className="flex flex-1 items-center gap-1.5 text-white">
                <CategoryIcon cat={c} size={14} /> {c?.name ?? 'silinmiş kategori'}
              </span>
              <button className="btn btn-icon btn-danger !h-8 !w-8" onClick={() => patch({ rules: settings.rules.filter((x) => x.id !== r.id) })}>
                <Trash2 size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Detect() {
  const { snap, settings, patch, grouped } = useApp();
  return (
    <div className="card divide-y divide-white/[0.07]">
      {snap.categories
        .filter((c) => !c.custom)
        .map((c) => (
          <div key={c.id} className="flex items-center gap-3 px-4 py-3">
            <div className="grid h-9 w-9 flex-none place-items-center rounded-lg" style={{ background: c.color + '24' }}>
              <CategoryIcon cat={c} size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-medium text-white">
                {c.name} <span className="ml-1 text-xs font-normal text-white/45">{grouped.get(c.id)?.length ?? 0} öğe</span>
              </div>
              <div className="text-xs text-white/50">{DETECT[c.id]}</div>
            </div>
            {c.id !== 'other' && <Switch checked={!c.disabled} onChange={(v) => patch({ disabledCategories: v ? settings.disabledCategories.filter((x) => x !== c.id) : [...settings.disabledCategories, c.id] })} />}
          </div>
        ))}
    </div>
  );
}

function Families() {
  const { snap } = useApp();
  const actions = useItemActions();
  if (!snap.families.length) return <div className="card p-8 text-center text-sm text-white/50">Henüz ilişkili proje sürümü bulunamadı. (ör. “proje”, “proje_v2”, “proje-final.zip”)</div>;
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {snap.families.map((f) => {
        const cat = snap.categories.find((c) => c.id === f.categoryId);
        const members = f.members.map((id) => snap.items.find((i) => i.id === id)).filter(Boolean) as typeof snap.items;
        return (
          <div key={f.id} className="card p-3.5">
            <div className="mb-2 flex items-center gap-2">
              <CategoryIcon cat={cat} size={16} />
              <span className="flex-1 truncate text-[14px] font-semibold text-white">{f.name}</span>
              <span className="text-xs text-white/45">{members.length} sürüm · {cat?.name}</span>
            </div>
            <div className="space-y-1">
              {members.map((m, i) => (
                <div key={m.id} onDoubleClick={() => actions.open(m)} onContextMenu={(e) => (e.preventDefault(), actions.menuFor(m, e.clientX, e.clientY))} className="flex items-center gap-2.5 rounded-lg bg-white/[0.04] px-2.5 py-1.5 hover:bg-white/[0.08]">
                  <FileGlyph item={m} size={24} color={cat?.color} />
                  <span className="min-w-0 flex-1 truncate text-[12.5px]">{m.name}</span>
                  {i === 0 && <span className="rounded bg-emerald-500/20 px-1.5 text-[10.5px] text-emerald-300">en yeni</span>}
                  <span className="rounded bg-white/10 px-1.5 text-[10.5px]">{m.version}</span>
                  <span className="w-20 text-right text-[11px] text-white/45">{new Date(m.mtime).toLocaleDateString('tr-TR')}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Dups() {
  const { snap, api } = useApp();
  const actions = useItemActions();
  if (!snap.duplicates.length) return <div className="card p-8 text-center text-sm text-white/50">Çift dosya bulunamadı.</div>;
  return (
    <div className="space-y-3">
      <p className="text-xs text-white/50">Aynı boyut ve içerik özetine sahip dosyalar. Hiçbiri otomatik silinmez; dilerseniz sağ tıkla geri dönüşüm kutusuna gönderebilirsiniz.</p>
      {snap.duplicates.map((g) => (
        <div key={g.id} className="card p-3.5">
          <div className="mb-2 text-xs text-white/50">{g.items.length} kopya · her biri {formatSize(g.size)}</div>
          <div className="space-y-1">
            {g.items.map((id) => {
              const it = snap.items.find((i) => i.id === id);
              if (!it) return null;
              return (
                <div key={id} onContextMenu={(e) => (e.preventDefault(), actions.menuFor(it, e.clientX, e.clientY))} className="flex items-center gap-2.5 rounded-lg bg-white/[0.04] px-2.5 py-1.5">
                  <FileGlyph item={it} size={24} />
                  <span className="min-w-0 flex-1 truncate text-[12.5px]">{it.name}</span>
                  <span className="text-[11px] text-white/40">{new Date(it.mtime).toLocaleDateString('tr-TR')}</span>
                  <button className="btn btn-icon !h-7 !w-7" title="Konumu göster" onClick={() => api.reveal(it.path)}>
                    <FolderOpen size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
