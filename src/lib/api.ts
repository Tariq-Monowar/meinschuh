import { kundenZugang, kundenZugangAus } from './zugang';

type Anfrage = { params?: Record<string, string | number | boolean | null | undefined>; body?: unknown; methode?: 'PATCH'; timeout?: number; signal?: AbortSignal };

/** The server answered, but not with what was asked for */
export class ApiFehler extends Error {
  constructor(public response: { status: number; data: unknown }) {
    super(`HTTP ${response.status}`);
  }
}

/**
 * Everything this site asks the server for. The customer login goes with every request; the server lets it into
 * these routes only (role CUSTOMER). Rejects with an ApiFehler (`response`), or without `response` when no answer came.
 */
async function api(pfad: string, { params = {}, body, methode, timeout, signal }: Anfrage = {}) {
  // (waits until the link of the address is taken; without an access nothing is asked)
  const { session } = await kundenZugang();
  const url = new URL(import.meta.env.VITE_API_ENDPOINT + pfad);
  for (const [name, wert] of Object.entries(params)) if (wert !== undefined && wert !== null) url.searchParams.set(name, String(wert));
  const enden = [signal, timeout ? AbortSignal.timeout(timeout) : undefined].filter((ende) => ende !== undefined);
  const antwort = await fetch(url, {
    method: methode ?? (body === undefined ? 'GET' : 'POST'),
    headers: {
      Authorization: session,
      'X-Timezone': Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      ...(body !== undefined && !(body instanceof FormData) && { 'Content-Type': 'application/json' }),
    },
    body: body === undefined || body instanceof FormData ? body : JSON.stringify(body),
    signal: enden.length ? AbortSignal.any(enden) : undefined,
  });
  const data = await antwort.json().catch(() => null);
  if (!antwort.ok) {
    if (antwort.status === 401) kundenZugangAus('ACCESS_EXPIRED');
    if (data?.code === 'PAGE_LOCKED') kundenZugangAus('PAGE_LOCKED');
    throw new ApiFehler({ status: antwort.status, data });
  }
  return data;
}

/** All shoes of the collection, the 3D ones first with file, configuration and designs (304 when nothing changed) */
export const getThreeDCollection = async (cursor: string | null) =>
  api('/v3/three-d-model/get-collection', { params: { cursor: cursor ?? '', limit: 500 } });

/** The shoes that fit the words of the search field, best first, each with the design that fits (a blue one for „blau“) */
export const searchThreeDCollection = async (search: string, signal: AbortSignal) =>
  api('/v3/three-d-model/search-collection', { params: { search }, timeout: 8000, signal });

/** The customer's own words as changes to the shoe they design; only ids of the lists sent come back */
export const createDesignAi = async (body: unknown) =>
  api('/v3/three-d-model/design-ai/create', { body, timeout: 70000 });

/** The customer's own words on the start page: up to three fitting 3D shoes, each with its best design */
export const createShoeFinder = async (body: { wish: string; history: { role: string; text: string }[] }) =>
  api('/v3/three-d-model/shoe-finder/create', { body, timeout: 70000 });

/** What the customer said into the microphone, as text. 422: nothing understood, 502: the speech service is down */
export const transcribeSpeech = async (audio: Blob, dateiname: string, sprache?: string | null, signal?: AbortSignal) => {
  const form = new FormData();
  form.append('audio', audio, dateiname);
  if (sprache) form.append('language', sprache);
  const data = await api('/v3/three-d-model/speech/transcribe', { body: form, timeout: 20000, signal });
  return data as { success: boolean; data?: { text: string; language: string | null } };
};

export interface EntwurfSendung {
  id: string;
  shoe_id: string;
  customer_name: string;
  wish: string;
  /** JSON, see guid.txt of v3/customer-design */
  design: string;
  /** The designed shoe; null: no 3D */
  image: Blob | null;
}

/** The designed shoe to the partner; `aendern`: it was sent before, with this id. 404 then: ordered or deleted */
export const sendDesign = async ({ image, ...felder }: EntwurfSendung, aendern: boolean) => {
  const form = new FormData();
  for (const [name, wert] of Object.entries(felder)) form.append(name, wert);
  if (image) form.append('image', image, 'entwurf');
  const { data } = await api(aendern ? `/v3/customer-design/update/${felder.id}` : '/v3/customer-design/create', {
    body: form,
    methode: aendern ? 'PATCH' : undefined,
    timeout: 60000,
  });
  return data as { id: string; code: string };
};

/** What is stored of a sent design; `design`: see guid.txt of v3/customer-design, create */
export interface GesendeterEntwurf {
  id: string;
  customer_name: string;
  wish: string | null;
  design: unknown;
}

/** A sent design by the id in the partner's link. 404: deleted by the partner, or ordered by now */
export const openDesign = async (id: string) =>
  (await api(`/v3/customer-design/open/${encodeURIComponent(id)}`, { timeout: 20000 })).data as GesendeterEntwurf;

export type FarbkartenArt = 'ledertypen' | 'innenfutter';

export interface FarbkartenEintrag {
  id: string;
  image: string | null;
  image_color: string | null;
  category: string;
  hexa: string | null;
  de_name: string | null;
  it_name: string | null;
}

export const getDigitalColors = async (type: FarbkartenArt, cursor: string | null) => {
  const data = await api('/v3/digital-color/digital-color/get', {
    params: { type, limit: 100, cursor: cursor || undefined },
  });
  return {
    farben: (Array.isArray(data?.data) ? data.data : []) as FarbkartenEintrag[],
    weiter: (data?.pagination?.hasNextPage && data.pagination.nextCursor) || null,
  } as { farben: FarbkartenEintrag[]; weiter: string | null };
};

export interface SohlenEintrag {
  id: string;
  title: string;
  category?: string | null;
  image: string | null;
  description?: string | null;
  brand: string;
  material: string;
  colors?: string[];
  availability?: string | null;
  thickness?: number | number[] | null;
  weight?: string | null;
  sizes?: number[] | null;
  applications?: string[] | null;
  recommended_applications?: string[] | null;
  /** One short line for the customer, the picture of the tread on the 3D shoe (and the mm it covers, where it repeats), mm at the front of a sole with its own heel */
  short_text?: string | null;
  tread_3d?: string | null;
  tread_tile?: number[] | null;
  front_mm?: number | null;
  sortOrder?: number | null;
  isActive: boolean;
}

/** The catalogue's soles that can be ordered */
export const getSoles = async (cursor: string | null) => {
  const data = await api('/custom_shafts/sole-catalogue/get', {
    params: { category: 'plate,walking,Laufsohle_mit_Absatz', isActive: true, limit: 100, cursor: cursor || undefined },
  });
  return {
    sohlen: (data?.data?.items ?? []) as SohlenEintrag[],
    weiter: (data?.data?.pagination?.hasMore && data.data.pagination.nextCursor) || null,
  } as { sohlen: SohlenEintrag[]; weiter: string | null };
};
