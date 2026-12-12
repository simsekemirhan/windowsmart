import { useMemo } from 'react';
import { ArrowRight, CheckCircle2, Copy, EyeOff, Folder, GitBranch, Layers, Loader2, Play, RefreshCw, Sparkles, Tag, Wand2 } from 'lucide-react';
import { useApp } from '../lib/store';
import { timeAgo } from '../lib/utils';
import { CategoryIcon, Switch } from '../components/ui';

export function Overview({ go }: { go: (r: string) => void }) {
  const { snap, settings, patch, scanning, rescan, wallpaper, env, grouped } = useApp();
  const cats = snap.categories.filter((c) => !c.disabled && (grouped.get(c.id)?.length ?? 0) > 0);
  const total = snap.items.length;
  const hiddenNow = env.demo ? settings.hideIcons && settings.overlayEnabled : snap.iconsHidden;
  const loose = (grouped.get('other')?.length ?? 0) + (grouped.get('folders')?.length ?? 0);
  const old = snap.items.filter((i) => Date.now() - i.mtime > 90 * 86400000).length;

  const stats = [
    { icon: Folder, label: 'Toplam Öğe', value: total, tone: 'from-sky-500/20' },
    { icon: Layers, label: 'Aktif Kategori', value: cats.length, tone: 'from-emerald-500/20' },
    { icon: GitBranch, label: 'Proje / Sürüm Ailesi', value: snap.families.length, tone: 'from-violet-500/20' },
    { icon: Copy, label: 'Olası Çift Dosya Grubu', value: snap.duplicates.length, tone: 'from-amber-500/20' },
  ];

  const suggestions = [
    snap.families.length > 0 && { icon: GitBranch, title: 'Proje sürümleri ilişkilendirildi', desc: `${snap.families.length} proje ailesi (ör. v1 / v2 / final) birlikte gösteriliyor.`, action: 'Görüntüle', run: () => go('rules/families') },
    snap.duplicates.length > 0 && { icon: Copy, title: 'Çift dosyaları gözden geçir', desc: `${snap.duplicates.length} olası çift dosya grubu bulundu. Hiçbir şey otomatik silinmez.`, action: 'İncele', run: () => go('rules/dups') },
    loose > 0 && { icon: Tag, title: 'Kategorisiz öğeler için kural oluştur', desc: `${loose} öğe "Diğer / Klasörler" içinde. Özel bir kuralla otomatik gruplandırın.`, action: 'Kural ekle', run: () => go('rules/rules') },
    old > 0 && { icon: Layers, title: 'Eski öğeleri küçült', desc: `90 günden eski ${old} öğe var. Panelleri küçülterek masaüstünü sadeleştirin.`, action: 'Masaüstü', run: () => go('layout') },
    !settings.overlayEnabled && { icon: EyeOff, title: 'Masaüstü katmanını etkinleştir', desc: 'Kategori panelleri duvar kâğıdınızın üzerinde görünür.', action: 'Etkinleştir', run: () => patch({ overlayEnabled: true }) },
  ].filter(Boolean) as { icon: typeof Copy; title: string; desc: string; action: string; run: () => void }[];

  return (
    <div className="page-enter space-y-5">
      <div className="card flex items-center gap-4 p-4">
        <div className="grid h-14 w-14 flex-none place-items-center rounded-2xl bg-emerald-500/20 text-emerald-300">{scanning ? <Loader2 size={28} className="spin" /> : <CheckCircle2 size={30} />}</div>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight text-white">{scanning ? 'Masaüstü taranıyor…' : 'Masaüstünüz Düzenlendi'}</h1>
          <p className="text-[13px] text-white/55">Dosyalar yerel olarak analiz edildi ve sanal kategorilere göre gruplandı. Hiçbir dosya taşınmadı.</p>
        </div>
        <div className="hidden items-center gap-2 text-xs text-white/55 md:flex">
          Son tarama: {timeAgo(snap.scannedAt)}
          <RefreshCw size={13} />
        </div>
        <button className="btn btn-accent !h-10" onClick={rescan} disabled={scanning}>
          <Play size={15} fill="currentColor" /> Şimdi Tara
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className={`card flex items-center gap-3 bg-gradient-to-br ${s.tone} to-transparent p-3.5`}>
            <div className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-white/10">
              <s.icon size={21} className="text-white/90" />
            </div>
            <div>
              <div className="text-[11.5px] text-white/60">{s.label}</div>
              <div className="text-2xl font-semibold leading-tight tabular-nums text-white">{s.value}</div>
            </div>
          </div>
        ))}
      </div>

      <section>
        <div className="mb-2 flex items-end justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">Kategoriler</h2>
            <p className="text-xs text-white/50">Dosyalarınız otomatik olarak aşağıdaki kategorilere ayrıldı.</p>
          </div>
          <button className="text-xs font-medium hover:underline" style={{ color: 'var(--accent)' }} onClick={() => go('categories')}>
            Tüm kategorileri aç →
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {cats.map((c) => (
            <button key={c.id} className="card card-hover flex items-center gap-3 p-3 text-left" onClick={() => go('categories/' + c.id)}>
              <div className="grid h-10 w-10 flex-none place-items-center rounded-xl" style={{ background: c.color + '26' }}>
                <CategoryIcon cat={c} size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-semibold text-white">{c.name}</div>
                <div className="text-xs text-white/50">{grouped.get(c.id)?.length} öğe</div>
              </div>
              <ArrowRight size={14} className="text-white/35" />
            </button>
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <div className="card p-4">
          <div className="mb-2 flex items-center gap-2">
            <Wand2 size={18} className="text-white/70" />
            <h3 className="text-[15px] font-semibold text-white">Öneriler</h3>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/70">{suggestions.length}</span>
          </div>
          <p className="mb-2 text-xs text-white/45">Tüm öneriler sanaldır; dosyalarınız diskte yerinde kalır.</p>
          <div className="divide-y divide-white/[0.07]">
            {suggestions.length === 0 && (
              <div className="flex items-center gap-2 py-6 text-sm text-white/60">
                <Sparkles size={16} /> Şu an önerilen bir işlem yok.
              </div>
            )}
            {suggestions.map((s) => (
              <div key={s.title} className="flex items-center gap-3 py-2.5">
                <s.icon size={20} className="flex-none text-white/70" />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium text-white">{s.title}</div>
                  <div className="text-xs text-white/50">{s.desc}</div>
                </div>
                <button className="btn" onClick={s.run}>
                  {s.action}
                </button>
              </div>
            ))}
          </div>
        </div>

        <BeforeAfter wallpaper={wallpaper} demo={!!env.demo} />
      </div>

      <div className="card flex flex-wrap items-center gap-x-8 gap-y-3 px-4 py-3">
        <label className="flex items-center gap-3 text-[13px] text-white/85">
          <Switch checked={settings.hideIcons} onChange={(v) => patch({ hideIcons: v })} label="Simgeleri gizle" />
          Uygulama açıkken Windows masaüstü simgelerini gizle
          <span className={`rounded-full px-2 py-0.5 text-[10.5px] ${hiddenNow ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-white/50'}`}>{hiddenNow ? 'gizli' : 'görünür'}</span>
        </label>
        <label className="flex items-center gap-3 text-[13px] text-white/85">
          <Switch checked={settings.autoStart} onChange={(v) => patch({ autoStart: v })} label="Otomatik başlat" />
          Windows açıldığında otomatik başlat
        </label>
      </div>
    </div>
  );
}

function BeforeAfter({ wallpaper, demo }: { wallpaper: string; demo: boolean }) {
  const { snap, grouped } = useApp();
  const bg = demo || !wallpaper ? 'linear-gradient(135deg,#1e1b4b,#312e81 45%,#0c4a6e)' : `url("${wallpaper}") center/cover`;
  const catById = useMemo(() => new Map(snap.categories.map((c) => [c.id, c])), [snap.categories]);
  const dots = useMemo(
    () =>
      snap.items.slice(0, 70).map((it, i) => {
        const h = (i * 2654435761) >>> 0;
        return { x: 4 + (h % 8800) / 100, y: 5 + ((h >> 8) % 8400) / 100, c: catById.get(it.autoCategory)?.color || '#94a3b8' };
      }),
    [snap.items, catById],
  );
  const cats = snap.categories.filter((c) => !c.disabled && (grouped.get(c.id)?.length ?? 0) > 0).slice(0, 9);
  return (
    <div className="card p-4">
      <div className="mb-3 flex items-center gap-2">
        <Layers size={18} className="text-white/70" />
        <h3 className="text-[15px] font-semibold text-white">Öncesi / Sonrası</h3>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {[0, 1].map((k) => (
          <div key={k}>
            <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-white/10" style={{ background: bg }}>
              {k === 0 ? (
                dots.map((d, i) => <span key={i} className="absolute h-2.5 w-2.5 rounded-[3px]" style={{ left: d.x + '%', top: d.y + '%', background: d.c, opacity: 0.9 }} />)
              ) : (
                <div className="absolute inset-2 grid grid-cols-3 content-start gap-1.5">
                  {cats.map((c) => (
                    <div key={c.id} className="rounded-md border border-white/25 bg-black/35 p-1 backdrop-blur-sm" style={{ height: 14 + Math.min(34, (grouped.get(c.id)?.length ?? 0) * 3) }}>
                      <div className="h-1 w-6 rounded-full" style={{ background: c.color }} />
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-1.5 text-center">
              <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11.5px] ${k ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-white/70'}`}>{k ? 'Sonrası (Düzenli)' : `Öncesi (${snap.items.length} simge)`}</span>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-center text-xs text-white/45">Dosyalar yerinde kalır; yalnızca görünüm sanal kategorilere göre düzenlenir.</p>
    </div>
  );
}
