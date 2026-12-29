import { StrictMode, lazy, Suspense, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import KundenRahmen from '@/components/KundenRahmen';
import Startseite from '@/components/Startseite';
import { useWeg } from '@/lib/router';
import './index.css';

const ladeModellseite = () => import('@/components/Modellseite');
const ladeKonfigurator = () => import('@/components/Konfigurator');
const Modellseite = lazy(ladeModellseite);
const Konfigurator = lazy(ladeKonfigurator);

/** `/`, `/<shoe>` and `/<shoe>/gestalten?variante=<design>` (or `?entwurf=<sent design>`, the partner's link), all behind the partner's address `/theo` (see router) */
function Seite() {
  const { teile, suche, neu } = useWeg();
  const [id, unterseite] = teile;

  // (a new page starts at the top; back and forward keep the place, the browser does that)
  useLayoutEffect(() => {
    if (neu) window.scrollTo(0, 0);
  }, [neu, id, unterseite]);

  if (!id) return <Startseite />;
  if (unterseite === 'gestalten') {
    const entwurf = suche.get('entwurf');
    return <Konfigurator key={`${id} ${entwurf}`} id={id} variante={suche.get('variante')} entwurf={entwurf} />;
  }
  return <Modellseite key={id} id={id} variante={suche.get('variante')} />;
}

// (until 29.12.2026 sent designs stayed in the browser: gone for data protection)
try {
  localStorage.removeItem('kunde_entwuerfe');
} catch {
  // (storage off: nothing there)
}

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <KundenRahmen>
      <Suspense fallback={null}>
        <Seite />
      </Suspense>
    </KundenRahmen>
  </StrictMode>
);

// The other pages, once the first one stands: the next click opens at once
window.addEventListener('load', () => setTimeout(() => void Promise.all([ladeModellseite(), ladeKonfigurator()]), 1500));
