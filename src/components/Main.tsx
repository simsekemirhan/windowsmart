import { useCallback, useEffect, useState } from 'react';
import { Home, Layers, Monitor, Search, Settings, Wand2, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../lib/store';
import { cn } from '../lib/utils';
import { Overview } from '../pages/Overview';
import { Categories } from '../pages/Categories';
import { Rules } from '../pages/Rules';
import { LayoutPage, SearchPage, SettingsPage } from '../pages/Preferences';
import { Desktop } from './Desktop';

const NAV = [
  { id: '', label: 'Genel Bakış', icon: Home },
  { id: 'categories', label: 'Kategoriler', icon: Layers },
  { id: 'rules', label: 'Akıllı Kurallar', icon: Wand2 },
  { id: 'layout', label: 'Masaüstü', icon: Monitor },
  { id: 'search', label: 'Arama', icon: Search },
  { id: 'settings', label: 'Ayarlar', icon: Settings },
];

const readHash = () => location.hash.replace(/^#\/?/, '');

export function Main() {
  const { api, env, snap, scanning } = useApp();
  const [route, setRoute] = useState(readHash());
  const [preview, setPreview] = useState(false);

  const go = useCallback((r: string) => {
    history.replaceState(null, '', '#/' + r);
    setRoute(r);
  }, []);

  useEffect(() => {
    const off = api.onNavigate((p) => go(p));
    const hc = () => setRoute(readHash());
    window.addEventListener('hashchange', hc);
    return () => {
      off();
      window.removeEventListener('hashchange', hc);
    };
  }, [api, go]);

  useEffect(() => {
    document.body.classList.toggle('mica', env.isWin11);
  }, [env.isWin11]);

  const [page, sub = ''] = route.split('/');

  if (preview)
    return (
      <>
        <Desktop preview />
        <button data-solid className="btn btn-accent fixed left-4 top-4 z-[90]" onClick={() => setPreview(false)}>
          <X size={15} /> Önizlemeyi kapat
        </button>
      </>
    );

  return (
    <div className="app-shell flex h-full flex-col">
      <header className={cn('titlebar-drag flex h-[64px] flex-none items-center gap-3 px-5', api.isDesktopApp && 'pr-[160px]')}>
        <img src="data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%232563eb'/%3E%3Cstop offset='1' stop-color='%238b5cf6'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect x='2' y='2' width='60' height='60' rx='15' fill='url(%23g)'/%3E%3Crect x='12' y='12' width='26' height='20' rx='4' fill='white' opacity='.95'/%3E%3Crect x='42' y='12' width='11' height='30' rx='4' fill='white' opacity='.7'/%3E%3Crect x='12' y='36' width='26' height='16' rx='4' fill='white' opacity='.7'/%3E%3Crect x='42' y='46' width='11' height='6' rx='3' fill='white' opacity='.5'/%3E%3C/svg%3E" className="h-9 w-9" alt="" />
        <div className="leading-tight">
          <div className="text-[15px] font-semibold text-white">MOG Desktop</div>
          <div className="text-xs text-white/50">Akıllı masaüstü düzenleyicisi · dosyalarınızı analiz edin, gruplayın, masaüstünüzü temiz tutun</div>
        </div>
        {env.demo && <span className="no-drag ml-auto rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-[11px] text-amber-200">Tarayıcı önizlemesi · örnek veri</span>}
      </header>

      <div className="flex min-h-0 flex-1 gap-4 px-4 pb-4">
        <nav className="flex w-[210px] flex-none flex-col">
          <div className="space-y-1">
            {NAV.map((n) => (
              <button key={n.id} onClick={() => go(n.id)} className={cn('relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[13.5px] transition-colors', page === n.id ? 'bg-white/12 text-white' : 'text-white/70 hover:bg-white/[0.07] hover:text-white')}>
                {page === n.id && <span className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full" style={{ background: 'var(--accent)' }} />}
                <n.icon size={18} /> {n.label}
              </button>
            ))}
          </div>
          <div className="mt-auto space-y-2">
            <div className="card flex items-start gap-2 p-2.5 text-[11.5px] leading-snug text-white/55">
              <ShieldCheck size={15} className="mt-0.5 flex-none text-emerald-300" />
              <span>Analiz yalnızca bu bilgisayarda yapılır. Dosyalar taşınmaz, silinmez.</span>
            </div>
            <div className="px-1 text-[11px] text-white/35">
              {scanning ? 'Taranıyor…' : `${snap.items.length} öğe izleniyor`} · v{env.version}
            </div>
          </div>
        </nav>

        <main key={page} className="scroll-thin min-w-0 flex-1 overflow-y-auto pr-1">
          {page === '' && <Overview go={go} />}
          {page === 'categories' && <Categories selected={sub} go={go} />}
          {page === 'rules' && <Rules tab={sub} go={go} />}
          {page === 'layout' && <LayoutPage onPreview={() => setPreview(true)} />}
          {page === 'search' && <SearchPage />}
          {page === 'settings' && <SettingsPage />}
        </main>
      </div>
    </div>
  );
}
