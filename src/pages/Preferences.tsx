import { useState } from 'react';
import { Bell, Download, EyeOff, FileText, LifeBuoy, Monitor, Palette, Power, RefreshCw, RotateCcw, Search as SearchIcon, ShieldCheck, Sparkles, LayoutGrid, List, Lock } from 'lucide-react';
import { useApp } from '../lib/store';
import { cn, PALETTE, searchItems } from '../lib/utils';
import { CategoryIcon, FileGlyph, Row, Switch } from '../components/ui';
import { useItemActions } from '../components/actions';

const Section = ({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) => (
  <section className="card px-4 py-3">
    <div className="flex items-center gap-2 border-b border-white/[0.07] pb-2.5 text-[13px] font-semibold uppercase tracking-wide text-white/60">
      {icon} {title}
    </div>
    <div className="divide-y divide-white/[0.06]">{children}</div>
  </section>
);

function Slider({ value, min, max, step, onChange }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-3">
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} className="w-40" />
      <span className="w-10 text-right text-xs tabular-nums text-white/55">{step < 1 ? Math.round(value * 100) + '%' : value + 'px'}</span>
    </div>
  );
}

export function LayoutPage({ onPreview }: { onPreview: () => void }) {
  const { settings, patch, env, api, toast } = useApp();
  return (
    <div className="page-enter space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Masaüstü</h1>
          <p className="text-[13px] text-white/50">Duvar kâğıdınız korunur; üzerinde cam efektli kategori panelleri gösterilir.</p>
        </div>
        {env.demo && (
          <button className="btn btn-accent" onClick={onPreview}>
            <Monitor size={15} /> Masaüstü önizlemesini aç
          </button>
        )}
      </div>

      <Section title="Katman" icon={<Monitor size={15} />}>
        <Row title="Masaüstü panellerini göster" desc="Duvar kâğıdının üzerinde kategori panelleri. Görev çubuğu ve diğer pencereler normal çalışır." icon={<Monitor size={17} />}>
          <Switch checked={settings.overlayEnabled} onChange={(v) => patch({ overlayEnabled: v })} />
        </Row>
        <Row title="Windows masaüstü simgelerini gizle" desc="Yalnızca uygulama açıkken. Kapanışta, çökmede ve kaldırmada orijinal simgeler otomatik geri gelir." icon={<EyeOff size={17} />}>
          <Switch checked={settings.hideIcons} onChange={(v) => patch({ hideIcons: v })} />
        </Row>
        <Row title="Panel düzeni" desc="Paneller başlık çubuğundan taşınır, sağ alt köşeden boyutlandırılır, çift tıklayarak küçültülür." icon={<LayoutGrid size={17} />}>
          <div className="flex rounded-lg bg-black/25 p-0.5">
            {(['grid', 'list'] as const).map((v) => (
              <button key={v} onClick={() => patch({ panelView: v })} className={cn('flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs', settings.panelView === v ? 'bg-white/15 text-white' : 'text-white/55')}>
                {v === 'grid' ? <LayoutGrid size={13} /> : <List size={13} />}
                {v === 'grid' ? 'Simge' : 'Liste'}
              </button>
            ))}
          </div>
          <button className="btn" onClick={() => (patch({ layouts: {} }), toast('Panel düzeni sıfırlandı'))}>
            <RotateCcw size={14} /> Sıfırla
          </button>
        </Row>
      </Section>

      <Section title="Kişiselleştirme" icon={<Palette size={15} />}>
        <Row title="Vurgu rengi" icon={<Palette size={17} />}>
          <div className="flex gap-1.5">
            {PALETTE.map((c) => (
              <button key={c} onClick={() => patch({ accent: c })} className={cn('h-6 w-6 rounded-full border-2 transition-transform hover:scale-110', settings.accent === c ? 'border-white' : 'border-transparent')} style={{ background: c }} />
            ))}
            <input type="color" value={settings.accent} onChange={(e) => patch({ accent: e.target.value })} className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0" />
          </div>
        </Row>
        <Row title="Cam saydamlığı" desc="Düşük değer duvar kâğıdını daha çok gösterir." icon={<Sparkles size={17} />}>
          <Slider value={settings.glass} min={0.1} max={0.85} step={0.01} onChange={(v) => patch({ glass: v })} />
        </Row>
        <Row title="Bulanıklık" icon={<Sparkles size={17} />}>
          <Slider value={settings.blur} min={0} max={50} step={1} onChange={(v) => patch({ blur: v })} />
        </Row>
        <Row title="Panel teması" icon={<Palette size={17} />}>
          <div className="flex rounded-lg bg-black/25 p-0.5">
            {(['dark', 'light'] as const).map((v) => (
              <button key={v} onClick={() => patch({ theme: v })} className={cn('rounded-md px-3 py-1 text-xs', settings.theme === v ? 'bg-white/15 text-white' : 'text-white/55')}>
                {v === 'dark' ? 'Koyu' : 'Açık'}
              </button>
            ))}
          </div>
        </Row>
      </Section>

      <Section title="Güvenli geri dönüş" icon={<LifeBuoy size={15} />}>
        <Row title="Windows masaüstü simgelerini şimdi geri getir" desc="Bir sorun yaşarsanız tek tıkla orijinal masaüstünü geri yükler ve gizlemeyi kapatır." icon={<LifeBuoy size={17} />}>
          <button className="btn" onClick={async () => (await api.restoreDesktop(), toast('Windows masaüstü simgeleri geri getirildi'))}>
            Geri getir
          </button>
        </Row>
      </Section>
    </div>
  );
}

export function SearchPage() {
  const { snap } = useApp();
  const actions = useItemActions();
  const [q, setQ] = useState('');
  const res = searchItems(snap, q, 60);
  const cat = (id: string) => snap.categories.find((c) => c.id === id);
  return (
    <div className="page-enter flex h-full flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">Arama</h1>
        <p className="text-[13px] text-white/50">Ad, uzantı, kategori, sürüm ve okunabilir içerik özetlerinde yerel arama.</p>
      </div>
      <div className="relative">
        <SearchIcon size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/45" />
        <input autoFocus className="input !h-11 !pl-10 !text-sm" placeholder="ör. mog stats, wordpress, fatura, .zip…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="card scroll-thin min-h-0 flex-1 overflow-y-auto p-2">
        {!q && <div className="grid h-40 place-items-center text-sm text-white/45">{snap.items.length} öğe içinde aramaya başlayın.</div>}
        {q && res.length === 0 && <div className="grid h-40 place-items-center text-sm text-white/45">Sonuç bulunamadı.</div>}
        {res.map((it) => (
          <div key={it.id} onDoubleClick={() => actions.open(it)} onContextMenu={(e) => (e.preventDefault(), actions.menuFor(it, e.clientX, e.clientY))} className="flex items-center gap-3 rounded-xl px-2.5 py-2 hover:bg-white/[0.06]">
            <FileGlyph item={it} size={32} color={cat(it.category)?.color} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px] text-white">{it.name}</div>
              <div className="truncate text-xs text-white/45">{it.snippet || it.path}</div>
            </div>
            <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-xs text-white/80">
              <CategoryIcon cat={cat(it.category)} size={12} /> {cat(it.category)?.name}
            </span>
            <button className="btn !h-8" onClick={() => actions.open(it)}>
              Aç
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SettingsPage() {
  const { settings, patch, env, api, update, toast } = useApp();
  const [ignored, setIgnored] = useState(settings.ignoredPatterns.join(', '));
  const upd = update;
  const updText = !upd ? '' : { dev: 'Geliştirme sürümünde güncelleme kontrolü yapılmaz.', 'no-url': 'Önce geçerli bir https:// güncelleme adresi girin.', checking: 'Denetleniyor…', latest: 'En güncel sürümü kullanıyorsunuz.', available: `Yeni sürüm bulundu: ${upd.version}`, downloading: `İndiriliyor… %${upd.percent ?? 0}`, ready: `Sürüm ${upd.version} indirildi, yeniden başlatınca kurulur.`, error: 'Hata: ' + (upd.message ?? '') }[upd.status];
  return (
    <div className="page-enter space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">Ayarlar</h1>
        <p className="text-[13px] text-white/50">Başlangıç, gizlilik, güncelleme ve güvenlik tercihleri.</p>
      </div>

      <Section title="Başlangıç ve sistem tepsisi" icon={<Power size={15} />}>
        <Row title="Windows açıldığında otomatik başlat" desc={env.packaged || env.demo ? 'Arka planda, sistem tepsisinde sessizce başlar.' : 'Yalnızca kurulu (Setup.exe) sürümde etkindir.'} icon={<Power size={17} />}>
          <Switch checked={settings.autoStart} onChange={(v) => patch({ autoStart: v })} />
        </Row>
        <Row title="Pencereyi kapatınca sistem tepsisinde çalışmaya devam et" desc="Kapalı: X düğmesi uygulamayı tamamen kapatır ve masaüstü simgelerini geri getirir." icon={<Bell size={17} />}>
          <Switch checked={settings.closeToTray} onChange={(v) => patch({ closeToTray: v })} />
        </Row>
      </Section>

      <Section title="Gizlilik" icon={<Lock size={15} />}>
        <Row title="Tüm analizler bu bilgisayarda yapılır" desc="Dosya adları ve içerikler hiçbir zaman dışarı gönderilmez. Arayüz, içerik güvenlik politikasıyla ağ erişiminden kısıtlanmıştır." icon={<ShieldCheck size={17} />}>
          <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs text-emerald-300">Yalnızca yerel</span>
        </Row>
        <Row title="Okunabilir içerik analizi" desc="Küçük metin dosyalarının ilk bölümü, klasör yapıları ve ZIP dosya adları kategori tespiti için okunur. İçerik saklanmaz; yalnızca kısa özet bellekte tutulur." icon={<FileText size={17} />}>
          <Switch checked={settings.contentAnalysis} onChange={(v) => patch({ contentAnalysis: v })} />
        </Row>
        <Row title="Yoksayılacak adlar" desc="Virgülle ayırın. Bu sözcükleri içeren öğeler panellerde gösterilmez." icon={<EyeOff size={17} />}>
          <input className="input !w-64" value={ignored} onChange={(e) => setIgnored(e.target.value)} onBlur={() => patch({ ignoredPatterns: ignored.split(',').map((s) => s.trim()).filter(Boolean) })} placeholder="gizli, temp" />
        </Row>
      </Section>

      <Section title="Güncelleme" icon={<Download size={15} />}>
        <Row title="Güncelleme adresi (HTTPS)" desc="Yalnızca siz bir adres girip kontrol ettiğinizde ağa bağlanılır. Hiçbir kullanıcı verisi gönderilmez." icon={<Download size={17} />}>
          <input className="input !w-72" placeholder="https://güncelleme.örnek.com/mog/" defaultValue={settings.updateUrl} onBlur={(e) => patch({ updateUrl: e.target.value.trim() })} />
        </Row>
        <Row title="Açılışta güncellemeleri denetle" icon={<RefreshCw size={17} />}>
          <Switch checked={settings.autoUpdate} onChange={(v) => patch({ autoUpdate: v })} />
        </Row>
        <Row title={`Sürüm ${env.version}`} desc={updText} icon={<Sparkles size={17} />}>
          {upd?.status === 'available' ? (
            <button className="btn btn-accent" onClick={() => api.downloadUpdate()}>
              İndir
            </button>
          ) : upd?.status === 'ready' ? (
            <button className="btn btn-accent" onClick={() => api.installUpdate()}>
              Yeniden başlat ve kur
            </button>
          ) : (
            <button className="btn" onClick={() => (api.checkUpdates(), env.demo && toast('Önizleme modunda güncelleme denetlenmez'))}>
              Şimdi denetle
            </button>
          )}
        </Row>
      </Section>

      <Section title="Güvenlik ve kurtarma" icon={<ShieldCheck size={15} />}>
        <Row title="Kurtarma gözcüsü" desc="Uygulama beklenmedik şekilde sonlanırsa (çökme, görev yöneticisi) Windows masaüstü simgeleri otomatik geri getirilir." icon={<LifeBuoy size={17} />}>
          <Switch checked={settings.watchdog} onChange={(v) => patch({ watchdog: v })} />
        </Row>
        <Row title="Masaüstü simgelerini şimdi geri getir" desc="Acil durum düğmesi: gizlemeyi kapatır." icon={<RotateCcw size={17} />}>
          <button className="btn" onClick={async () => (await api.restoreDesktop(), toast('Simgeler geri getirildi'))}>
            Geri getir
          </button>
        </Row>
        <Row title="Günlük dosyaları" desc={env.userData || 'Yalnızca kurulu uygulamada.'} icon={<FileText size={17} />}>
          <button className="btn" onClick={() => api.openLogs()}>
            Klasörü aç
          </button>
        </Row>
      </Section>

      <div className="flex justify-end">
        <button className="btn btn-danger" onClick={() => (api.quit(), env.demo && toast('Önizleme modunda çıkış yapılmaz'))}>
          <Power size={14} /> Uygulamadan çık (simgeleri geri getirir)
        </button>
      </div>
    </div>
  );
}
