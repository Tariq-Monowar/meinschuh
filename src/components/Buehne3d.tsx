import { memo, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import type { ShoeStage, StageInsets } from '@/lib/shoe3d/ShoeStage';
import type { SoleChoice } from '@/lib/shoe3d/sole/soleData';
import type { PartFinish } from '@/lib/shoe3d/types';
import { cn } from '@/lib/utils';
import type { Blick } from './ansichten';
import { Knopf } from './bausteine';
import type { Schuh3d } from './modelle';

/** A tapped part, and the parts a section is about, light up this long (ms) */
const AUFLEUCHTEN_MS = 900;
const NICHTS = { parts: [], seams: false };

export interface Buehne3dGriff {
  /** The shoe as it is dressed now, as a picture; null where no 3D runs */
  bild: () => Promise<string | null>;
}

type Status = 'laedt' | 'da' | 'fehler' | 'langsam' | 'ohne3d';

const MELDUNG: Record<Exclude<Status, 'laedt' | 'da'>, { titel: string; text: string; knopf: string }> = {
  fehler: {
    titel: 'Der 3D-Schuh konnte nicht geladen werden',
    text: 'Du kannst trotzdem weiter gestalten.',
    knopf: 'Erneut versuchen',
  },
  langsam: {
    titel: 'Dein Browser zeigt 3D nur sehr langsam',
    text: 'Die Grafikbeschleunigung ist aus. Du kannst auch ohne 3D weiter gestalten.',
    knopf: 'Trotzdem in 3D anzeigen',
  },
  ohne3d: {
    titel: 'Dein Browser kann kein 3D anzeigen',
    text: 'Du kannst trotzdem weiter gestalten.',
    knopf: 'Erneut versuchen',
  },
};

/** The 3D shoe on the customer's stage. three.js and the shoe are loaded beside the page. */
function Buehne3d({
  schuh,
  finishes,
  sohle,
  blick,
  raender,
  waehlbar,
  zoombar,
  onTeil,
  ref,
}: {
  schuh: Schuh3d;
  finishes: Record<string, PartFinish>;
  sohle: SoleChoice | null;
  /** A new one turns the shoe there (again, too, once the customer turned it away) */
  blick: Blick;
  /** Room taken by the controls over the stage */
  raender: StageInsets;
  /** Parts a tap picks */
  waehlbar: ReadonlySet<string>;
  /** Zooming by mouse wheel would keep a narrow page from scrolling */
  zoombar: boolean;
  onTeil: (teil: string) => void;
  ref?: Ref<Buehne3dGriff>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const buehne = useRef<ShoeStage | null>(null);
  const [status, setStatus] = useState<Status>('laedt');
  const [anteil, setAnteil] = useState(0);
  const [versuch, setVersuch] = useState({ nr: 0, auchLangsam: false });
  const [leuchtet, setLeuchtet] = useState<readonly string[]>([]);

  const aktuell = useRef({ finishes, sohle, blick, raender, waehlbar, zoombar, onTeil });
  aktuell.current = { finishes, sohle, blick, raender, waehlbar, zoombar, onTeil };

  useImperativeHandle(
    ref,
    () => ({
      bild: async () => (await buehne.current?.picture())?.canvas.toDataURL('image/webp', 0.92) ?? null,
    }),
    []
  );

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let weg = false;
    let verloren = false;
    let neu: ShoeStage | null = null;
    setStatus('laedt');
    setAnteil(0);

    const start = async () => {
      const { ShoeStage, SlowGraphicsError, NoGraphicsError } = await import('@/lib/shoe3d/ShoeStage');
      if (weg) return;
      try {
        neu = new ShoeStage(
          element,
          schuh.stage,
          {
            onProgress: (share) => !weg && setAnteil(share),
            onPick: (teil) => {
              setLeuchtet([teil]);
              aktuell.current.onTeil(teil);
            },
            onLost: () => {
              if (weg) return;
              verloren = true;
              buehne.current = null;
              setStatus('fehler');
            },
          },
          { evenIfSlow: versuch.auchLangsam, lightColor: '#1a1a1a' }
        );
        const jetzt = aktuell.current;
        neu.setInsets(jetzt.raender);
        neu.setView(jetzt.blick.ansicht, false);
        neu.setZoomable(jetzt.zoombar);
        neu.setLight(NICHTS, jetzt.waehlbar);
        void neu.setSole(jetzt.sohle);
        await neu.load(jetzt.finishes);
        if (weg || verloren) return;
        buehne.current = neu;
        // (what changed while the shoe was loading)
        if (aktuell.current.finishes !== jetzt.finishes) void neu.setFinishes(aktuell.current.finishes);
        if (aktuell.current.sohle !== jetzt.sohle) neu.setSole(aktuell.current.sohle).catch(() => undefined);
        setStatus('da');
      } catch (error) {
        if (weg) return;
        neu?.dispose();
        neu = null;
        setStatus(error instanceof SlowGraphicsError ? 'langsam' : error instanceof NoGraphicsError ? 'ohne3d' : 'fehler');
      }
    };

    // (a mount that React takes back at once, in development, starts nothing)
    const timer = window.setTimeout(() => start().catch(() => !weg && setStatus('fehler')), 30);
    const groesse = new ResizeObserver(() => neu?.resize(element.clientWidth, element.clientHeight));
    groesse.observe(element);
    // out of sight (a narrow page is scrolled past it) the stage rests
    const sicht = new IntersectionObserver((eintraege) => neu?.setActive(eintraege[eintraege.length - 1].isIntersecting));
    sicht.observe(element);
    return () => {
      weg = true;
      window.clearTimeout(timer);
      groesse.disconnect();
      sicht.disconnect();
      buehne.current = null;
      neu?.dispose();
    };
  }, [schuh, versuch]);

  useEffect(() => void buehne.current?.setFinishes(finishes), [finishes]);
  // (should its data not load, the shoe keeps the sole it stands on)
  useEffect(() => void buehne.current?.setSole(sohle).catch(() => undefined), [sohle]);
  useEffect(() => {
    if (status !== 'da') return;
    buehne.current?.setView(blick.ansicht);
    setLeuchtet(blick.teile);
  }, [blick, status]);
  useEffect(() => buehne.current?.setInsets(raender), [raender, status]);
  useEffect(() => buehne.current?.setZoomable(zoombar), [zoombar, status]);
  useEffect(() => {
    buehne.current?.setLight(leuchtet.length ? { parts: leuchtet, seams: false } : NICHTS, waehlbar);
  }, [leuchtet, waehlbar, status]);
  useEffect(() => {
    if (!leuchtet.length) return;
    const timer = window.setTimeout(() => setLeuchtet([]), AUFLEUCHTEN_MS);
    return () => window.clearTimeout(timer);
  }, [leuchtet]);

  const meldung = status === 'laedt' || status === 'da' ? null : MELDUNG[status];
  return (
    <div className="absolute inset-0">
      <div
        ref={host}
        role="img"
        aria-label={`${schuh.stage.name} in 3D, zum Drehen ziehen`}
        className={cn('absolute inset-0 transition-opacity duration-300', status === 'da' ? 'opacity-100' : 'opacity-0')}
      />
      <div
        aria-hidden={status === 'da'}
        className={cn(
          'pointer-events-none absolute flex flex-col items-center justify-center transition-opacity duration-300',
          status === 'da' ? 'opacity-0' : 'opacity-100'
        )}
        style={{ top: raender.top, right: raender.right, bottom: raender.bottom, left: raender.left }}
      >
        <img
          src={schuh.poster}
          alt=""
          className={cn('min-h-0 w-full flex-1 object-contain mix-blend-multiply', status === 'laedt' ? 'opacity-60' : 'opacity-30')}
        />
        {status === 'laedt' ? (
          <span
            role="status"
            className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-3 rounded-full bg-white/85 px-4 py-2.5 text-[13.5px] font-medium whitespace-nowrap text-[#1f2421] shadow-[0_8px_24px_rgba(31,36,33,.12)] backdrop-blur-md"
          >
            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-[#e6e2da]">
              <span
                className="block h-full rounded-full bg-[#1f2421] transition-[width] duration-300"
                style={{ width: `${Math.round(6 + anteil * 94)}%` }}
              />
            </span>
            Dein Schuh wird geladen
            <span className="w-9 text-right text-[#7a7e7a] tabular-nums">{Math.round(6 + anteil * 94)} %</span>
          </span>
        ) : null}
      </div>
      {meldung ? (
        <div className="absolute inset-0 grid place-items-center p-5">
          <div role="status" className="flex max-w-90 flex-col items-center gap-3 border border-[#cfcfcf] bg-white p-6 text-center">
            <b className="font-medium">{meldung.titel}</b>
            <p className="text-[15px] text-[#555]">{meldung.text}</p>
            <Knopf onClick={() => setVersuch(({ nr }) => ({ nr: nr + 1, auchLangsam: status === 'langsam' }))}>
              {meldung.knopf}
            </Knopf>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default memo(Buehne3d);
