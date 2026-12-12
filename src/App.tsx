import { AppProvider } from './lib/store';
import { Toast, UiProvider } from './components/ui';
import { Desktop } from './components/Desktop';
import { Main } from './components/Main';

/**
 * Tek arayüz paketi, iki pencere:
 *  - #/desktop  → duvar kâğıdı üzerindeki şeffaf panel katmanı (Electron "overlay" penceresi)
 *  - diğerleri  → yönetim penceresi
 */
export default function App() {
  const isOverlay = location.hash.startsWith('#/desktop');
  return (
    <AppProvider>
      <UiProvider>
        {isOverlay ? <Desktop /> : <Main />}
        <Toast />
      </UiProvider>
    </AppProvider>
  );
}
