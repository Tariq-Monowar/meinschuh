import { useEffect, useMemo, useState } from 'react';
import Link from '@/lib/router';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Footprints, Palette, Ruler, Rotate3d } from 'lucide-react';
import { useColorCard } from '@/lib/farbkarte';
import { cn } from '@/lib/utils';
import { Schimmer } from './Assistent';
import { KNOPF, Lederstueck, Schalter, TEXTKNOPF, Textknopf } from './bausteine';
import { lederName, merkeKarte } from './farben';
import { BEIDE, bildserver, FOTO_KARTE, fotoQuelle, merkeKartenbild, seitenfotoVorladen, type Modell, type Variante } from './modelle';
import { usePartner } from './partner';
import { useSeitentitel } from './seitentitel';
import MeineEntwuerfe from './MeineEntwuerfe';
import { gleichGross, useSchuhlage } from './schuhlage';
import { useKollektion } from './useKollektion';

type Kollektion = ReturnType<typeof useKollektion>;

const SPALTE = 'mx-auto w-full max-w-[1280px] px-[max(4vw,16px)]';
const KATEGORIEN = ['Sneaker', 'Knöchelhoch', 'Halbschuhe', 'Sandalen'];
/** Three big shoes in a row; phones two */
const REIHE = 'grid grid-cols-2 gap-x-3 gap-y-8 min-[560px]:gap-x-5 min-[860px]:grid-cols-3 min-[860px]:gap-x-6 min-[860px]:gap-y-14';
const WECHSEL_MS = 4200;

const ABLAUF = [
  { Zeichen: Footprints, titel: 'Modell wählen', text: 'Such dir deinen Schuh aus der Kollektion aus.' },
  { Zeichen: Palette, titel: 'Leder und Farben gestalten', text: 'Live am Schuh, jede Änderung sofort sichtbar.' },
  { Zeichen: Ruler, titel: 'Nach Maß gefertigt', text: 'Aus italienischem Leder, direkt aus Italien.' },
];

type Sortierung = 'beliebt' | 'name' | 'preis';
interface Filter {
  wer: string | null;
  kategorie: string;
  nur3d: boolean;
  sortierung: Sortierung;
}
/** Kept while the page is open: coming back from a shoe shows the same list */
let zuletzt: Filter = { wer: null, kategorie: 'Alle', nur3d: true, sortierung: 'beliebt' };
/** Where the page stood when a shoe was opened; coming back lands there again, not at the top */
let zurueckBei: number | null = null;

const sanft = (): ScrollBehavior =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
const zurKollektion = () => document.getElementById('kollektion')?.scrollIntoView({ behavior: sanft() });

/** Back to `y`: again while the list below is still loading and the page is too short; stops when the customer scrolls */
function zurueckNach(y: number) {
  const bis = performance.now() + 1500;
  let laeuft = true;
  const halt = () => (laeuft = false);
  const ereignisse = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
  ereignisse.forEach((name) => window.addEventListener(name, halt, { once: true, passive: true }));
  const schritt = () => {
    if (!laeuft) return;
    window.scrollTo({ top: y, behavior: 'instant' });
    if (Math.abs(window.scrollY - y) > 2 && performance.now() < bis) requestAnimationFrame(schritt);
    else ereignisse.forEach((name) => window.removeEventListener(name, halt));
  };
  requestAnimationFrame(schritt);
}

/** The customer's start page: the partner's name, the way into designing a shoe yourself, the collection. */
export default function Startseite() {
  useSeitentitel('Dein Maßschuh');
  const partner = usePartner();
  const kollektion = useKollektion();
  const [filter, setFilter] = useState(zuletzt);
  const aendern = (teil: Partial<Filter>) => setFilter((zuletzt = { ...filter, ...teil }));

  useEffect(() => {
    if (zurueckBei === null) return;
    zurueckNach(zurueckBei);
    zurueckBei = null;
  }, []);

  const zeige = (wer: string) => {
    aendern({ wer: filter.wer === wer ? null : wer });
    zurKollektion();
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#efece6] bg-[#fbfaf8]/85 backdrop-blur-md">
        <div
          className={cn(
            SPALTE,
            'grid min-h-18 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 max-[700px]:min-h-15 max-[700px]:grid-cols-[minmax(0,1fr)_auto] max-[700px]:gap-3'
          )}
        >
          <nav className="flex gap-1.5 max-[700px]:order-2 max-[700px]:justify-end" aria-label="Kollektion">
            {BEIDE.map((wer) => (
              <button
                key={wer}
                type="button"
                aria-pressed={filter.wer === wer}
                onClick={() => zeige(wer)}
                className={cn(
                  'min-h-10 cursor-pointer rounded-full px-4 text-[15px] transition-colors max-[420px]:px-3',
                  filter.wer === wer ? 'bg-[#1f2421] text-white' : 'text-[#1f2421] hover:bg-black/[.05]'
                )}
              >
                {wer}
              </button>
            ))}
          </nav>
          <div className="min-w-0 text-center leading-[1.1] max-[700px]:order-1 max-[700px]:text-left">
            <span className="block text-[21px] font-bold tracking-[.1em] uppercase max-[700px]:line-clamp-2 max-[700px]:text-[15px] max-[700px]:tracking-[.06em] max-[700px]:break-words">
              {partner.name}
            </span>
            {partner.ort ? (
              <span className="mt-0.5 block text-[11.5px] tracking-[.16em] text-[#7a7e7a] uppercase">{partner.ort}</span>
            ) : null}
          </div>
          <span className="justify-self-end text-right text-[12px] leading-tight text-[#7a7e7a] max-[700px]:hidden">
            Configurator by
            <br />
            <b className="font-semibold tracking-[.12em] text-[#1f2421]">FEETF1RST</b>
          </span>
        </div>
      </header>

      <MeineEntwuerfe modelle={kollektion.modelle} className={SPALTE} />

      <Auftakt modelle={kollektion.modelle} />

      <section className={cn(SPALTE, 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-3.5 py-10')}>
        {ABLAUF.map(({ Zeichen, titel, text }, i) => (
          <motion.div
            key={titel}
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.45, delay: i * 0.08, ease: [0.2, 0.8, 0.2, 1] }}
            className="flex items-start gap-4 rounded-[24px] border border-[#efece6] bg-white p-5"
          >
            <span className="grid size-12 flex-none place-items-center rounded-full bg-[#f3f1ed] text-[#1f2421]">
              <Zeichen aria-hidden className="size-5.5" strokeWidth={1.7} />
            </span>
            <span className="leading-snug">
              <b className="block text-[17px] font-semibold">{titel}</b>
              <span className="mt-0.5 block text-[15.5px] text-[#5b605c]">{text}</span>
            </span>
          </motion.div>
        ))}
      </section>

      <Kollektion kollektion={kollektion} filter={filter} aendern={aendern} />

      <footer className="mt-12 border-t border-[#efece6]">
        <div className={cn(SPALTE, 'flex flex-wrap justify-between gap-3 py-6 text-[13px] text-[#6b706c]')}>
          <span>{[partner.name, partner.ort].filter(Boolean).join(', ')} · Maßschuhe nach deinem Fuß</span>
          <span>Configurator by FeetF1rst</span>
        </div>
      </footer>
    </>
  );
}

const AUFTAKT_SCHUH = 'asti';
/**
 * The designs of the opening, in pictures made for it (1200 × 755, white background; not the 3D pictures of the
 * admin). They are files of this site, so the opening stands before the collection is loaded. `name`: the design in
 * the collection; `farben`: its leathers on the button; `grund`: the stage behind it.
 */
const AUFTAKT = [
  { name: 'Bianco & Blu Notte', datei: 'bianco-blu-notte', farben: ['#ffffff', '#1a2240', '#b8722c'], grund: '#e6e9ef' },
  { name: 'Blu Notte & Cognac', datei: 'blu-notte-cognac', farben: ['#1c2a48', '#b8722c'], grund: '#efe5d9' },
  { name: 'Original', datei: 'original', farben: ['#282a29', '#4a4743'], grund: '#e7e7e4' },
];

/** The leathers of a design as one round piece, cut into stripes */
const lederkreis = (farben: string[]) =>
  `linear-gradient(135deg, ${farben.map((hex, i) => `${hex} ${(i * 100) / farben.length}% ${((i + 1) * 100) / farben.length}%`).join(', ')})`;

/** The opening: the shoe large on a stage in the mood of its design; a tap on a colour dresses it differently. */
function Auftakt({ modelle }: { modelle: Modell[] }) {
  const schuh = modelle.find(({ drei, name }) => drei && name.trim().toLowerCase() === AUFTAKT_SCHUH);
  const [nr, setNr] = useState(0);
  // (changes by itself until the customer picks a design)
  const [selbst, setSelbst] = useState(true);
  // (the other pictures come once the first one stands)
  const [erstesDa, setErstesDa] = useState(false);
  useEffect(() => {
    if (!selbst || !erstesDa || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setNr((n) => (n + 1) % AUFTAKT.length), WECHSEL_MS);
    return () => window.clearInterval(timer);
  }, [selbst, erstesDa]);
  const design = (gesucht: string) => schuh?.varianten.find(({ name }) => name === gesucht);
  const variante = design(AUFTAKT[nr].name);

  const { colors } = useColorCard('ledertypen');
  merkeKarte(colors);
  const band = useMemo(() => {
    const farben = colors ?? modelle.flatMap(({ varianten }) => varianten.flatMap(({ leder }) => leder));
    return [...new Set(farben.map(({ hex }) => hex))].slice(0, 48);
  }, [colors, modelle]);

  return (
    <section className={cn(SPALTE, 'pt-[clamp(12px,2vw,28px)]')}>
      <div
        className="relative isolate overflow-hidden rounded-[28px] transition-colors duration-1000 min-[981px]:rounded-[36px]"
        style={{ backgroundColor: AUFTAKT[nr].grund }}
      >
        {/* light on the stage: white leather stays white in it */}
        <span
          aria-hidden
          className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_75%_42%_at_50%_42%,#fff_35%,transparent)] min-[981px]:bg-[radial-gradient(ellipse_44%_62%_at_69%_44%,#fff_35%,transparent)]"
        />
        <div className="grid px-[clamp(20px,4.5vw,64px)] pt-[clamp(28px,4vw,52px)] pb-[clamp(28px,3.4vw,44px)] min-[981px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] min-[981px]:grid-rows-[1fr_auto_auto_1fr] min-[981px]:gap-x-6">
          <h1 className="text-[clamp(36px,4.7vw,64px)] leading-[1.02] font-bold tracking-[-.035em] text-balance min-[981px]:row-start-2">
            Konfiguriere deinen Maßschuh.
          </h1>
          <div className="min-[981px]:col-start-2 min-[981px]:row-span-4 min-[981px]:row-start-1">
            <div className="relative -mx-3 aspect-1200/755 min-[981px]:mr-[-3%] min-[981px]:ml-[-7%]">
              {AUFTAKT.map(({ name, datei }, i) =>
                i === 0 || erstesDa ? (
                  <img
                    key={datei}
                    src={`/start/asti-${datei}-v3.webp`}
                    alt={i === nr ? `Schuh in ${name}` : ''}
                    fetchPriority={i ? 'low' : 'high'}
                    onLoad={i ? undefined : () => setErstesDa(true)}
                    className={cn(
                      'absolute inset-0 size-full object-contain mix-blend-multiply transition-opacity duration-700 ease-out',
                      i === nr ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                ) : null
              )}
            </div>
            <div className="mt-2 flex items-center justify-between gap-x-6 gap-y-3 max-[560px]:flex-col">
              {/* all captions lie in one cell: the longest one sets the height, so the page below never jumps */}
              <div className="grid min-w-0 max-[560px]:text-center">
                {AUFTAKT.map(({ name, datei }, i) => (
                  <div
                    key={datei}
                    aria-hidden={i !== nr}
                    className={cn(
                      'col-start-1 row-start-1 min-h-12 transition-opacity duration-500',
                      i !== nr && 'invisible opacity-0'
                    )}
                  >
                    <b className="block text-[17px] leading-tight font-semibold">{name}</b>
                    <span className="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1 max-[560px]:justify-center">
                      {design(name)?.leder.map((stueck) => (
                        <span key={lederName(stueck)} className="inline-flex items-center gap-1.5 text-[13px] text-[#4b504c]">
                          <Lederstueck leder={stueck} className="size-4 rounded-full" />
                          {lederName(stueck)}
                        </span>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
              <div role="group" aria-label="Design ansehen" className="flex flex-none gap-1">
                {AUFTAKT.map(({ name, datei, farben }, i) => (
                  <button
                    key={datei}
                    type="button"
                    title={name}
                    aria-label={name}
                    aria-pressed={i === nr}
                    onClick={() => {
                      setSelbst(false);
                      setNr(i);
                    }}
                    className={cn(
                      'grid size-12 cursor-pointer place-items-center rounded-full border-2 transition-colors duration-300',
                      i === nr ? 'border-[#1f2421]' : 'border-transparent hover:border-black/20'
                    )}
                  >
                    <span
                      className="size-9 rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,.14)]"
                      style={{ background: lederkreis(farben) }}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="min-[981px]:row-start-3">
            <p className="mt-5 max-w-[30em] text-[clamp(17px,1.45vw,20px)] leading-normal text-[#3d423f]">
              Leder, Farbe, Sohle. Alles so, wie du ihn haben willst. Und du siehst ihn, bevor er für deinen Fuß
              gefertigt wird.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-2 gap-y-2">
              <a
                href="#kollektion"
                onClick={(event) => {
                  event.preventDefault();
                  zurKollektion();
                }}
                className={cn(KNOPF, 'min-h-14 px-8 text-[17px] max-[560px]:w-full')}
              >
                Zur Kollektion
              </a>
              {schuh ? (
                <Link
                  href={`/${schuh.id}/gestalten${variante ? `?variante=${variante.id}` : ''}`}
                  className={cn(TEXTKNOPF, 'group max-[560px]:w-full max-[560px]:justify-center')}
                >
                  {schuh.name} jetzt live gestalten
                  <ArrowRight aria-hidden className="size-4.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.8} />
                </Link>
              ) : null}
            </div>
          </div>
        </div>
        {/* every leather colour of the card, as the stage's edge */}
        <div className="flex h-2.5" aria-hidden>
          {band.map((hex) => (
            <span key={hex} className="flex-1" style={{ background: hex }} />
          ))}
        </div>
      </div>
    </section>
  );
}

function Kollektion({
  kollektion: { modelle, fertig, fehler, nochmal },
  filter,
  aendern,
}: {
  kollektion: Kollektion;
  filter: Filter;
  aendern: (teil: Partial<Filter>) => void;
}) {
  const { wer, kategorie, nur3d, sortierung } = filter;
  const kategorien = ['Alle', ...new Set([...KATEGORIEN, ...modelle.map((modell) => modell.kategorie)])];

  const liste = useMemo(() => {
    const passend = modelle.filter(
      (modell) =>
        (!wer || modell.geschlecht.includes(wer)) &&
        (kategorie === 'Alle' || modell.kategorie === kategorie) &&
        (!nur3d || modell.drei)
    );
    // („Beliebtheit“: the collection's own order)
    if (sortierung === 'name') passend.sort((a, b) => a.name.localeCompare(b.name, 'de'));
    if (sortierung === 'preis') passend.sort((a, b) => (a.preis ?? Infinity) - (b.preis ?? Infinity) || 0);
    return passend;
  }, [modelle, wer, kategorie, nur3d, sortierung]);

  /** The whole collection stands category by category; a list sorted by name or price stays one list */
  const gruppen = useMemo(() => {
    if (kategorie !== 'Alle' || sortierung !== 'beliebt') return [{ name: '', schuhe: liste }];
    return [...new Set([...KATEGORIEN, ...liste.map((modell) => modell.kategorie)])]
      .map((name) => ({ name, schuhe: liste.filter((modell) => modell.kategorie === name) }))
      .filter(({ schuhe }) => schuhe.length);
  }, [liste, kategorie, sortierung]);

  return (
    <section id="kollektion" className={cn(SPALTE, 'scroll-mt-20 pt-4 pb-5')}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <h2 className="text-[clamp(26px,2.6vw,34px)] font-semibold tracking-[-.01em]">
          {wer ? `Kollektion ${wer}` : 'Unsere Kollektion'}
        </h2>
        <nav className="flex flex-wrap gap-1.5" aria-label="Kategorie">
          {kategorien.map((name) => {
            const on = kategorie === name;
            return (
              <button
                key={name}
                type="button"
                aria-pressed={on}
                onClick={() => aendern({ kategorie: name })}
                className={cn(
                  'relative min-h-10 cursor-pointer rounded-full px-4 text-[15px] transition-colors',
                  on ? 'text-white' : 'text-[#1f2421] hover:bg-black/[.05]'
                )}
              >
                {on ? (
                  <motion.span
                    layoutId="kategorie-marke"
                    className="absolute inset-0 rounded-full bg-[#1f2421]"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  />
                ) : null}
                <span className="relative">{name}</span>
              </button>
            );
          })}
        </nav>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-y border-[#efece6] py-2.5 text-[15px]">
        <span aria-live="polite" className="text-[#5b605c]">
          {modelle.length || fertig ? `${liste.length} ${liste.length === 1 ? 'Modell' : 'Modelle'}` : 'Kollektion wird geladen …'}
        </span>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <Schalter an={nur3d} onWechsel={(an) => aendern({ nur3d: an })} className="text-[15px] text-[#1f2421]">
            Nur Modelle mit 3D-Ansicht
          </Schalter>
          <label className="flex items-center gap-2 text-[#5b605c]">
            Sortieren
            <select
              value={sortierung}
              onChange={(event) => aendern({ sortierung: event.target.value as Sortierung })}
              className="min-h-10 cursor-pointer rounded-full border border-[#e0ddd6] bg-white px-3.5 text-[#1f2421] outline-none focus:border-[#1f2421]"
            >
              <option value="beliebt">Beliebtheit</option>
              <option value="name">Name A–Z</option>
              <option value="preis">Preis</option>
            </select>
          </label>
        </div>
      </div>
      {gruppen.map(({ name, schuhe }) => (
        <div key={name} className="pt-6 pb-4 min-[860px]:pt-8">
          {name ? (
            <h3 className="mb-4 flex items-baseline gap-2.5 text-[20px] font-semibold min-[860px]:mb-5 min-[860px]:text-[24px]">
              {name}
              <span className="text-[15px] font-normal text-[#6b706c]">{schuhe.length}</span>
            </h3>
          ) : null}
          <div className={REIHE}>
            <AnimatePresence initial={false}>
              {schuhe.map((modell, i) => (
                <Karte key={modell.id} modell={modell} nr={i} gemischt={!nur3d} />
              ))}
            </AnimatePresence>
          </div>
        </div>
      ))}
      {/* (first visit: the cards' places until the collection is there) */}
      {modelle.length || fertig ? null : (
        <div className={cn(REIHE, 'pt-6')} aria-hidden>
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className="flex flex-col gap-3">
              <Schimmer className="aspect-square w-full rounded-[18px] min-[560px]:aspect-5/4 min-[560px]:rounded-[22px]" />
              <Schimmer className="h-5 w-24 rounded-full" />
            </span>
          ))}
        </div>
      )}
      {fehler && !modelle.length ? (
        <p className="py-10 text-center">
          Die Kollektion konnte gerade nicht geladen werden.{' '}
          <Textknopf className="underline-offset-4 hover:underline" onClick={nochmal}>
            Erneut versuchen
          </Textknopf>
        </p>
      ) : liste.length || !fertig ? null : (
        <p className="py-10 text-center">
          Für diese Auswahl gibt es gerade kein Modell.{' '}
          <Textknopf onClick={() => aendern({ wer: null, kategorie: 'Alle', nur3d: false })}>Filter zurücksetzen</Textknopf>
        </p>
      )}
    </section>
  );
}

/**
 * A shoe the customer points at is fetched already: the big photo of its page, and its 3D file (then there
 * when the configurator opens).
 */
const vorgeladen = new Set<string>();
function vorladen({ drei, foto }: Modell) {
  seitenfotoVorladen(foto);
  const url = drei?.stage.url;
  if (!url || vorgeladen.has(url)) return;
  vorgeladen.add(url);
  const link = Object.assign(document.createElement('link'), { rel: 'prefetch', as: 'fetch', href: url, crossOrigin: 'anonymous' });
  document.head.append(link);
}

/** A shoe's picture in its box, every shoe equally big (see schuhlage) */
function Schuhbild({ url, klein, sichtbar = true }: { url: string; klein?: boolean; sichtbar?: boolean }) {
  const [da, setDa] = useState(false);
  const lage = useSchuhlage(url, da);
  return (
    <img
      {...(klein ? { src: bildserver(url, 256) } : fotoQuelle(url, FOTO_KARTE))}
      alt=""
      data-gross={!klein && sichtbar ? '' : undefined}
      loading="lazy"
      decoding="async"
      // (a picture from the cache may be loaded before React listens)
      ref={(bild) => void (bild?.complete && bild.naturalWidth && setDa(true))}
      onLoad={() => setDa(true)}
      style={lage ? gleichGross(lage, klein) : undefined}
      className={cn(
        'absolute mix-blend-multiply transition-opacity duration-200',
        lage ? 'h-auto max-w-none' : 'inset-x-[11%] top-[22%] h-[70%] w-[78%] object-contain',
        // (shown once its place is known: it never jumps)
        (!sichtbar || !da || lage === undefined) && 'opacity-0'
      )}
    />
  );
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** How different two looks of a shoe are: the colour of every part compared */
function unterschied(a: Variante, b: Variante) {
  const farbe = ({ leder, teile }: Variante, teil: string) => rgb((leder[teile[teil]] ?? leder[0]).hex);
  const teile = Object.keys(a.teile);
  return teile.reduce((summe, teil) => {
    const [x, y] = [farbe(a, teil), farbe(b, teil)];
    return summe + Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
  }, 0) / (teile.length || 1);
}

/** The shoe as delivered first, then the two looks that differ most (all a phone has room for), then the others */
function ansichtenVon({ drei, varianten }: Modell) {
  const [original, ...weitere] = varianten.filter(({ bild }) => bild);
  if (!drei || !weitere.length) return [];
  let bestes = { paar: weitere.slice(0, 2), wert: -1 };
  weitere.forEach((a, i) =>
    weitere.slice(i + 1).forEach((b) => {
      const wert = Math.min(unterschied(original, a), unterschied(original, b), unterschied(a, b));
      if (wert > bestes.wert) bestes = { paar: [a, b], wert };
    })
  );
  return [original, ...bestes.paar, ...weitere.filter((eine) => !bestes.paar.includes(eine))];
}

/** Looks under a shoe: a phone has room for three, the others for five; how many more there are stands behind them */
const AUF_HANDY = 3;
const HOECHSTENS = 5;

function Karte({ modell, nr, gemischt }: { modell: Modell; nr: number; gemischt: boolean }) {
  // Pointing at a look shows it big, a click keeps it
  const ansichten = useMemo(() => ansichtenVon(modell), [modell]);
  const original = ansichten[0]?.id;
  const [gewaehlt, setGewaehlt] = useState(original);
  const [gezeigt, setGezeigt] = useState<string | null>(null);
  // (fetched when first wanted, then it stays: changing back and forth does not flicker)
  const [geladen, setGeladen] = useState<string[]>([]);
  const gross = gezeigt ?? gewaehlt;
  const lade = (id: string) => setGeladen((bisher) => (bisher.includes(id) ? bisher : [...bisher, id]));
  const name = ansichten.find(({ id }) => id === gross && id !== original)?.name;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      viewport={{ once: true, margin: '-30px' }}
      transition={{ duration: 0.4, delay: (nr % 3) * 0.05, ease: [0.2, 0.8, 0.2, 1] }}
      className="group relative flex min-w-0 flex-col"
    >
      <div className="relative aspect-square w-full overflow-hidden rounded-[18px] bg-[#f3f1ed] min-[560px]:aspect-5/4 min-[560px]:rounded-[22px]">
        {/* (the ground belongs in here: while this grows, the pictures' white only melts into what is inside) */}
        <span className="absolute inset-0 block bg-[#f3f1ed] transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none">
          {modell.foto ? <Schuhbild url={modell.foto} sichtbar={gross === original} /> : null}
          {ansichten.map(({ id, bild }) =>
            bild && id !== original && geladen.includes(id) ? <Schuhbild key={id} url={bild} sichtbar={gross === id} /> : null
          )}
        </span>
        {/* (only where shoes with and without 3D stand together: on every card it says nothing) */}
        {gemischt && modell.drei ? (
          <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-medium min-[560px]:top-3.5 min-[560px]:right-3.5">
            <Rotate3d aria-hidden className="size-3.5" strokeWidth={1.9} />
            3D live
          </span>
        ) : null}
      </div>
      {ansichten.length ? (
        // (the looks lie over the card's link; the number behind them does not, it opens the shoe)
        <div className="mt-2 flex items-center gap-1 min-[560px]:mt-3 min-[560px]:gap-1.5">
          {ansichten.slice(0, HOECHSTENS).map(({ id, name, bild }, i) => (
            <button
              key={id}
              type="button"
              title={name}
              aria-label={`${modell.name}: ${name} zeigen`}
              aria-pressed={gewaehlt === id}
              onPointerEnter={(event) => {
                if (event.pointerType !== 'mouse') return;
                lade(id);
                setGezeigt(id);
              }}
              onPointerLeave={() => setGezeigt(null)}
              onClick={() => {
                lade(id);
                setGewaehlt(id);
              }}
              className={cn(
                'relative z-10 aspect-square w-[26%] max-w-16 cursor-pointer min-[560px]:w-[17%]',
                'after:absolute after:inset-x-[14%] after:bottom-0 after:h-0.5 after:rounded-full after:bg-[#1f2421] after:transition-[opacity,scale] after:duration-200',
                gross === id ? 'after:scale-x-100 after:opacity-100' : 'after:scale-x-50 after:opacity-0',
                i >= AUF_HANDY && 'max-[559px]:hidden'
              )}
            >
              {/* (the page's own ground: the picture's white melts into it) */}
              <span className="absolute inset-0 block overflow-hidden bg-[#fbfaf8]">
                <Schuhbild url={bild!} klein />
              </span>
            </button>
          ))}
          {[
            { mehr: ansichten.length - AUF_HANDY, wo: 'min-[560px]:hidden' },
            { mehr: ansichten.length - HOECHSTENS, wo: 'max-[559px]:hidden' },
          ].map(({ mehr, wo }) =>
            mehr > 0 ? (
              <span key={wo} className={cn('px-1 text-[13px] text-[#6b706c] tabular-nums', wo)}>
                +{mehr}
              </span>
            ) : null
          )}
        </div>
      ) : null}
      <Link
        // (a look kept here goes along to the shoe's page)
        href={`/${modell.id}${gewaehlt && gewaehlt !== original ? `?variante=${gewaehlt}` : ''}`}
        onClick={(event) => {
          zurueckBei = window.scrollY;
          // (the shoe's page starts with this very picture, it is in the browser already)
          merkeKartenbild(modell.id, event.currentTarget.parentElement?.querySelector<HTMLImageElement>('img[data-gross]')?.currentSrc);
        }}
        onPointerEnter={() => vorladen(modell)}
        onFocus={() => vorladen(modell)}
        onTouchStart={() => vorladen(modell)}
        // (the whole card opens the shoe)
        className="mt-2.5 flex cursor-pointer items-end justify-between gap-3 rounded-[22px] after:absolute after:inset-0 after:rounded-[22px] min-[560px]:mt-3.5"
      >
        <span className="min-w-0">
          <span className="block truncate text-[16px] leading-tight font-semibold min-[560px]:text-[19px]">{modell.name}</span>
          <span className="mt-1 block truncate text-[13px] leading-snug text-[#6b706c] min-[560px]:text-[14.5px]">
            {name ?? (ansichten.length ? `${modell.kategorie} · ${ansichten.length} Designs` : `${modell.kategorie} · Farben wählen`)}
          </span>
        </span>
        <span
          aria-hidden
          className="flex flex-none items-center gap-1.5 text-[14.5px] font-medium text-[#1f2421] max-[559px]:hidden"
        >
          {modell.drei ? 'In 3D gestalten' : 'Ansehen'}
          <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" strokeWidth={1.8} />
        </span>
      </Link>
    </motion.div>
  );
}
