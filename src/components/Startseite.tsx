import { useEffect, useMemo, useState } from 'react';
import Link from '@/lib/router';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Footprints, Layers, Palette, Ruler, Rotate3d, SlidersHorizontal, SwatchBook } from 'lucide-react';
import { useColorCard } from '@/lib/farbkarte';
import { cn } from '@/lib/utils';
import { Schimmer } from './Assistent';
import { KNOPF, Schalter, TEXTKNOPF, Textknopf } from './bausteine';
import { merkeKarte } from './farben';
import { BEIDE, FOTO_KARTE, FOTO_SEITE, fotoQuelle, merkeKartenbild, seitenfotoVorladen, type Modell } from './modelle';
import { usePartner } from './partner';
import { useSeitentitel } from './seitentitel';
import MeineEntwuerfe from './MeineEntwuerfe';
import { useKollektion } from './useKollektion';

type Kollektion = ReturnType<typeof useKollektion>;

const SPALTE = 'mx-auto w-full max-w-[1280px] px-[max(4vw,16px)]';
const KATEGORIEN = ['Sneaker', 'Knöchelhoch', 'Halbschuhe', 'Sandalen'];
const WECHSEL_MS = 3200;

const ABLAUF = [
  { Zeichen: Footprints, titel: 'Modell wählen', text: 'Such dir deinen Schuh aus der Kollektion aus.' },
  { Zeichen: Palette, titel: 'Leder und Farben gestalten', text: 'Live am Schuh, jede Änderung sofort sichtbar.' },
  {
    Zeichen: Ruler,
    titel: 'Nach Maß gefertigt',
    text: 'Aus italienischem Leder, direkt aus Italien. Dein Techniker nimmt Maß und plant den Aufbau mit dir.',
  },
];

/** What the customer puts together in the configurator, named in the opening */
const MOEGLICHKEITEN = [
  { Zeichen: SwatchBook, text: 'Leder' },
  { Zeichen: Palette, text: 'Farben' },
  { Zeichen: SlidersHorizontal, text: 'Senkel & Nähte' },
  { Zeichen: Layers, text: 'Boden' },
  { Zeichen: Footprints, text: 'Laufsohle' },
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

      <Auftakt modelle={kollektion.modelle} fertig={kollektion.fertig} />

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

const AUFTAKT_ANZAHL = 5;
/** Not in the opening: its picture stood there (and in the partner's catalogue) for too long, the client wants others */
const NICHT_IM_AUFTAKT = 'asti';

/** The shoes of the opening: 3D shoes with a real catalogue photo, first one of every category, then the next ones */
function auftaktSchuhe(modelle: Modell[]): Modell[] {
  const alle = modelle.filter(
    ({ drei, foto, name }) => drei && foto && foto !== drei.poster && name.trim().toLowerCase() !== NICHT_IM_AUFTAKT
  );
  const erste = alle.filter(({ kategorie }, i) => alle.findIndex((modell) => modell.kategorie === kategorie) === i);
  return [...erste, ...alle.filter((modell) => !erste.includes(modell))].slice(0, AUFTAKT_ANZAHL);
}

/** The opening: design your shoe yourself on the left, different shoes of the collection taking turns on the right. */
function Auftakt({ modelle, fertig }: { modelle: Modell[]; fertig: boolean }) {
  const schuhe = useMemo(() => auftaktSchuhe(modelle), [modelle]);
  const anzahl = schuhe.length;
  const [nr, setNr] = useState(0);
  useEffect(() => {
    if (anzahl < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setNr((n) => (n + 1) % anzahl), WECHSEL_MS);
    return () => window.clearInterval(timer);
  }, [anzahl]);
  const dran = anzahl ? nr % anzahl : 0;
  const schuh = schuhe[dran];

  const { colors } = useColorCard('ledertypen');
  merkeKarte(colors);
  const band = useMemo(() => {
    const farben = colors ?? modelle.flatMap(({ varianten }) => varianten.flatMap(({ leder }) => leder));
    return [...new Set(farben.map(({ hex }) => hex))].slice(0, 48);
  }, [colors, modelle]);

  return (
    <section className={cn(SPALTE, 'pt-[clamp(20px,3vw,40px)]')}>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,440px),1fr))] items-center gap-x-10 gap-y-8 rounded-[36px] bg-[#f3f1ed] px-[clamp(20px,4vw,56px)] py-[clamp(28px,4vw,56px)]">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
          className="flex max-w-[580px] flex-col gap-5"
        >
          <h1 className="text-[clamp(34px,4vw,54px)] leading-[1.06] font-semibold tracking-[-.02em]">
            Konfiguriere deinen Maßschuh.
          </h1>
          <p className="text-[clamp(17px,1.5vw,20px)] leading-normal text-[#4b504c]">
            Leder, Farbe, Sohle. Alles so, wie du ihn haben willst. Und du siehst ihn, bevor er für deinen Fuß gefertigt
            wird.
          </p>
          <ul className="flex flex-wrap gap-x-4 gap-y-2.5" aria-label="Das stellst du selbst zusammen">
            {MOEGLICHKEITEN.map(({ Zeichen, text }) => (
              <li key={text} className="inline-flex items-center gap-1.5 text-[15.5px] text-[#3d423f]">
                <Zeichen aria-hidden className="size-4.5" strokeWidth={1.8} />
                {text}
              </li>
            ))}
          </ul>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
            <a
              href="#kollektion"
              onClick={(event) => {
                event.preventDefault();
                zurKollektion();
              }}
              className={KNOPF}
            >
              Zur Kollektion
            </a>
            {schuh ? (
              <Link href={`/${schuh.id}/gestalten`} className={cn(TEXTKNOPF, 'group')}>
                <Rotate3d aria-hidden className="size-4.5" strokeWidth={1.8} />
                {schuh.name} jetzt live gestalten
                <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" strokeWidth={1.8} />
              </Link>
            ) : null}
          </div>
        </motion.div>
        {anzahl || !fertig ? (
          <div>
            <div className="relative aspect-4/3">
              {anzahl ? (
                schuhe.map(({ id, name, foto }, i) => (
                  <img
                    key={id}
                    {...fotoQuelle(foto, FOTO_SEITE)}
                    alt={i === dran ? name : ''}
                    fetchPriority={i ? 'low' : 'high'}
                    className={cn(
                      'absolute inset-0 size-full object-contain mix-blend-multiply transition-[opacity,transform] duration-900 ease-out',
                      i === dran ? 'scale-100 opacity-100' : 'scale-[.97] opacity-0'
                    )}
                  />
                ))
              ) : (
                <Schimmer className="absolute inset-[12%] rounded-[28px]" />
              )}
            </div>
            <p className="mt-3 min-h-6 text-center text-[15px]">
              {schuh ? (
                <>
                  <b className="font-semibold">{schuh.name}</b> · {schuh.kategorie}
                </>
              ) : null}
            </p>
          </div>
        ) : null}
      </div>
      <div className="mx-auto mt-3 flex h-2 w-[min(100%,560px)] overflow-hidden rounded-full" aria-hidden>
        {band.map((hex) => (
          <span key={hex} className="flex-1" style={{ background: hex }} />
        ))}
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
      {/* phones: two shoes side by side, the list is half as long to scroll */}
      <div className="grid grid-cols-2 gap-x-3 gap-y-7 pt-6 min-[560px]:grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] min-[560px]:gap-x-5 min-[560px]:gap-y-9">
        <AnimatePresence initial={false}>
          {liste.map((modell, i) => (
            <Karte key={modell.id} modell={modell} nr={i} />
          ))}
        </AnimatePresence>
        {/* (first visit: the cards' places until the collection is there) */}
        {modelle.length || fertig
          ? null
          : Array.from({ length: 8 }, (_, i) => (
              <span key={i} aria-hidden className="flex flex-col items-center gap-3">
                <Schimmer className="aspect-4/3 w-full rounded-[24px]" />
                <Schimmer className="h-5 w-24 rounded-full" />
              </span>
            ))}
      </div>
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

function Karte({ modell, nr }: { modell: Modell; nr: number }) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      viewport={{ once: true, margin: '-30px' }}
      transition={{ duration: 0.4, delay: Math.min(nr % 4, 3) * 0.05, ease: [0.2, 0.8, 0.2, 1] }}
    >
      <Link
        href={`/${modell.id}`}
        onClick={(event) => {
          zurueckBei = window.scrollY;
          // (the shoe's page starts with this very picture, it is in the browser already)
          merkeKartenbild(modell.id, event.currentTarget.querySelector('img')?.currentSrc);
        }}
        onPointerEnter={() => vorladen(modell)}
        onFocus={() => vorladen(modell)}
        onTouchStart={() => vorladen(modell)}
        className="group flex cursor-pointer flex-col items-center gap-2 text-center min-[560px]:gap-2.5"
      >
        <span className="relative block aspect-4/3 w-full overflow-hidden rounded-[24px] bg-[#f3f1ed] transition-[transform,box-shadow] duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_16px_36px_rgba(31,36,33,.12)] motion-reduce:transition-none">
          {modell.foto ? (
            <img
              {...fotoQuelle(modell.foto, FOTO_KARTE)}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-[8%] size-[84%] object-contain mix-blend-multiply transition-transform duration-500 group-hover:scale-[1.04]"
            />
          ) : null}
          {modell.drei ? (
            <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-medium backdrop-blur min-[560px]:top-3 min-[560px]:left-3 min-[560px]:text-[12.5px]">
              <Rotate3d aria-hidden className="size-3.5" strokeWidth={1.9} />
              3D live
            </span>
          ) : null}
        </span>
        <span className="mt-1 text-[17px] leading-tight font-semibold min-[560px]:text-[19px]">{modell.name}</span>
        <span className="-mt-1 text-[13px] leading-snug text-[#6b706c] min-[560px]:text-[14.5px]">
          {modell.kategorie} · {modell.drei ? 'in 3D gestalten' : 'Farben wählen'}
        </span>
        <span className="-mt-0.5 flex gap-1" aria-hidden>
          {[...new Set(modell.varianten.map(({ leder }) => leder[0].hex))].slice(0, 5).map((hex) => (
            <span key={hex} className="size-3 rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,.15)]" style={{ background: hex }} />
          ))}
        </span>
      </Link>
    </motion.div>
  );
}
