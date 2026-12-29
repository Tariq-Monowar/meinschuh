import { useMemo, useSyncExternalStore, type ComponentProps, type MouseEvent } from 'react';

/**
 * The three addresses of this site need no router library: the address is the state, links change it in place.
 *
 * Every partner has an address of their own in front: `/theo`, `/theo/<shoe>`, `/theo/<shoe>/gestalten`. The pages do not
 * know about it: they link to `/<shoe>`, and this file puts the partner in front.
 */

/** A shoe's id (cuid or uuid, the catalogue has both). No partner's address looks like one: old links begin with the shoe */
const SCHUH_ID = /^(?:c[a-z0-9]{24}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;

/** The partner in the address bar („theo“); null in an address without one */
export function partnerImWeg(): string | null {
  const erstes = lesbar(window.location.pathname.split('/')[1] ?? '');
  return erstes && !SCHUH_ID.test(erstes) ? erstes : null;
}

/** The page inside the partner's address: `/theo/<shoe>` → `/<shoe>` */
const ohnePartner = (pfad: string) => (partnerImWeg() === null ? pfad : `/${pfad.split('/').slice(2).join('/')}`);

/** A page of this site as it stands in the address bar: `/<shoe>` → `/theo/<shoe>` */
const mitPartner = (ziel: string, partner = partnerImWeg()) =>
  partner === null ? ziel : `/${encodeURIComponent(partner)}${ziel.replace(/^\/(?=$|[?#])/, '')}`;

/** Puts the partner's right address in the address bar, the page stays (old link without it, or an older address) */
export function setzePartnerImWeg(partner: string | null | undefined) {
  if (!partner || partner === partnerImWeg()) return;
  const { pathname, search, hash } = window.location;
  window.history.replaceState(window.history.state, '', mitPartner(ohnePartner(pathname) + search + hash, partner));
  window.dispatchEvent(new Event(EREIGNIS));
}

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

export function gehe(seite: string) {
  const ziel = mitPartner(seite);
  if (ziel !== adresse()) window.history.pushState(null, '', ziel);
  neu = ++zaehler;
  window.dispatchEvent(new Event(EREIGNIS));
}

function lesbar(teil: string) {
  try {
    return decodeURIComponent(teil);
  } catch {
    return teil;
  }
}

export function useWeg() {
  const weg = useSyncExternalStore(abonnieren, adresse);
  const { teile, suche } = useMemo(() => {
    const url = new URL(weg, window.location.origin);
    return { teile: ohnePartner(url.pathname).split('/').filter(Boolean).map(lesbar), suche: url.searchParams };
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
  return <a href={mitPartner(href)} onClick={klick} {...rest} />;
}
