import { useMemo, useSyncExternalStore, type ComponentProps, type MouseEvent } from 'react';

/** The three addresses of this site need no router library: the address is the state, links change it in place. */

const EREIGNIS = 'weg';
const adresse = () => window.location.pathname + window.location.search;
/** Number of the last page opened by a link; 0 after back / forward */
let neu = 0;
let zaehler = 0;

function abonnieren(melden: () => void) {
  const zurueck = () => {
    neu = 0;
    melden();
  };
  window.addEventListener('popstate', zurueck);
  window.addEventListener(EREIGNIS, melden);
  return () => {
    window.removeEventListener('popstate', zurueck);
    window.removeEventListener(EREIGNIS, melden);
  };
}

export function gehe(ziel: string) {
  if (ziel !== adresse()) window.history.pushState(null, '', ziel);
  neu = ++zaehler;
  window.dispatchEvent(new Event(EREIGNIS));
}

const lesbar = (teil: string) => {
  try {
    return decodeURIComponent(teil);
  } catch {
    return teil;
  }
};

export function useWeg() {
  const weg = useSyncExternalStore(abonnieren, adresse);
  const { teile, suche } = useMemo(() => {
    const url = new URL(weg, window.location.origin);
    return { teile: url.pathname.split('/').filter(Boolean).map(lesbar), suche: url.searchParams };
  }, [weg]);
  return { teile, suche, neu };
}

export default function Link({ href, onClick, ...rest }: ComponentProps<'a'> & { href: string }) {
  const klick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    // (a new tab or window stays the browser's job)
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    gehe(href);
  };
  return <a href={href} onClick={klick} {...rest} />;
}
