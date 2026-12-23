import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link, { gehe } from '@/lib/router';
import { AnimatePresence, motion, useDragControls, type Transition } from 'motion/react';
import { ArrowLeft, ArrowRight, ArrowUp, Check, Loader2, Mic, RotateCcw, Sparkles, Undo2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  SUCH_BEISPIELE,
  ankommen,
  fragen,
  gestaltenUrl,
  neu,
  nochmal,
  oeffnen,
  rueckgaengig,
  schliessen,
  useAssistent,
  verbinden,
  type Art,
  type Nachricht,
  type Treffer,
} from './assistentChat';
import { useSchmal } from './bausteine';
import type { Modell } from './modelle';
import { useKollektion } from './useKollektion';
import { useStimme } from './useStimme';

/**
 * The customer's assistant on every page: in the configurator of a wide page it takes the place of the steps (the
 * shoe stays in full sight beside it), on the other wide pages a panel at the right, on a phone a sheet from below.
 * One chat from the first wish to the finished shoe.
 */
const SCHRITT_NAMEN = ['Leder', 'Details', 'Boden', 'Laufsohle', 'Fertig'];

const FEDER: Transition = { type: 'spring', stiffness: 420, damping: 36, mass: 0.9 };
const SANFT: Transition = { duration: 0.28, ease: [0.2, 0.8, 0.2, 1] };

/** What the assistant says it does while the customer waits: they see it working, step by step */
const DENKEN: Record<Art, string[]> = {
  suchen: [
    'Ich lese deinen Wunsch …',
    'Ich schaue mir die ganze Kollektion an …',
    'Ich vergleiche Formen und Farben …',
    'Gleich habe ich die passenden Schuhe …',
  ],
  gestalten: [
    'Ich verstehe deinen Wunsch …',
    'Ich suche das passende Leder …',
    'Ich färbe deinen Schuh …',
    'Gleich siehst du es am Schuh …',
  ],
  oeffnen: ['Ich öffne deinen Schuh …'],
};

/** The assistant itself; lives in the layout of the customer pages, so it stays while the pages change. */
export default function Assistent() {
  const zustand = useAssistent();
  const { modelle } = useKollektion();
  const schmal = useSchmal();
  const { offen, kontext } = zustand;

  useEffect(() => verbinden(gehe, modelle), [modelle]);
  useEffect(() => {
    if (!offen) return;
    const taste = (event: KeyboardEvent) => event.key === 'Escape' && schliessen();
    window.addEventListener('keydown', taste);
    // (on a phone the sheet covers the lower part: in the configurator the shoe must be in sight above it, and the
    // page behind stays still)
    const html = document.documentElement;
    const vorher = html.style.overflow;
    if (schmal && kontext) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      html.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', taste);
      html.style.overflow = vorher;
    };
  }, [offen, schmal, kontext]);

  return (
    <>
      <AnimatePresence>
        {!offen && !kontext ? <Starter key="starter" weiter={zustand.nachrichten.length > 0} /> : null}
      </AnimatePresence>
      <AnimatePresence>
        {/* (in the configurator of a wide page the configurator shows it in its own column) */}
        {offen && !(kontext && !schmal) ? <Panel key="panel" modelle={modelle} schmal={schmal} /> : null}
      </AnimatePresence>
    </>
  );
}

/** The round sign of the assistant; turning while it works */
export function Orb({ groesse = 36, aktiv = false, className }: { groesse?: number; aktiv?: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn('relative grid flex-none place-items-center', className)} style={{ width: groesse, height: groesse }}>
      <motion.span
        className="absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,#e8d3b0,#a9c6b5,#d8b2a6,#c9c0e0,#e8d3b0)]"
        animate={aktiv ? { rotate: 360, scale: [1, 1.06, 1] } : { rotate: 0, scale: 1 }}
        transition={aktiv ? { rotate: { repeat: Infinity, duration: 2.4, ease: 'linear' }, scale: { repeat: Infinity, duration: 1.6 } } : SANFT}
      />
      <span className="absolute inset-[2.5px] rounded-full bg-[#1f2421]" />
      <Sparkles className="relative text-white" style={{ width: groesse * 0.46, height: groesse * 0.46 }} strokeWidth={1.7} />
    </span>
  );
}

function Starter({ weiter }: { weiter: boolean }) {
  return (
    <motion.button
      type="button"
      onClick={oeffnen}
      initial={{ opacity: 0, y: 16, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 12, scale: 0.94 }}
      transition={FEDER}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.97 }}
      className="fixed right-5 bottom-5 z-40 flex cursor-pointer items-center gap-3 rounded-full bg-white py-2 pr-5 pl-2 text-[15.5px] font-medium text-[#1f2421] shadow-[0_2px_6px_rgba(0,0,0,.06),0_14px_36px_rgba(31,36,33,.16)] max-[560px]:right-3 max-[560px]:bottom-3"
    >
      <Orb groesse={40} />
      {weiter ? 'Weiter mit deinem Assistenten' : 'Frag deinen Schuh-Assistenten'}
    </motion.button>
  );
}

function Panel({ modelle, schmal }: { modelle: Modell[]; schmal: boolean }) {
  const { kontext } = useAssistent();
  const ziehen = useDragControls();
  return (
    <>
      {!kontext ? (
        <motion.div
          aria-hidden
          onClick={schliessen}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className={cn('fixed inset-0 z-40', schmal ? 'bg-[rgba(31,36,33,.28)] backdrop-blur-[2px]' : 'bg-[rgba(31,36,33,.12)]')}
        />
      ) : null}
      <motion.section
        role="dialog"
        aria-modal={!kontext || undefined}
        aria-label="Schuh-Assistent"
        initial={schmal ? { y: '100%' } : { opacity: 0, x: 40, scale: 0.98 }}
        animate={schmal ? { y: 0 } : { opacity: 1, x: 0, scale: 1 }}
        exit={schmal ? { y: '100%' } : { opacity: 0, x: 40, scale: 0.98 }}
        transition={FEDER}
        drag={schmal ? 'y' : false}
        dragControls={ziehen}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.7 }}
        onDragEnd={(_, { offset, velocity }) => (offset.y > 110 || velocity.y > 650) && schliessen()}
        className={cn(
          'fixed z-50 flex flex-col overflow-hidden bg-white text-[#1f2421]',
          schmal
            ? cn(
                'inset-x-0 bottom-0 rounded-t-[28px] shadow-[0_-12px_40px_rgba(31,36,33,.18)]',
                // (in the configurator the sheet begins right under the shoe: the shoe and its ready designs stay in sight)
                kontext ? 'h-[max(52dvh,calc(100dvh-min(112vw,580px)+28px))] max-h-[calc(100dvh-120px)]' : 'h-[86dvh]'
              )
            : 'top-3 right-3 bottom-3 w-[436px] rounded-[28px] border border-[#ebe8e2] shadow-[0_2px_8px_rgba(0,0,0,.04),0_24px_60px_rgba(31,36,33,.16)]'
        )}
      >
        {schmal ? (
          <div
            onPointerDown={(event) => ziehen.start(event)}
            className="flex flex-none cursor-grab touch-none justify-center pt-2.5 pb-1 active:cursor-grabbing"
          >
            <span className="h-1.25 w-11 rounded-full bg-[#dcd8d0]" />
          </div>
        ) : null}
        <ChatInhalt modelle={modelle} />
      </motion.section>
    </>
  );
}

/** The assistant in the configurator's own column (wide page): no window over the page, the shoe stays beside it */
export function AssistentAngedockt({ zurueckText }: { zurueckText: string }) {
  const { modelle } = useKollektion();
  return (
    <aside aria-label="Schuh-Assistent" className="flex min-h-0 flex-1 flex-col text-[#1f2421]">
      <ChatInhalt modelle={modelle} zurueckText={zurueckText} />
    </aside>
  );
}

/** Head, messages and field of the chat – the same in the panel, the sheet and the configurator's column */
function ChatInhalt({ modelle, zurueckText }: { modelle: Modell[]; zurueckText?: string }) {
  const { nachrichten, vorschlaege, laeuft, kontext, tiefe } = useAssistent();
  const liste = useRef<HTMLDivElement>(null);
  // (only what is new since the panel opened appears word by word; the chat of before stands as it was)
  const [schonDa] = useState(() => Math.max(0, ...nachrichten.map(({ id }) => id)));
  const letzteAntwort = [...nachrichten].reverse().find(({ rolle }) => rolle === 'ki')?.id;

  useEffect(() => {
    const element = liste.current;
    element?.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
  }, [nachrichten.length, laeuft]);

  const hallo = kontext
    ? `Hallo! Ich helfe dir, deinen ${kontext.modell.name} zu gestalten. Sag einfach, was dir gefällt – zum Beispiel „vorne schwarz, hinten braun“ oder „weiße Sohle“. Ich stelle es für dich ein.`
    : 'Hallo! Erzähl mir einfach, was für einen Schuh du suchst – für wen, wofür, welche Farbe. Ich suche dir die passenden aus, und danach gestalten wir ihn zusammen.';

  return (
    <>
      <header className={cn('flex flex-none items-center gap-3 px-5 pb-3', zurueckText ? 'pt-4' : 'pt-3 max-[980px]:pt-1')}>
        <Orb groesse={40} aktiv={Boolean(laeuft)} />
        <span className="min-w-0 flex-1 leading-tight">
          <b className="block text-[16.5px] font-semibold">Dein Schuh-Assistent</b>
          <span className="block truncate text-[13.5px] text-[#6b706c]">
            {laeuft ? 'arbeitet für dich …' : kontext ? `Gestaltet mit dir: ${kontext.modell.name}` : 'Findet den passenden Schuh für dich'}
          </span>
        </span>
        {nachrichten.length && !laeuft ? (
          <button
            type="button"
            onClick={neu}
            title="Neues Gespräch"
            aria-label="Neues Gespräch beginnen"
            className="grid size-10 cursor-pointer place-items-center rounded-full text-[#5b605c] transition-colors hover:bg-black/[.05] hover:text-[#1f2421]"
          >
            <RotateCcw className="size-4.5" strokeWidth={1.8} />
          </button>
        ) : null}
        {zurueckText ? (
          <button
            type="button"
            onClick={schliessen}
            aria-label={`Zurück zu „${zurueckText}“`}
            className="inline-flex min-h-10 flex-none cursor-pointer items-center gap-1.5 rounded-full border border-[#dcd8d0] px-3.5 text-[14px] font-medium transition-colors hover:border-[#1f2421]"
          >
            <ArrowLeft aria-hidden className="size-4" strokeWidth={1.8} />
            <span className="max-w-28 truncate">{zurueckText}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={schliessen}
            aria-label="Assistent schließen"
            className="grid size-10 cursor-pointer place-items-center rounded-full text-[#5b605c] transition-colors hover:bg-black/[.05] hover:text-[#1f2421]"
          >
            <X className="size-5" strokeWidth={1.8} />
          </button>
        )}
      </header>

      <div
        ref={liste}
        aria-live="polite"
        className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-5 pt-1 pb-4 [scrollbar-color:#d6d3cc_transparent] [scrollbar-width:thin]"
      >
        {nachrichten.length ? null : <Blase rolle="ki">{hallo}</Blase>}
        {nachrichten.map((nachricht) => (
          <Eintrag
            key={nachricht.id}
            nachricht={nachricht}
            neu={nachricht.id > schonDa}
            modelle={modelle}
            rueckgaengigDa={
              Boolean(nachricht.stufe) &&
              !nachricht.zurueck &&
              nachricht.modell === kontext?.modell.id &&
              nachricht.stufe === tiefe
            }
            schrittDa={Boolean(kontext) && nachricht.id === letzteAntwort}
          />
        ))}
        <AnimatePresence>{laeuft ? <Denken key="denken" art={laeuft.art} /> : null}</AnimatePresence>
      </div>

      <footer className="flex flex-none flex-col gap-2.5 border-t border-[#f0ede7] px-4 pt-3 pb-4 max-[980px]:pb-[max(16px,env(safe-area-inset-bottom))]">
        <Vorschlaege texte={laeuft ? [] : vorschlaege} />
        <Eingabe />
      </footer>
    </>
  );
}

function Blase({ rolle, fehler, children }: { rolle: 'kunde' | 'ki'; fehler?: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        'max-w-[88%] px-4 py-2.75 text-[15.5px] leading-[1.45] whitespace-pre-line',
        rolle === 'kunde'
          ? 'self-end rounded-[22px] rounded-br-[8px] bg-[#1f2421] text-white'
          : 'self-start rounded-[22px] rounded-bl-[8px] bg-[#f4f2ee] text-[#1f2421]',
        fehler && 'border border-[#ecd9cf] bg-[#fdf8f5]'
      )}
    >
      {children}
    </div>
  );
}

function Eintrag({
  nachricht,
  neu: istNeu,
  modelle,
  rueckgaengigDa,
  schrittDa,
}: {
  nachricht: Nachricht;
  neu: boolean;
  modelle: Modell[];
  rueckgaengigDa: boolean;
  /** The configurator of this answer is open: a step the assistant moved to can be shown */
  schrittDa: boolean;
}) {
  const { rolle, text, zeilen, treffer, fehler, zurueck, schritt } = nachricht;
  return (
    <motion.div
      initial={istNeu ? { opacity: 0, y: 10, scale: 0.98 } : false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={FEDER}
      className={cn('flex flex-col gap-2', rolle === 'kunde' ? 'items-end' : 'items-start')}
    >
      <Blase rolle={rolle} fehler={fehler}>
        {rolle === 'ki' && istNeu ? <Tippen text={text} /> : text}
        {zeilen?.length ? (
          <ul className={cn('mt-2.5 flex flex-col gap-1.5 rounded-2xl bg-white px-3 py-2.5 text-[14px]', zurueck && 'line-through opacity-55')}>
            {zeilen.map((zeile, i) => (
              <motion.li
                key={i}
                initial={istNeu ? { opacity: 0, x: -6 } : false}
                animate={{ opacity: 1, x: 0 }}
                transition={{ ...SANFT, delay: istNeu ? 0.25 + i * 0.08 : 0 }}
                className="flex gap-2"
              >
                <Check aria-hidden className="mt-0.5 size-4 flex-none text-[#2f6b4a]" strokeWidth={2.4} />
                {zeile}
              </motion.li>
            ))}
          </ul>
        ) : null}
        {rueckgaengigDa ? (
          <button
            type="button"
            onClick={() => rueckgaengig(nachricht.id)}
            className="mt-2.5 inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[#dcd8d0] bg-white px-3.5 text-[14px] transition-colors hover:border-[#1f2421]"
          >
            <Undo2 aria-hidden className="size-4" strokeWidth={1.8} />
            Rückgängig
          </button>
        ) : null}
        {schritt != null && schrittDa && SCHRITT_NAMEN[schritt] ? (
          <button
            type="button"
            onClick={schliessen}
            className="mt-2.5 ml-1.5 inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#1f2421] px-3.5 text-[14px] text-white transition-colors hover:bg-[#3a403c]"
          >
            Zu „{SCHRITT_NAMEN[schritt]}“
            <ArrowRight aria-hidden className="size-4" strokeWidth={1.9} />
          </button>
        ) : null}
        {fehler && nachricht.nochmal ? (
          <button
            type="button"
            onClick={() => nochmal(nachricht)}
            className="mt-2.5 flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#1f2421] px-4 text-[14px] text-white transition-colors hover:bg-[#3a403c]"
          >
            <RotateCcw aria-hidden className="size-4" strokeWidth={1.8} />
            Nochmal
          </button>
        ) : null}
      </Blase>
      {treffer?.length ? (
        <div className="flex w-full flex-col gap-2.5">
          {treffer.map((eintrag, i) => (
            <TrefferKarte key={eintrag.id} treffer={eintrag} modelle={modelle} verzoegerung={istNeu ? 0.18 + i * 0.09 : null} />
          ))}
        </div>
      ) : null}
    </motion.div>
  );
}

/** The newest answer appears word by word, quickly: it reads like someone writing, never like waiting */
function Tippen({ text }: { text: string }) {
  const woerter = text.split(/(\s+)/);
  const [bis, setBis] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setBis(woerter.length);
    const schritt = Math.max(1, Math.ceil(woerter.length / 36));
    const timer = window.setInterval(() => {
      setBis((stand) => {
        if (stand + schritt >= woerter.length) window.clearInterval(timer);
        return Math.min(woerter.length, stand + schritt);
      });
    }, 18);
    return () => window.clearInterval(timer);
  }, [woerter.length]);
  return (
    <>
      {woerter.slice(0, bis).join('')}
      {/* (the rest keeps its place: the bubble does not grow line by line) */}
      <span aria-hidden className="invisible">
        {woerter.slice(bis).join('')}
      </span>
    </>
  );
}

function TrefferKarte({ treffer, modelle, verzoegerung }: { treffer: Treffer; modelle: Modell[]; verzoegerung: number | null }) {
  const modell = modelle.find(({ id }) => id === treffer.id);
  if (!modell) return null;
  const variante = modell.varianten.find(({ id }) => id === treffer.design) ?? modell.varianten[0];
  return (
    <motion.div
      initial={verzoegerung === null ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...FEDER, delay: verzoegerung ?? 0 }}
    >
      <Link
        href={gestaltenUrl(modell.id, variante?.id ?? null)}
        onClick={() => ankommen(modell.id)}
        className="group flex items-stretch gap-3.5 rounded-[20px] border border-[#ebe8e2] bg-white p-2 pr-3.5 transition-[box-shadow,border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-[#d6d2c9] hover:shadow-[0_10px_28px_rgba(31,36,33,.1)] active:scale-[.99]"
      >
        <span className="relative block w-[112px] flex-none overflow-hidden rounded-[14px] bg-[#f3f1ed]">
          <img
            src={variante?.bild ?? modell.drei?.poster ?? modell.foto}
            alt={`${modell.name}${variante ? ` in ${variante.name}` : ''}`}
            className="absolute inset-1 size-[calc(100%-8px)] object-contain mix-blend-multiply transition-transform duration-300 group-hover:scale-105"
          />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 py-1.5">
          <span className="text-[16.5px] leading-tight font-semibold">{modell.name}</span>
          {variante ? <span className="truncate text-[13px] text-[#6b706c]">{variante.name}</span> : null}
          <span className="mt-1 line-clamp-2 text-[14px] leading-snug text-[#3d423f]">{treffer.grund}</span>
          <span className="mt-auto inline-flex items-center gap-1.5 pt-1.5 text-[14px] font-medium">
            Jetzt gestalten
            <ArrowRight aria-hidden className="size-4 transition-transform duration-200 group-hover:translate-x-1" strokeWidth={1.9} />
          </span>
        </span>
      </Link>
    </motion.div>
  );
}

/** While the assistant works: its sign turns, it says what it does, and the cards it will bring take their places */
function Denken({ art }: { art: Art }) {
  const saetze = DENKEN[art];
  const [nr, setNr] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setNr((stand) => Math.min(stand + 1, saetze.length - 1)), 1300);
    return () => window.clearInterval(timer);
  }, [saetze.length]);
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      transition={FEDER}
      className="flex flex-col gap-2.5"
      role="status"
    >
      <div className="flex items-center gap-3 self-start rounded-[22px] rounded-bl-[8px] bg-[#f4f2ee] py-2.5 pr-4.5 pl-2.5">
        <Orb groesse={30} aktiv />
        <span className="relative h-5.5 min-w-52 overflow-hidden text-[15px] text-[#3d423f]">
          <AnimatePresence initial={false}>
            <motion.span
              key={nr}
              initial={{ y: 18, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -18, opacity: 0 }}
              transition={SANFT}
              className="absolute inset-0 whitespace-nowrap"
            >
              {saetze[nr]}
            </motion.span>
          </AnimatePresence>
        </span>
      </div>
      {art === 'suchen'
        ? [0, 1, 2].map((i) => (
            <motion.span
              key={i}
              aria-hidden
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.15 + i * 0.12 }}
              className="flex gap-3.5 rounded-[20px] border border-[#f0ede7] p-2"
            >
              <Schimmer className="h-[92px] w-[112px] rounded-[14px]" />
              <span className="flex flex-1 flex-col gap-2 py-2">
                <Schimmer className="h-4 w-24 rounded-full" />
                <Schimmer className="h-3 w-40 rounded-full" />
                <Schimmer className="h-3 w-32 rounded-full" />
              </span>
            </motion.span>
          ))
        : null}
    </motion.div>
  );
}

export function Schimmer({ className }: { className?: string }) {
  return (
    <motion.span
      aria-hidden
      className={cn('block bg-[linear-gradient(100deg,#f1eee8_20%,#e6e2da_50%,#f1eee8_80%)] bg-[length:220%_100%]', className)}
      animate={{ backgroundPosition: ['110% 0', '-110% 0'] }}
      transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
    />
  );
}

function Vorschlaege({ texte }: { texte: string[] }) {
  if (!texte.length) return null;
  return (
    <div className="flex flex-wrap gap-2" aria-label="Vorschläge">
      {texte.map((text, i) => (
        <motion.button
          key={text}
          type="button"
          onClick={() => void fragen(text)}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SANFT, delay: 0.05 + i * 0.05 }}
          whileTap={{ scale: 0.96 }}
          className="min-h-9.5 cursor-pointer rounded-full border border-[#e0ddd6] bg-white px-3.5 text-[14.5px] text-[#1f2421] transition-colors hover:border-[#1f2421] hover:bg-[#faf9f7]"
        >
          {text}
        </motion.button>
      ))}
    </div>
  );
}

type StimmGriff = ReturnType<typeof useStimme>;

/** In place of the text while the microphone is on: only what was heard so far */
function Zuhoeren({ stimme }: { stimme: StimmGriff }) {
  const { zustand, zwischen } = stimme;
  return (
    <span role="status" aria-live="polite" className="flex min-h-10.5 min-w-0 flex-1 items-center py-1.5">
      <span className={cn('min-w-0 flex-1 text-[16px] leading-snug', zwischen ? 'text-[#1f2421]' : 'text-[#5b605c]')}>
        {zwischen || (zustand === 'schreibt' ? 'Einen Moment …' : 'Sprich einfach …')}
      </span>
    </span>
  );
}

/** Microphone: a tap starts; while listening one button, „Fertig“, sends what was said */
function MikroKnoepfe({ stimme, groesse }: { stimme: StimmGriff; groesse: string }) {
  const { kann, zustand, start, stop } = stimme;
  if (!kann) return null;
  if (zustand === 'aus') {
    return (
      <button
        type="button"
        onClick={start}
        aria-label="Sprechen statt schreiben"
        title="Sprechen statt schreiben"
        className={cn('grid flex-none cursor-pointer place-items-center rounded-full text-[#3d423f] transition-colors hover:bg-black/[.05]', groesse)}
      >
        <Mic className="size-5" strokeWidth={1.8} />
      </button>
    );
  }
  const schreibt = zustand === 'schreibt';
  return (
    <button
      type="button"
      onClick={stop}
      disabled={schreibt}
      aria-label="Fertig gesprochen"
      className={cn(
        'relative inline-flex flex-none cursor-pointer items-center gap-2 rounded-full bg-[#1f2421] px-4.5 text-[15px] font-medium text-white disabled:cursor-wait',
        groesse === 'size-12' ? 'h-12' : 'h-10.5'
      )}
    >
      {schreibt ? null : (
        <motion.span
          aria-hidden
          className="absolute inset-0 rounded-full border-2 border-[#1f2421]"
          animate={{ scale: [1, 1.18], opacity: [0.5, 0] }}
          transition={{ repeat: Infinity, duration: 1.3 }}
        />
      )}
      {schreibt ? <Loader2 className="size-4.5 animate-spin" strokeWidth={2} /> : <Mic className="size-4.5" strokeWidth={2} />}
      Fertig
    </button>
  );
}

/** A calm line under the field when the microphone could not help */
function StimmHinweis({ text }: { text: string }) {
  return (
    <AnimatePresence>
      {text ? (
        <motion.p
          key={text}
          role="status"
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="px-3 text-[13.5px] leading-snug text-[#5b605c]"
        >
          {text}
        </motion.p>
      ) : null}
    </AnimatePresence>
  );
}

/** The field at the bottom of the panel */
function Eingabe() {
  const { laeuft } = useAssistent();
  const [text, setText] = useState('');
  const feld = useRef<HTMLTextAreaElement>(null);
  const senden = (wunsch: string) => {
    if (!wunsch.trim() || laeuft) return;
    void fragen(wunsch);
    setText('');
  };
  // (what was said goes on at once; while the assistant is still busy it waits in the field)
  const stimme = useStimme((gesagt) => {
    if (laeuft) {
      setText(gesagt);
      feld.current?.focus();
    } else senden(gesagt);
  });
  const mikro = stimme.zustand !== 'aus';

  useEffect(() => {
    // (a wide page: the cursor is in the field at once; a phone keeps its keyboard down until tapped)
    if (window.matchMedia('(min-width: 981px)').matches) feld.current?.focus();
  }, []);
  useEffect(() => {
    const element = feld.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 132)}px`;
  }, [text]);

  return (
    <div className="flex flex-col gap-1.5">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          senden(text);
        }}
        className={cn(
          'flex items-end gap-1.5 rounded-[26px] border bg-white py-1.5 pr-1.5 pl-4.5 transition-[border-color,box-shadow] duration-200 focus-within:border-[#1f2421] focus-within:shadow-[0_0_0_4px_rgba(31,36,33,.06)]',
          mikro ? 'border-[#1f2421] shadow-[0_0_0_4px_rgba(31,36,33,.06)]' : 'border-[#e0ddd6]'
        )}
      >
        {mikro ? (
          <Zuhoeren stimme={stimme} />
        ) : (
          <textarea
            ref={feld}
            value={text}
            rows={1}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                senden(text);
              }
            }}
            placeholder="Schreib mir, was du möchtest …"
            aria-label="Nachricht an deinen Schuh-Assistenten"
            className="min-h-10.5 flex-1 resize-none bg-transparent py-2.5 text-[16px] leading-snug outline-none placeholder:text-[#8a8e8a]"
          />
        )}
        <MikroKnoepfe stimme={stimme} groesse="size-10.5" />
        {mikro ? null : (
          <button
            type="submit"
            disabled={!text.trim() || Boolean(laeuft)}
            aria-label="Senden"
            className="grid size-10.5 flex-none cursor-pointer place-items-center rounded-full bg-[#1f2421] text-white transition-[background-color,transform] duration-200 hover:bg-[#3a403c] active:scale-95 disabled:cursor-not-allowed disabled:bg-[#d4d2cd]"
          >
            <ArrowUp className="size-5" strokeWidth={2} />
          </button>
        )}
      </form>
      <StimmHinweis text={stimme.fehler} />
    </div>
  );
}

/** The big question of the start page: write or speak, or tap an example – the assistant opens with the answer. */
export function AssistentEingabe() {
  const { laeuft } = useAssistent();
  const [text, setText] = useState('');
  const senden = (wunsch: string) => {
    if (!wunsch.trim() || laeuft) return;
    void fragen(wunsch);
    setText('');
  };
  const stimme = useStimme((gesagt) => (laeuft ? setText(gesagt) : senden(gesagt)));
  const mikro = stimme.zustand !== 'aus';

  return (
    <div className="flex flex-col gap-3.5">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          senden(text);
        }}
        className={cn(
          'flex items-center gap-1.5 rounded-full border bg-white p-1.5 pl-2 shadow-[0_2px_6px_rgba(0,0,0,.04),0_16px_40px_rgba(31,36,33,.09)] transition-[border-color,box-shadow] duration-200 focus-within:border-[#1f2421] focus-within:shadow-[0_0_0_5px_rgba(31,36,33,.06),0_16px_40px_rgba(31,36,33,.1)]',
          mikro ? 'border-[#1f2421]' : 'border-[#e3dfd7]'
        )}
      >
        <Orb groesse={44} aktiv={Boolean(laeuft)} />
        <label htmlFor="assistent-wunsch" className="sr-only">
          Welchen Schuh suchst du?
        </label>
        {mikro ? (
          <span className="flex min-w-0 flex-1 px-2">
            <Zuhoeren stimme={stimme} />
          </span>
        ) : (
          <input
            id="assistent-wunsch"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Was für einen Schuh suchst du?"
            autoComplete="off"
            enterKeyHint="send"
            className="min-h-12 min-w-0 flex-1 bg-transparent px-2 text-[17px] outline-none placeholder:text-[#8a8e8a]"
          />
        )}
        <MikroKnoepfe stimme={stimme} groesse="size-12" />
        {mikro ? null : (
          <button
            type="submit"
            disabled={!text.trim() || Boolean(laeuft)}
            className="inline-flex min-h-12 flex-none cursor-pointer items-center gap-2 rounded-full bg-[#1f2421] px-5.5 text-[16px] font-medium text-white transition-[background-color,transform] duration-200 hover:bg-[#3a403c] active:scale-[.97] disabled:cursor-not-allowed disabled:bg-[#cfccc6] max-[420px]:px-4"
          >
            Finden
          </button>
        )}
      </form>
      <StimmHinweis text={stimme.fehler} />
      <div className="flex flex-wrap gap-2" aria-label="Beispiele">
        {SUCH_BEISPIELE.map((beispiel, i) => (
          <motion.button
            key={beispiel}
            type="button"
            disabled={Boolean(laeuft)}
            onClick={() => senden(beispiel)}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...SANFT, delay: 0.2 + i * 0.06 }}
            whileTap={{ scale: 0.96 }}
            className="min-h-10 cursor-pointer rounded-full border border-[#dcd8cf] bg-white/75 px-4 text-[15px] text-[#1f2421] backdrop-blur transition-colors hover:border-[#1f2421] hover:bg-white disabled:cursor-wait disabled:opacity-50"
          >
            {beispiel}
          </motion.button>
        ))}
      </div>
    </div>
  );
}
