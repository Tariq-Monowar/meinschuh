import { useEffect, useMemo, useRef, useState } from 'react';
import Link from '@/lib/router';
import { motion } from 'motion/react';
import { ArrowRight, ChevronDown, Footprints, Palette, Ruler } from 'lucide-react';
import { useColorCard } from '@/lib/farbkarte';
import { cn } from '@/lib/utils';
import { Schimmer } from './Assistent';
import { KNOPF, Lederstueck, Schalter, TEXTKNOPF, Textknopf } from './bausteine';
import { ersteLooks } from './auftaktlooks';
import { lederName, merkeKarte } from './farben';
import { BEIDE, bildserver, FOTO_KARTE, fotoQuelle, merkeKartenbild, seitenfotoVorladen, type Modell } from './modelle';
import { usePartner } from './partner';
import { useSeitentitel } from './seitentitel';
import MeineEntwuerfe from './MeineEntwuerfe';
import { gleichGross, HOECHSTER, useSchuhlagen } from './schuhlage';
import { useKollektion } from './useKollektion';

type Kollektion = ReturnType<typeof useKollektion>;

const SPALTE = 'mx-auto w-full max-w-[1280px] px-[max(4vw,16px)]';
const KATEGORIEN = ['Sneaker', 'Knöchelhoch', 'Halbschuhe', 'Sandalen'];
/** Three big shoes in a row; phones two */
const REIHE = 'grid grid-cols-2 gap-3 min-[560px]:gap-4 min-[860px]:grid-cols-3 min-[860px]:gap-6';
const WECHSEL_MS = 4200;

const ABLAUF = [
  { Zeichen: Footprints, titel: 'Modell wählen', text: 'Such dir deinen Schuh aus der Kollektion aus.' },
  { Zeichen: Palette, titel: 'Leder und Farben gestalten', text: 'Live am Schuh, jede Änderung sofort sichtbar.' },
  { Zeichen: Ruler, titel: 'Nach Maß gefertigt', text: 'Aus italienischem Leder, direkt aus Italien.' },
];

type Sortierung = 'beliebt' | 'name';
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

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#efece6] bg-[#fbfaf8]">
        <div
          className={cn(
            SPALTE,
            'grid min-h-18 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 max-[700px]:min-h-15 max-[700px]:grid-cols-[minmax(0,1fr)_auto] max-[700px]:gap-3'
          )}
        >
          <div className="min-w-0 text-center leading-[1.1] min-[701px]:col-start-2 max-[700px]:text-left">
            <span className="block text-[21px] font-bold tracking-[.1em] uppercase max-[700px]:line-clamp-2 max-[700px]:text-[15px] max-[700px]:tracking-[.06em] max-[700px]:break-words">
              {partner.name}
            </span>
            {partner.ort ? (
              <span className="mt-0.5 block text-[11.5px] tracking-[.16em] text-[#7a7e7a] uppercase">{partner.ort}</span>
            ) : null}
          </div>
          <span className="justify-self-end text-right text-[12px] leading-tight text-[#7a7e7a] max-[700px]:text-[10.5px]">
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

/** The choices of a filter as plain words in a line, the chosen one underlined */
function Reiter({
  name,
  werte,
  wert,
  onWert,
  className,
}: {
  name: string;
  werte: { wert: string | null; text: string; anzahl?: number }[];
  wert: string | null;
  onWert: (wert: string | null) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={name} className={cn('flex gap-6 min-[860px]:gap-8', className)}>
      {werte.map((einer) => {
        const on = einer.wert === wert;
        return (
          <button
            key={einer.text}
            type="button"
            aria-pressed={on}
            onClick={() => onWert(einer.wert)}
            className={cn(
              'relative h-13 flex-none cursor-pointer text-[16px] whitespace-nowrap transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[#1f2421] after:transition-transform after:duration-200',
              on ? 'text-[#1f2421]' : 'text-[#6b706c] after:scale-x-0 hover:text-[#1f2421]'
            )}
          >
            {/* (the bold word's room is kept: nothing moves when it is chosen) */}
            <span className="grid *:col-start-1 *:row-start-1">
              <span aria-hidden className="invisible font-semibold">
                {einer.text}
              </span>
              <span className={cn(on && 'font-semibold')}>{einer.text}</span>
            </span>
            {einer.anzahl ? <span className="sr-only">, {einer.anzahl} Modelle</span> : null}
          </button>
        );
      })}
    </div>
  );
}

const WER = [{ wert: null, text: 'Alle' }, ...BEIDE.map((wer) => ({ wert: wer, text: wer }))];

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
  const leiste = useRef<HTMLDivElement>(null);

  /** What the other filters leave, of every category: the numbers beside the categories say what a click shows */
  const passend = useMemo(
    () => modelle.filter((modell) => (!wer || modell.geschlecht.includes(wer)) && (!nur3d || modell.drei)),
    [modelle, wer, nur3d]
  );
  const kategorien = useMemo(() => {
    const namen = [...new Set([...KATEGORIEN, ...modelle.map((modell) => modell.kategorie)])];
    const alle = namen.map((name) => ({ name, anzahl: passend.filter((modell) => modell.kategorie === name).length }));
    // (only those with shoes: a click never leads to an empty page. The chosen one stays, to be able to leave it)
    return [{ name: 'Alle', anzahl: passend.length }, ...alle.filter(({ name, anzahl }) => anzahl || name === kategorie)];
  }, [modelle, passend, kategorie]);

  /** Category by category; inside in the chosen order („Beliebtheit“: the collection's own) */
  const gruppen = useMemo(
    () =>
      kategorien
        .filter(({ name, anzahl }) => name !== 'Alle' && anzahl && (kategorie === 'Alle' || kategorie === name))
        .map(({ name }) => {
          const schuhe = passend.filter((modell) => modell.kategorie === name);
          if (sortierung === 'name') schuhe.sort((a, b) => a.name.localeCompare(b.name, 'de'));
          return { name, schuhe };
        }),
    [kategorien, passend, kategorie, sortierung]
  );
  const anzahl = gruppen.reduce((summe, { schuhe }) => summe + schuhe.length, 0);
  const looks = useMemo(() => ersteLooks(modelle), [modelle]);

  /** Another category from far down the list: its first shoes, not somewhere in its middle */
  const waehle = (name: string) => {
    aendern({ kategorie: name });
    const steht = leiste.current && leiste.current.getBoundingClientRect().top <= 80;
    if (steht) requestAnimationFrame(() => document.getElementById('modelle')?.scrollIntoView({ behavior: 'instant' }));
  };

  return (
    <section id="kollektion" className="scroll-mt-14 pt-8 pb-16 min-[860px]:pt-10">
      <div className={cn(SPALTE, 'flex flex-wrap items-end justify-between gap-x-10 gap-y-5')}>
        <div>
          <h2 className="text-[clamp(30px,3.1vw,44px)] leading-[1.08] font-bold tracking-[-.025em]">Unsere Kollektion</h2>
          <p className="mt-2 text-[15.5px] text-[#5b605c] min-[860px]:text-[17px]">
            Such dir ein Modell aus und probier die Farben gleich hier.
          </p>
        </div>
        <Werkzeuge filter={filter} aendern={aendern} className="max-[1099px]:hidden" />
      </div>

      <div className="mt-5 border-b border-[#e6e2da] min-[860px]:hidden">
        <Reiter
          name="Für wen"
          werte={WER}
          wert={wer}
          onWert={(neu) => aendern({ wer: neu })}
          className={cn(SPALTE, 'gap-0 *:flex-1')}
        />
      </div>
      {/* stays in view: 30 shoes and more are a long way */}
      <div ref={leiste} className="sticky top-15 z-20 border-b border-[#e6e2da] bg-[#fbfaf8] min-[701px]:top-18 min-[860px]:mt-7">
        <div className={cn(SPALTE, 'flex items-center gap-x-8')}>
          <Reiter
            name="Für wen"
            werte={WER}
            wert={wer}
            onWert={(neu) => aendern({ wer: neu })}
            className="flex-none max-[859px]:hidden"
          />
          <span aria-hidden className="h-5 w-px flex-none bg-[#d5d0c6] max-[859px]:hidden" />
          <Reiter
            name="Kategorie"
            werte={kategorien.map(({ name, anzahl }) => ({ wert: name, text: name === 'Alle' ? 'Alle Modelle' : name, anzahl }))}
            wert={kategorie}
            onWert={(name) => waehle(name ?? 'Alle')}
            className="min-w-0 overflow-x-auto [scrollbar-width:none] max-[859px]:-mx-4 max-[859px]:px-4 [&::-webkit-scrollbar]:hidden"
          />
        </div>
      </div>
      <div className={SPALTE}>
        <Werkzeuge filter={filter} aendern={aendern} className="justify-between pt-3 min-[1100px]:hidden" />
        <span className="sr-only" aria-live="polite">
          {modelle.length || fertig ? `${anzahl} ${anzahl === 1 ? 'Modell' : 'Modelle'}` : 'Kollektion wird geladen …'}
        </span>

        <div id="modelle" className="scroll-mt-30 min-[701px]:scroll-mt-33">
          {gruppen.map(({ name, schuhe }) => (
            <div key={name} className="pt-5 not-first:pt-14 min-[860px]:pt-6 min-[860px]:not-first:pt-22">
              <h3 className="mb-3.5 flex items-baseline gap-2.5 text-[23px] leading-tight font-bold tracking-[-.02em] min-[860px]:mb-5 min-[860px]:text-[30px]">
                {name}
                <span className="text-[15px] font-normal tracking-normal text-[#6b706c]">
                  {schuhe.length} {schuhe.length === 1 ? 'Modell' : 'Modelle'}
                </span>
              </h3>
              <div className={REIHE}>
                {schuhe.map((modell) => (
                  <Karte key={modell.id} modell={modell} erster={looks.get(modell.id)?.id} allein={schuhe.length === 1} />
                ))}
              </div>
            </div>
          ))}
        </div>
        {/* (first visit: the cards' places until the collection is there) */}
        {modelle.length || fertig ? null : (
          <div className={cn(REIHE, 'pt-6')} aria-hidden>
            {Array.from({ length: 6 }, (_, i) => (
              <Schimmer key={i} className="aspect-[2/3] w-full rounded-[20px] min-[560px]:aspect-[6/7] min-[860px]:rounded-[28px]" />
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
        ) : anzahl || !fertig ? null : (
          <p className="py-10 text-center">
            Für diese Auswahl gibt es gerade kein Modell{nur3d ? ' mit 3D-Ansicht' : ''}.{' '}
            {nur3d ? (
              <Textknopf onClick={() => aendern({ nur3d: false })}>Auch Modelle ohne 3D zeigen</Textknopf>
            ) : (
              <Textknopf onClick={() => aendern({ wer: null, kategorie: 'Alle', nur3d: false })}>Filter zurücksetzen</Textknopf>
            )}
          </p>
        )}
      </div>
    </section>
  );
}

function Werkzeuge({ filter, aendern, className }: { filter: Filter; aendern: (teil: Partial<Filter>) => void; className?: string }) {
  return (
    <div className={cn('flex flex-none items-center gap-x-5', className)}>
      <Schalter an={filter.nur3d} onWechsel={(an) => aendern({ nur3d: an })} className="text-[13.5px] whitespace-nowrap text-[#1f2421] min-[560px]:text-[15px]">
        Nur Modelle mit 3D-Ansicht
      </Schalter>
      <label className="relative flex-none">
        <span className="sr-only">Sortieren</span>
        <select
          value={filter.sortierung}
          onChange={(event) => aendern({ sortierung: event.target.value as Sortierung })}
          className="min-h-10 cursor-pointer appearance-none rounded-full border border-[#dcd8d0] bg-transparent pr-9 pl-4 text-[15px] text-[#1f2421] transition-colors hover:border-[#1f2421] max-[559px]:border-transparent max-[559px]:pr-5 max-[559px]:pl-0 max-[559px]:text-[13.5px]"
        >
          <option value="beliebt">Beliebtheit</option>
          <option value="name">Name A–Z</option>
        </select>
        <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 max-[559px]:right-0" strokeWidth={1.8} />
      </label>
    </div>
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

/** A shoe's picture in its place, every shoe equally big (see schuhlage) */
function Schuhbild({ url, sichtbar = true, onDa }: { url: string; sichtbar?: boolean; onDa?: () => void }) {
  const [da, setDa] = useState(false);
  const [lage] = useSchuhlagen([url], da);
  const geladen = () => {
    setDa(true);
    onDa?.();
  };
  return (
    <img
      {...fotoQuelle(url, FOTO_KARTE)}
      alt=""
      data-gross={sichtbar ? '' : undefined}
      loading="lazy"
      decoding="async"
      // (a picture from the cache may be loaded before React listens)
      ref={(bild) => void (bild?.complete && bild.naturalWidth && !da && geladen())}
      onLoad={geladen}
      style={lage ? gleichGross(lage) : undefined}
      className={cn(
        // (a touch lighter: the pictures' own ground is not everywhere quite white)
        'absolute mix-blend-multiply brightness-[1.03] transition-opacity duration-200',
        lage ? 'h-auto max-w-none' : 'inset-x-[8%] inset-y-0 h-full w-[84%] object-contain object-bottom',
        // (shown once its place is known: it never jumps)
        (!sichtbar || !da || lage === undefined) && 'opacity-0'
      )}
    />
  );
}

/** One shoe on one ground: its name, the shoe, its ready looks as small shoes that change the big one. */
function Karte({ modell, erster, allein }: { modell: Modell; erster?: string; allein: boolean }) {
  const alleLooks = useMemo(
    () => (modell.drei ? modell.varianten.flatMap(({ id, name, bild }) => (bild ? [{ id, name, bild }] : [])) : []),
    [modell]
  );
  // The look the card opens with and the next ones; all of them are on the shoe's own page
  const looks = useMemo(
    () => [...alleLooks].sort((a, b) => Number(b.id === erster) - Number(a.id === erster)).slice(0, LOOKS_AUF_KARTE),
    [alleLooks, erster]
  );
  const original = alleLooks[0]?.id;
  // Pointing at a look shows it, a click keeps it
  const [behalten, setBehalten] = useState(erster ?? original);
  const [gezeigt, setGezeigt] = useState<string | null>(null);
  // (the other pictures are fetched when the customer comes near, then they stay: changing does not flicker)
  const [alle, setAlle] = useState(false);
  const [da, setDa] = useState(false);
  const jetzt = gezeigt ?? behalten;
  const look = looks.find(({ id }) => id === jetzt);
  const bilder = looks.length ? looks.filter(({ id }) => alle || id === jetzt) : [{ id: undefined, bild: modell.foto }];
  const lagen = useSchuhlagen(looks.map(({ bild }) => bild), da);
  const behalte = (id: string) => {
    setAlle(true);
    setBehalten(id);
  };

  return (
    <article
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') setAlle(true);
      }}
      onPointerLeave={() => setGezeigt(null)}
      className={cn(
        'group relative isolate flex min-w-0 flex-col overflow-hidden rounded-[20px] bg-[#f1eee9] transition-colors duration-200 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-4 has-[a:focus-visible]:outline-[#1f2421] min-[860px]:rounded-[28px] [@media(hover:hover)]:hover:bg-[#ece8e1]',
        // (a category with one shoe: one wide place instead of a card beside two empty ones)
        allein && 'col-span-full min-[560px]:h-105 min-[560px]:justify-between'
      )}
    >
      <div className="px-3.5 pt-3.5 min-[860px]:pt-6 min-[860px]:pr-20 min-[860px]:pl-6.5">
        <Link
          // (a look kept here goes along to the shoe's page)
          href={`/${modell.id}${behalten && behalten !== original ? `?variante=${behalten}` : ''}`}
          onClick={(event) => {
            zurueckBei = window.scrollY;
            // (the shoe's page starts with this very picture, it is in the browser already)
            merkeKartenbild(modell.id, event.currentTarget.closest('article')?.querySelector<HTMLImageElement>('img[data-gross]')?.currentSrc);
          }}
          onPointerEnter={() => vorladen(modell)}
          onFocus={() => vorladen(modell)}
          onTouchStart={() => vorladen(modell)}
          // (the whole card opens the shoe)
          className="block cursor-pointer outline-none after:absolute after:inset-0 after:z-10"
        >
          <span
            className={cn(
              'block truncate text-[17px] leading-snug font-bold tracking-[-.012em] min-[860px]:text-[22px]',
              allein && 'min-[560px]:text-[28px] min-[860px]:text-[34px]'
            )}
          >
            {modell.name}
          </span>
        </Link>
        {/* (two lines kept free on phones: the shoes of a row stand on one line) */}
        <p className="line-clamp-2 h-9 text-[13px] leading-[18px] text-[#5d635f] min-[860px]:mt-0.5 min-[860px]:line-clamp-1 min-[860px]:h-5.5 min-[860px]:text-[15px] min-[860px]:leading-[22px]">
          {look?.name ?? (modell.drei ? 'In 3D gestalten' : 'Farben wählen')}
        </p>
      </div>

      <div
        style={{ aspectRatio: 1 / HOECHSTER }}
        className={cn(
          'pointer-events-none relative mt-2.5 w-full min-[860px]:mt-3',
          allein && 'max-[559px]:mx-auto max-[559px]:max-w-80 min-[560px]:absolute min-[560px]:right-[7%] min-[560px]:bottom-12 min-[560px]:mt-0 min-[560px]:w-[min(52%,440px)]'
        )}
      >
        {bilder.map(({ id, bild }) =>
          bild ? <Schuhbild key={bild} url={bild} sichtbar={id === jetzt} onDa={id === jetzt ? () => setDa(true) : undefined} /> : null
        )}
      </div>

      {/* (a shoe without looks keeps the room free: the shoes of a row stand on one line) */}
      <div
        className={cn(
          'mt-3 h-13 min-[860px]:mt-5 min-[860px]:h-21',
          allein && 'min-[560px]:max-w-100',
          allein && looks.length < 2 && 'hidden'
        )}
      >
        {looks.length > 1 ? (
          <Lookwahl
            name={modell.name}
            looks={looks}
            weitere={alleLooks.length - looks.length}
            lagen={lagen}
            da={da}
            jetzt={jetzt}
            behalten={behalten}
            onZeigen={setGezeigt}
            onBehalten={behalte}
          />
        ) : null}
      </div>

      <span
        aria-hidden
        className="absolute top-5 right-5 grid size-11 place-items-center rounded-full border border-[#1f2421]/15 transition-colors duration-200 max-[859px]:hidden [@media(hover:hover)]:group-hover:border-[#1f2421] [@media(hover:hover)]:group-hover:bg-[#1f2421] [@media(hover:hover)]:group-hover:text-white"
      >
        <ArrowRight className="size-4.5" strokeWidth={1.7} />
      </span>
    </article>
  );
}

const LOOKS_AUF_KARTE = 3;
/** Height of a small picture, as part of its width */
const KLEIN = 0.78;

/** The ready looks of a shoe as small pictures of the shoe itself, and how many more there are inside */
function Lookwahl({
  name,
  looks,
  weitere,
  lagen,
  da,
  jetzt,
  behalten,
  onZeigen,
  onBehalten,
}: {
  name: string;
  looks: { id: string; name: string; bild: string }[];
  weitere: number;
  lagen: ReturnType<typeof useSchuhlagen>;
  /** The big picture is there: now the small ones may load */
  da: boolean;
  jetzt: string | undefined;
  behalten: string | undefined;
  onZeigen: (id: string | null) => void;
  onBehalten: (id: string) => void;
}) {
  return (
    <div className="pointer-events-none relative z-20 flex items-center gap-1.5 px-2.5 min-[860px]:gap-2.5 min-[860px]:px-6.5">
      <div
        role="radiogroup"
        aria-label={`Designs für ${name}`}
        className="pointer-events-auto flex min-w-0 flex-[3] gap-1.5 min-[860px]:gap-2.5"
      onKeyDown={(event) => {
        const schritt = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (!schritt) return;
        event.preventDefault();
        const nr = (looks.findIndex(({ id }) => id === behalten) + schritt + looks.length) % looks.length;
        onBehalten(looks[nr].id);
        (event.currentTarget.children[nr] as HTMLElement).focus();
      }}
    >
      {looks.map(({ id, name: look, bild }, i) => {
        const lage = lagen[i];
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={id === behalten}
            aria-label={look}
            title={look}
            tabIndex={id === behalten ? 0 : -1}
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse') onZeigen(id);
            }}
            onPointerLeave={() => onZeigen(null)}
            onClick={() => onBehalten(id)}
            style={{ aspectRatio: 1 / KLEIN }}
            className={cn(
              'relative min-w-0 max-w-20 flex-1 cursor-pointer overflow-hidden rounded-lg bg-white outline-none transition-shadow duration-150 focus-visible:shadow-[0_0_0_2px_#1f2421] min-[860px]:rounded-xl',
              id === jetzt
                ? 'shadow-[0_0_0_2px_#1f2421]'
                : id === behalten
                  ? 'shadow-[0_0_0_2px_rgba(31,36,33,.3)]'
                  : 'shadow-[0_0_0_1px_rgba(31,36,33,.06)]'
            )}
          >
            {da && lage !== undefined ? (
              <img
                src={bildserver(bild, 256)}
                alt=""
                draggable={false}
                style={lage ? gleichGross(lage, KLEIN) : undefined}
                className={cn('absolute brightness-[1.03]', lage ? 'h-auto max-w-none' : 'inset-[8%] size-[84%] object-contain')}
              />
            ) : null}
          </button>
        );
      })}
      </div>
      {/* (part of the card: a click goes through to the shoe's page) */}
      {weitere > 0 ? (
        <span
          aria-hidden
          className="grid max-w-20 flex-1 place-items-center self-stretch rounded-lg text-[14px] font-medium text-[#1f2421] transition-colors min-[860px]:rounded-xl min-[860px]:border min-[860px]:border-[#1f2421]/15 min-[860px]:text-[16px] [@media(hover:hover)]:group-hover:border-[#1f2421]"
        >
          +{weitere}
        </span>
      ) : null}
    </div>
  );
}
