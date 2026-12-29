import { useState } from 'react';
import Link from '@/lib/router';
import { motion } from 'motion/react';
import { Palette, Rotate3d } from 'lucide-react';
import { cn } from '@/lib/utils';
import { KommtBald, Schimmer } from './Assistent';
import { ASSISTENT_DA } from './assistentChat';
import { KNOPF, PfeilLinks, PfeilRechts } from './bausteine';
import { usePartner } from './partner';
import { gleichGross, HOECHSTER, useSchuhlagen, weicherRand } from './schuhlage';
import { useSeitentitel } from './seitentitel';
import { FOTO_SEITE, fotoQuelle, kartenbild, startbild } from './modelle';
import { useModell } from './useKollektion';

const LEISE = [0.2, 0.8, 0.2, 1] as const;

/** One shoe: its photo, what can be designed, its ready designs, and the way into the configurator. */
export default function Modellseite({ id, variante }: { id: string; variante?: string | null }) {
  const partner = usePartner();
  const modell = useModell(id);
  /** The look the customer kept on the shoe's card; without one the shoe as delivered */
  const gewaehlt = modell?.varianten.find((eine) => eine.id === variante && eine.bild);
  /** A tap on a ready design picks it: the big shoe changes, and „Jetzt gestalten“ starts in it */
  const [getippt, setGetippt] = useState<string | null>(null);
  const design = modell?.varianten.find((eine) => eine.id === getippt) ?? gewaehlt;
  /** The mouse on another one shows that one big, only while it is there */
  const [gezeigt, setGezeigt] = useState<string | null>(null);
  const zuerst = modell && startbild(modell, gewaehlt?.bild);
  const foto = (modell?.varianten.find((eine) => eine.id === gezeigt) ?? design)?.bild ?? zuerst;
  const bilder = modell?.drei ? modell.varianten.flatMap(({ bild }) => bild ?? []) : [];
  /** The pictures that are there: the others are fetched after the first, and the big one changes when the next is ready */
  const [geladen, setGeladen] = useState<string[]>([]);
  const lagen = useSchuhlagen(bilder, geladen.length > 0);
  const [steht, setSteht] = useState<string>();
  if (foto && foto !== steht && geladen.includes(foto)) setSteht(foto);
  useSeitentitel(modell?.name);

  const angaben = modell && [
    {
      Zeichen: Rotate3d,
      text: modell.drei ? 'Live am Schuh gestalten – jede Farbe sofort sichtbar' : 'Farben pro Teil wählen – das Foto zeigt das Original',
    },
    {
      Zeichen: Palette,
      // (counted on this shoe's 3D model; how many parts a shoe without one has is not known, so no number is given)
      text: modell.drei ? `${modell.teile.length} Teile, jedes in deinem Wunschleder` : 'Jedes Teil in deinem Wunschleder',
    },
  ];

  return (
    <>
      <header className="border-b border-[#efece6] px-4 py-3.5 text-center leading-[1.1]">
        <span className="block text-[19px] font-bold tracking-[.1em] uppercase">{partner.name}</span>
        <span className="mt-1 block text-[11px] tracking-[.16em] text-[#7a7e7a] uppercase">Configurator by FeetF1rst</span>
      </header>
      {modell === null ? (
        <NichtGefunden />
      ) : (
        <div className="grid min-h-[calc(100vh-66px)] grid-cols-[repeat(auto-fit,minmax(min(100%,460px),1fr))] gap-3 p-3">
          <div className="relative isolate grid min-h-90 place-items-center overflow-hidden rounded-[32px] bg-[#f3f1ed] px-[6%] py-[9%]">
            <Link
              href="/"
              className="absolute top-4 left-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-white/85 px-4 text-[15px] font-medium shadow-[0_1px_3px_rgba(0,0,0,.06),0_8px_22px_rgba(31,36,33,.08)] backdrop-blur-md transition-colors hover:bg-white"
            >
              <PfeilLinks />
              Alle Modelle
            </Link>
            {modell && foto && zuerst ? (
              <span key={modell.id} style={{ aspectRatio: 1 / HOECHSTER }} className="relative block w-full max-w-215">
                {[...new Set([zuerst, ...(geladen.length ? bilder : [])])].map((bild) => (
                  <Seitenfoto
                    key={bild}
                    foto={bild}
                    name={modell.name}
                    sichtbar={bild === (steht ?? zuerst)}
                    vorschau={bild === zuerst ? kartenbild(modell.id) : undefined}
                    onDa={() => setGeladen((schon) => (schon.includes(bild) ? schon : [...schon, bild]))}
                  />
                ))}
              </span>
            ) : null}
          </div>
          {modell && angaben ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: LEISE }}
              className="flex flex-col justify-center gap-6 px-[clamp(16px,4vw,64px)] py-[clamp(20px,4vw,56px)]"
            >
              <span className="self-start rounded-full bg-[#f1efea] px-3.5 max-[957px]:-order-2 py-1.5 text-[13.5px] font-medium text-[#3d423f]">
                {modell.kategorie}
              </span>
              <h1 className="-mt-2 max-[957px]:-order-2 text-[clamp(36px,4vw,54px)] leading-[1.05] font-semibold tracking-[-.02em]">{modell.name}</h1>
              {modell.text ? <p className="max-w-130 text-[18px] leading-relaxed text-[#3d423f]">{modell.text}</p> : null}
              <ul className="flex max-w-130 flex-col gap-2.5">
                {angaben.map(({ Zeichen, text }) => (
                  <li key={text} className="flex items-center gap-3 text-[15.5px] text-[#3d423f]">
                    <span className="grid size-9 flex-none place-items-center rounded-full bg-[#f3f1ed]">
                      <Zeichen aria-hidden className="size-4.5" strokeWidth={1.8} />
                    </span>
                    {text}
                  </li>
                ))}
              </ul>
              {modell.drei && modell.varianten.length > 1 ? (
                // (the customer looks at the ready designs here first; only „Jetzt gestalten“ opens the configurator. In one
                // column they stand right below the big shoe: a tap has to be seen on it)
                <div className="flex max-w-[640px] flex-col gap-3 max-[957px]:-order-1">
                  <b className="text-[17px] font-semibold">Mit einem fertigen Design starten</b>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2.5">
                    {modell.varianten.map((variante, i) => (
                      <motion.div
                        key={variante.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, delay: 0.15 + i * 0.05, ease: LEISE }}
                        className="h-full"
                      >
                        <button
                          type="button"
                          aria-pressed={variante.id === (design ?? modell.varianten[0]).id}
                          onClick={() => setGetippt(variante.id)}
                          onPointerEnter={(event) => {
                            if (event.pointerType === 'mouse') setGezeigt(variante.id);
                          }}
                          onPointerLeave={() => setGezeigt(null)}
                          className={cn(
                            'flex h-full w-full cursor-pointer flex-col overflow-hidden text-left rounded-xl border bg-white transition-colors duration-200',
                            variante.id === (design ?? modell.varianten[0]).id
                              ? 'border-[#1f2421] shadow-[0_0_0_1px_#1f2421]'
                              : 'border-[#e6e2da] hover:border-[#a9a69f]'
                          )}
                        >
                          <span className="relative isolate grid aspect-4/3 place-items-center overflow-hidden bg-[#f1f0ed]">
                            <span style={{ aspectRatio: 1 / HOECHSTER }} className="relative w-[88%]">
                              <img
                                {...fotoQuelle(variante.bild ?? modell.foto, '112px')}
                                alt=""
                                style={lagen[i] ? gleichGross(lagen[i]) : undefined}
                                className={cn(
                                  'absolute mix-blend-multiply',
                                  lagen[i] ? 'h-auto max-w-none' : 'inset-0 size-full object-contain'
                                )}
                              />
                            </span>
                          </span>
                          <span className="px-2.5 py-2 text-[13px] leading-[1.35] font-medium">{variante.name}</span>
                        </button>
                      </motion.div>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="flex flex-wrap items-center gap-3 max-[957px]:-order-1">
                <Link
                  href={`/${modell.id}/gestalten${design ? `?variante=${design.id}` : ''}`}
                  className={cn(KNOPF, 'min-h-14 px-8 text-[17px]')}
                >
                  Jetzt gestalten
                  <PfeilRechts />
                </Link>
                {ASSISTENT_DA ? (
                  <span className="text-[14.5px] text-[#6b706c]">Du kannst jederzeit deinen Assistenten fragen.</span>
                ) : (
                  // (on a phone the announcement at the bottom would cover the designs)
                  <span className="hidden items-center gap-2.5 text-[14.5px] text-[#6b706c] max-[560px]:flex">
                    Schuh-Assistent
                    <KommtBald />
                  </span>
                )}
              </div>
              {/* the 3D shoe comes with the next click: its file is fetched while this page is read */}
              {modell.drei ? <link rel="prefetch" as="fetch" crossOrigin="anonymous" href={modell.drei.stage.url} /> : null}
            </motion.div>
          ) : (
            <div aria-busy className="flex flex-col justify-center gap-5 px-[clamp(16px,4vw,64px)]">
              {['h-7 w-28', 'h-12 w-64', 'h-20 w-full max-w-130', 'h-14 w-52'].map((size) => (
                <Schimmer key={size} className={cn('rounded-full', size)} />
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}

/**
 * One big picture of the shoe; those of all its designs lie on one another, equally big and on the same ground, so
 * only the colours change. `vorschau`: coming from the start page, the card's picture (in the browser already) shows
 * at once in the same place, until the big one is loaded.
 */
function Seitenfoto({
  foto,
  name,
  sichtbar,
  vorschau,
  onDa,
}: {
  foto: string;
  name: string;
  sichtbar: boolean;
  vorschau?: string;
  onDa: () => void;
}) {
  const [da, setDa] = useState(false);
  const [lage] = useSchuhlagen([foto], true);
  const platz = lage ? { ...gleichGross(lage), ...weicherRand(lage), WebkitMaskImage: undefined } : undefined;
  const klasse = cn('absolute mix-blend-multiply', lage ? 'h-auto max-w-none' : 'inset-0 size-full object-contain');
  const geladen = () => {
    setDa(true);
    onDa();
  };
  return (
    <>
      {vorschau && sichtbar && !da && lage !== undefined ? <img crossOrigin={vorschau.endsWith('?mass') ? 'anonymous' : undefined} src={vorschau} alt="" aria-hidden style={platz} className={klasse} /> : null}
      <img
        {...fotoQuelle(foto, FOTO_SEITE)}
        alt={sichtbar ? name : ''}
        aria-hidden={!sichtbar}
        fetchPriority={sichtbar ? 'high' : 'low'}
        // (a picture from the cache may be loaded before React listens)
        ref={(bild) => void (bild?.complete && bild.naturalWidth && !da && geladen())}
        onLoad={geladen}
        style={platz}
        // (shown once its place is known: it never jumps)
        className={cn(klasse, 'transition-opacity duration-200', (!sichtbar || !da || lage === undefined) && 'opacity-0')}
      />
    </>
  );
}

export function NichtGefunden() {
  return (
    <div className="grid flex-1 place-items-center px-5 py-24 text-center">
      <div className="flex flex-col items-center gap-5">
        <h1 className="text-[28px] font-semibold">Dieses Modell gibt es nicht mehr</h1>
        <p className="text-[#5b605c]">Schau dich in der Kollektion um.</p>
        <Link href="/" className={KNOPF}>
          Zur Kollektion
        </Link>
      </div>
    </div>
  );
}
