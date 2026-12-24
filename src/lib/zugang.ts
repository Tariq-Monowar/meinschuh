/**
 * The customer's access to this site. There is no login here, and no login of the partner app ever reaches it.
 *
 * The partner copies, mails or sends a link `…/?zugang=<token>`, or the customer scans the shop's QR code. On the
 * first opening this browser takes the link (POST v3/customer-access/open with the browser's own random id) and
 * gets a customer login for 7 days. A personal link then works in this browser only; the QR code / website link
 * gives every browser its own access.
 *
 * The partner looks at the page with a preview link (from the partner app, usable for 10 minutes): two hours, not
 * counted as a customer. While it runs, a personal link opened in this browser is not taken: it stays free for the
 * customer.
 */

const SITZUNG = 'kunde_zugang';
const GERAET = 'kunde_geraet';

export type KundenSitzung = {
  session: string;
  expiresAt: string;
  partner: { name: string | null; location: string | null };
  /** The partner's own look at the page */
  preview?: boolean;
};

export type ZugangFehler =
  | 'LINK_USED'
  | 'LINK_EXPIRED'
  | 'ACCESS_EXPIRED'
  | 'LINK_INVALID'
  | 'PAGE_LOCKED'
  | 'TOO_MANY'
  | 'OFFLINE'
  | 'KEIN_ZUGANG';

const imBrowser = () => typeof window !== 'undefined';

function zugangImLink(): string | null {
  return imBrowser() ? new URLSearchParams(window.location.search).get('zugang') : null;
}

/** What a token says about itself (not checked here: the server does that) */
function inhaltVon(token: string | null | undefined): Record<string, unknown> {
  try {
    const teil = (token?.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(teil)) ?? {};
  } catch {
    return {};
  }
}

/** The customer's session of this browser while its days run, else null */
export function kundenSitzung(): KundenSitzung | null {
  if (!imBrowser()) return null;
  try {
    const sitzung = JSON.parse(localStorage.getItem(SITZUNG) ?? 'null') as KundenSitzung | null;
    return sitzung?.session && new Date(sitzung.expiresAt).getTime() > Date.now() ? sitzung : null;
  } catch {
    return null;
  }
}

/** There is something to ask the server with: a link in the address, or a running session */
export const hatZugang = () => Boolean(zugangImLink() || kundenSitzung());

/** Whose collection is stored in this browser: the partner's id */
export const betriebDerSitzung = () => String(inhaltVon(kundenSitzung()?.session).id ?? '');

/** The browser's own random id (only its hash reaches the server) */
function geraet(): string {
  let id = localStorage.getItem(GERAET);
  if (!id || id.length < 32) {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(GERAET, id);
  }
  return id;
}

/**
 * The link without ?zugang in the address bar: copying the address never passes the access on. Called by the mounted
 * page once the link is settled (before that the router would write the old address back). A link that could not be
 * taken yet (OFFLINE, TOO_MANY, PAGE_LOCKED) stays for the next try.
 */
export function linkAusAdresse() {
  if (!zugangImLink() || !laeuft) return;
  const url = new URL(window.location.href);
  url.searchParams.delete('zugang');
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

const abgelehnt = (grund: ZugangFehler) => {
  const promise = Promise.reject<KundenSitzung>(grund);
  promise.catch(() => undefined);
  return promise;
};

async function linkOeffnen(token: string, gespeichert: KundenSitzung | null): Promise<KundenSitzung> {
  let antwort: Response;
  try {
    antwort = await fetch(`${import.meta.env.VITE_API_ENDPOINT}/v3/customer-access/open`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, device: geraet() }),
    });
  } catch {
    laeuft = null;
    throw 'OFFLINE' satisfies ZugangFehler;
  }
  const inhalt = await antwort.json().catch(() => null);
  // (the page is closed for this shop: the link is not used up and works again once it is open)
  if (inhalt?.code === 'PAGE_LOCKED') {
    laeuft = null;
    throw 'PAGE_LOCKED' satisfies ZugangFehler;
  }
  // (too many tries, or the server is down for a moment: the link stays in the address for the next try)
  if (antwort.status === 429 || antwort.status >= 500) {
    laeuft = null;
    throw antwort.status === 429 ? 'TOO_MANY' : 'OFFLINE';
  }
  if (!antwort.ok || !inhalt?.data?.session) {
    // (a link this browser cannot take: its own still running access stays)
    if (gespeichert) return gespeichert;
    throw inhalt?.code ?? 'LINK_INVALID';
  }
  const sitzung = inhalt.data as KundenSitzung;
  localStorage.setItem(SITZUNG, JSON.stringify(sitzung));
  window.dispatchEvent(new Event('kunden-zugang-da'));
  return sitzung;
}

let laeuft: Promise<KundenSitzung> | null = null;

/**
 * The customer login of this browser: takes the link in the address once (all requests of the page wait for it),
 * else the stored one. Rejects with a ZugangFehler.
 */
export function kundenZugang(): Promise<KundenSitzung> {
  if (laeuft) return laeuft;
  const token = zugangImLink();
  const gespeichert = kundenSitzung();
  if (!token) {
    laeuft = gespeichert
      ? Promise.resolve(gespeichert)
      : abgelehnt(localStorage.getItem(SITZUNG) ? 'ACCESS_EXPIRED' : 'KEIN_ZUGANG');
    return laeuft;
  }
  // (`l`: a personal link, for one browser only)
  if (gespeichert?.preview && inhaltVon(token).l) {
    laeuft = Promise.resolve(gespeichert);
    return laeuft;
  }
  laeuft = linkOeffnen(token, gespeichert);
  laeuft.catch(() => undefined);
  return laeuft;
}

/** The server no longer takes the customer login (its days are over, or the page is closed): the page shows why */
export function kundenZugangAus(grund: 'ACCESS_EXPIRED' | 'PAGE_LOCKED') {
  laeuft = abgelehnt(grund);
  window.dispatchEvent(new CustomEvent<ZugangFehler>('kunden-zugang-aus', { detail: grund }));
}
