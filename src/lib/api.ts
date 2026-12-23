import { kundenZugang, kundenZugangAus } from './zugang';

type Anfrage = { params?: Record<string, string | number | boolean | null | undefined>; body?: unknown; timeout?: number; signal?: AbortSignal };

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
async function api(pfad: string, { params = {}, body, timeout, signal }: Anfrage = {}) {
  // (waits until the link of the address is taken; without an access nothing is asked)
  const { session } = await kundenZugang();
  const url = new URL(import.meta.env.VITE_API_ENDPOINT + pfad);
  for (const [name, wert] of Object.entries(params)) if (wert !== undefined && wert !== null) url.searchParams.set(name, String(wert));
  const enden = [signal, timeout ? AbortSignal.timeout(timeout) : undefined].filter((ende) => ende !== undefined);
  const antwort = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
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
    if (antwort.status === 401) kundenZugangAus();
    throw new ApiFehler({ status: antwort.status, data });
  }
  return data;
}

/** All shoes of the collection, the 3D ones first with file, configuration and designs (304 when nothing changed) */
export const getThreeDCollection = async (cursor: string | null) =>
  api('/v3/three-d-model/get-collection', { params: { cursor: cursor ?? '', limit: 500 } });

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
  image: string;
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
  isActive: boolean;
}

/** The catalogue's plate soles that can be ordered */
export const getSoles = async (cursor: string | null) => {
  const data = await api('/custom_shafts/sole-catalogue/get', {
    params: { category: 'plate', isActive: true, limit: 100, cursor: cursor || undefined },
  });
  return {
    sohlen: (data?.data?.items ?? []) as SohlenEintrag[],
    weiter: (data?.data?.pagination?.hasMore && data.data.pagination.nextCursor) || null,
  } as { sohlen: SohlenEintrag[]; weiter: string | null };
};
