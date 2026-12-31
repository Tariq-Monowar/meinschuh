import { useCallback, useEffect, useMemo, useRef, useState, type Ref, type RefObject } from 'react';
import Link from '@/lib/router';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Footprints, FlipVertical2, Layers, Palette, RotateCcw, Send, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { ApiFehler, createDesignAi } from '@/lib/api';
import type { Outsole } from '@/lib/shoe3d/sole/soleData';
import { LACE_COLORS } from '@/lib/leder';
import { useColorCard } from '@/lib/farbkarte';
import { useLaufsohlen } from '@/lib/sohlen';
import { cn } from '@/lib/utils';
import { blickAuf, stelleVon, type Blick, type Stelle } from './ansichten';
import { AssistentAngedockt, KommtBald, Orb } from './Assistent';
import { anmelden, ASSISTENT_DA, neu as neuerChat, oeffnen, schliessen, setzeTiefe, useAssistent, type Kontext } from './assistentChat';
import { aussehen, sohleIn3d } from './aussehen';
import { KNOPF, KNOPF_HELL, Lederstueck, PfeilLinks, PfeilRechts, Vor, Zurueck, useSchmal } from './bausteine';
import Buehne3d, { type Buehne3dGriff } from './Buehne3d';
import Danke from './Danke';
import { gruppenVon, useEntwurf, verwerfen, type EntwurfSteuerung, type Ledergruppe, type Modus, type Stand, type Vorlage } from './entwurf';
import { lederName, merkeKarte } from './farben';
import { ehrlicherText, kiAnfrage, kiAnwenden, senkelWunsch, type KiAntwort, type KiLage } from './ki';
import { gewaehlteSohle, trittIn3d } from './laufsohlen';
import { absenden, geteilterEntwurf, neueId } from './gesendet';
import { fotoQuelle, SOHLENTEILE, type Modell, type Variante } from './modelle';
import { NichtGefunden } from './Modellseite';
import SchrittBoden from './SchrittBoden';
import SchrittDetails from './SchrittDetails';
import SchrittFertig from './SchrittFertig';
import SchrittLaufsohle from './SchrittLaufsohle';
import SchrittLeder from './SchrittLeder';
import { useSeitentitel } from './seitentitel';
import { useModell } from './useKollektion';

const LEDER = 0;
const DETAILS = 1;
const BODEN = 2;
const LAUFSOHLE = 3;
const FERTIG = 4;

/** The steps, in the customer's words: a name in the bar, a heading and one plain sentence over the choices */
const SCHRITTE: { titel: string; kopf: string; text: string; weiter: string; Zeichen: LucideIcon }[] = [
  {
    titel: 'Leder',
    kopf: 'Wähle dein Leder',
    text: 'Tippe einen Bereich an und such dir eine Farbe aus. Du siehst es sofort am Schuh.',
    weiter: 'Weiter zu den Details',
    Zeichen: Palette,
  },
  {
    titel: 'Details',
    kopf: 'Die kleinen Dinge',
    text: 'Senkel, Nähte und Innenfutter. Unsicher? Dann wählt dein Techniker für dich.',
    weiter: 'Weiter zum Boden',
    Zeichen: SlidersHorizontal,
  },
  {
    titel: 'Boden',
    kopf: 'Farbe des Bodens',
    text: 'Rahmen, Zwischensohle und Absatzkeil – alle zusammen oder jede Schicht einzeln.',
    weiter: 'Weiter zur Laufsohle',
    Zeichen: Layers,
  },
  {
    titel: 'Laufsohle',
    kopf: 'Deine Laufsohle',
    text: 'Die Sohle, mit der du auftrittst. Tippe eine an, um mehr zu sehen.',
    weiter: 'Weiter zum Abschluss',
    Zeichen: Footprints,
  },
  {
    titel: 'Fertig',
    kopf: 'Fast geschafft',
    text: 'Schau dir alles noch einmal an. Dann geht dein Entwurf an deinen Techniker.',
    weiter: 'An meinen Techniker senden',
    Zeichen: Send,
  },
];

/** Where the shoe stands as a step opens: at the step's first section */
function anfangVon(schritt: number, modell: Modell): Stelle {
  if (schritt === DETAILS) return modell.varianten[0].senkel ? 'senkel' : modell.klett ? 'klett' : 'naht';
  return schritt === BODEN ? 'boden' : schritt === LAUFSOHLE ? 'laufsohle' : 'ganz';
}

const MODI: { id: Modus; text: string; hinweis: string }[] = [
  { id: 'kombi', text: 'Farbbereiche', hinweis: 'Tippe auf Leder oder Sohle, um die Farbe zu ändern.' },
  { id: 'einzeln', text: 'Einzelne Teile', hinweis: 'Tippe ein Teil an. Nur dieses Teil ändert sich.' },
  { id: 'ganz', text: 'Ganzer Schuh', hinweis: 'Eine Farbe für den ganzen Schuh.' },
];

/** Room for the controls over the stage: wide page, narrow page */
const RAENDER = {
  breit: { top: 132, right: 40, bottom: 176, left: 40 },
  schmal: { top: 112, right: 8, bottom: 186, left: 8 },
};

/**
 * A phone held upright: the shoe stays in sight at the top while the customer goes through the leathers below it, so
 * every change is seen at once. Only the shoe stays, the controls over it and the ready designs under it scroll away
 * (`oben` and `unten`: what is cut off of the stage).
 */
const HAFTEN = '(max-width: 980px) and (orientation: portrait) and (min-height: 560px)';
const SCHNITT = { oben: RAENDER.schmal.top - 7, unten: RAENDER.schmal.bottom - 38 };

/** The stage and the steps under it; true once the steps have reached the shoe */
function useHaften(an: boolean) {
  const flaeche = useRef<HTMLDivElement>(null);
  const [haftet, setHaftet] = useState(false);
  useEffect(() => {
    if (!an) return;
    const passt = window.matchMedia(HAFTEN);
    const pruefe = () => {
      const buehne = flaeche.current;
      const schritte = buehne?.nextElementSibling;
      if (!buehne || !schritte) return;
      const kante = buehne.offsetHeight - SCHNITT.oben - SCHNITT.unten;
      buehne.parentElement?.style.setProperty('--schuh', passt.matches ? `${kante}px` : '0px');
      setHaftet(passt.matches && schritte.getBoundingClientRect().top <= kante);
    };
    pruefe();
    window.addEventListener('scroll', pruefe, { passive: true });
    window.addEventListener('resize', pruefe);
    return () => {
      window.removeEventListener('scroll', pruefe);
      window.removeEventListener('resize', pruefe);
    };
  }, [an]);
  return { flaeche, haftet };
}

/** Undo and redo show only their arrows where the stage is too narrow for the words */
const NUR_BREIT = 'max-[700px]:hidden min-[981px]:max-[1240px]:hidden';

const KI_BEISPIELE = ['Ganz in Schwarz', 'Sohle in Weiß', 'Etwas Eleganteres', 'Überrasch mich'];

const warten = (ms: number) => new Promise((weiter) => window.setTimeout(weiter, ms));

/** The configurator: the shoe on the left, five steps on the right, the assistant beside them. */
export default function Konfigurator({ id, variante, entwurf }: { id: string; variante: string | null; entwurf: string | null }) {
  const gefunden = useModell(id);
  // (the collection of the last visit is there at once, the server's answer later: the page must not start again
  // then, unless the shoe got another 3D file meanwhile – the old one is gone from storage)
  const [modell, setModell] = useState<Modell | null>(gefunden ?? null);
  if (gefunden && (!modell || (gefunden !== modell && gefunden.drei?.stage.url !== modell.drei?.stage.url))) setModell(gefunden);

  if (modell && entwurf) return <Geteilt modell={modell} entwurf={entwurf} />;
  if (modell) return <Gestalten modell={modell} variante={variante} vorlage={null} />;
  return gefunden === null ? <NichtGefunden /> : <div aria-busy className="h-screen bg-[#f3f1ed]" />;
}

/** The partner's link to a sent design: the customer goes on with it */
function Geteilt({ modell, entwurf }: { modell: Modell; entwurf: string }) {
  /** undefined: on its way, null: deleted or ordered */
  const [vorlage, setVorlage] = useState<Vorlage | null | undefined>();
  const [fehler, setFehler] = useState(false);
  const [versuch, setVersuch] = useState(0);
  const [start] = useState(modell);
  useEffect(() => {
    let weg = false;
    geteilterEntwurf(start, entwurf).then(
      (da) => !weg && setVorlage(da),
      () => !weg && setFehler(true)
    );
    return () => {
      weg = true;
    };
  }, [start, entwurf, versuch]);

  if (vorlage) return <Gestalten modell={modell} variante={null} vorlage={vorlage} />;
  if (vorlage === undefined && !fehler) return <div aria-busy className="h-screen bg-[#f3f1ed]" />;
  return (
    <main className="grid min-h-dvh place-items-center bg-[#f3f1ed] p-5">
      <div role="alert" className="flex max-w-115 flex-col items-center gap-4 text-center">
        <h1 className="text-[clamp(26px,3vw,34px)] leading-tight font-semibold tracking-[-.02em]">
          {fehler ? 'Der Entwurf lädt gerade nicht' : 'Diesen Entwurf gibt es nicht mehr'}
        </h1>
        <p className="text-[17px] leading-relaxed text-[#3d423f]">
          {fehler
            ? 'Bitte prüfe dein Internet und versuch es noch einmal.'
            : `Dein Fachgeschäft hat ihn gelöscht oder schon bestellt. Du kannst den ${modell.name} jederzeit neu gestalten.`}
        </p>
        {fehler ? (
          <button
            type="button"
            className={KNOPF}
            onClick={() => {
              setFehler(false);
              setVersuch((n) => n + 1);
            }}
          >
            Nochmal versuchen
          </button>
        ) : (
          <Link href={`/${modell.id}/gestalten`} className={KNOPF}>
            Neu gestalten
          </Link>
        )}
      </div>
    </main>
  );
}

/**
 * The configurator hands every wish of the chat to the design AI and sets the answer on the shoe: one change, one
 * „Rückgängig“. The newest page state is read when the answer comes, not the one of the moment the wish was sent.
 */
function useKiKontext({
  modell,
  variante,
  steuerung,
  lage,
  gehe,
  zeigen,
}: {
  modell: Modell;
  variante: string | null;
  steuerung: EntwurfSteuerung;
  lage: KiLage;
  gehe: (schritt: number) => void;
  zeigen: (stelle: Stelle) => void;
}) {
  const aktuell = useRef({ steuerung, lage, gehe, zeigen });
  aktuell.current = { steuerung, lage, gehe, zeigen };
  const [start] = useState(variante);

  const kontext = useMemo<Kontext>(() => {
    const design = modell.varianten.find(({ id }) => id === start)?.name;
    return {
      modell: { id: modell.id, name: modell.name },
      hallo: `Hier ist dein ${modell.name}${design ? ` in „${design}“` : ''}. Sag mir einfach, was du ändern möchtest – ich stelle es für dich ein. Oder geh die Schritte in Ruhe selbst durch.`,
      beispiele: KI_BEISPIELE,
      rueckgaengig: () => aktuell.current.steuerung.zurueck(),
      // („weiter“, „zurück“, „Original“, „fertig“ in the chat: the page does it itself, as its buttons do – no AI)
      befehl: (art) => {
        const { steuerung: s, lage: l, gehe: geheZu, zeigen: zeige } = aktuell.current;
        if (art === 'original') {
          const tiefe = s.stand.zurueck.length;
          s.original();
          zeige('ganz');
          return { text: 'Zurück auf das Original-Design.', zeilen: [`Design „${modell.varianten[0].name}“`], stufe: tiefe + 1 };
        }
        const ziel = art === 'fertig' ? FERTIG : Math.min(FERTIG, Math.max(LEDER, l.schritt + (art === 'weiter' ? 1 : -1)));
        if (ziel === l.schritt) {
          return { text: art === 'zurueck' ? 'Du bist schon beim ersten Schritt.' : 'Du bist schon beim letzten Schritt.' };
        }
        geheZu(ziel);
        return { text: `Hier ist „${SCHRITTE[ziel].titel}“.`, schritt: ziel };
      },
      senden: async (wunsch, verlauf) => {
        // (a wish only about the laces: the page sets it itself – no AI, no cost, and never a colour there is not)
        const senkel = senkelWunsch(wunsch, aktuell.current.lage, verlauf);
        if (senkel) {
          const { steuerung: s, zeigen: zeige } = aktuell.current;
          const tiefe = s.stand.zurueck.length;
          if (senkel.senkel) {
            s.aendern({ senkel: senkel.senkel });
            zeige('senkel');
          }
          const label = LACE_COLORS.find(({ id }) => id === senkel.senkel)?.label;
          return {
            text: senkel.text,
            zeilen: label ? [`Schnürsenkel → ${label}`] : [],
            stufe: senkel.senkel ? tiefe + 1 : undefined,
            vorschlaege: senkel.vorschlaege,
          };
        }
        // (on a slow line the colour card may still be on its way: the wish waits for it a moment)
        for (let i = 0; i < 30 && !aktuell.current.lage.leder?.length; i++) await warten(200);
        const { lage: jetzt } = aktuell.current;
        if (!jetzt.leder?.length) throw new Error('Die Farbkarte ist nicht da');
        const anfrage = kiAnfrage(wunsch, verlauf, jetzt);
        // (once more only when no answer came at all: a server that answers with an error has tried its fallbacks
        // already, again would cost twice for the same failure)
        const { data } = await createDesignAi(anfrage).catch(async (fehler: unknown) => {
          const antwortDa = typeof fehler === 'object' && fehler !== null && Boolean((fehler as { response?: unknown }).response);
          if (antwortDa || (fehler as { code?: string } | null)?.code === 'ERR_CANCELED') throw fehler;
          await warten(1000);
          return createDesignAi(anfrage);
        });
        const antwort = data as KiAntwort;
        const { steuerung: s, gehe: geheZu, zeigen: zeige } = aktuell.current;
        const tiefe = s.stand.zurueck.length;
        const gemacht = antwort.suche ? null : kiAnwenden(antwort, aktuell.current.lage);
        // (the step the AI moved to, when it is one of the five and not the one open)
        const neu = antwort.schritt;
        const schritt =
          typeof neu === 'number' && Number.isInteger(neu) && neu >= LEDER && neu <= FERTIG && neu !== aktuell.current.lage.schritt
            ? neu
            : undefined;
        if (schritt !== undefined) geheZu(schritt);
        if (gemacht) {
          s.aendern(gemacht.aenderung);
          zeige(gemacht.stelle);
        }
        const seite: Partial<Stand> = {};
        if (antwort.name) seite.name = antwort.name;
        if (antwort.notiz) seite.wunsch = [s.stand.wunsch.trim(), antwort.notiz].filter(Boolean).join('\n');
        if (seite.name || seite.wunsch) s.setzen(seite);
        // (the words are checked against what was really set: the AI must never say it made a change it did not)
        const anderes = schritt !== undefined || Boolean(antwort.name || antwort.notiz || antwort.suche);
        const text = ehrlicherText(antwort, wunsch, gemacht?.zeilen ?? [], anderes);
        return {
          text: text || (gemacht ? 'Erledigt – schau dir den Schuh an.' : 'Sag mir gern noch etwas genauer, was du möchtest.'),
          zeilen: [
            ...(gemacht?.zeilen ?? []),
            ...(antwort.name ? [`Name: ${antwort.name}`] : []),
            ...(antwort.notiz ? [`Für deinen Techniker: ${antwort.notiz}`] : []),
          ],
          stufe: gemacht ? tiefe + 1 : undefined,
          schritt,
          vorschlaege: antwort.vorschlaege,
          suche: antwort.suche,
        };
      },
    };
  }, [modell, start]);

  useEffect(() => anmelden(kontext), [kontext]);
  const tiefe = steuerung.stand.zurueck.length;
  useEffect(() => void setzeTiefe(tiefe), [tiefe]);
}

function Gestalten({ modell, variante, vorlage }: { modell: Modell; variante: string | null; vorlage: Vorlage | null }) {
  useSeitentitel(`${modell.name} gestalten`);
  const steuerung = useEntwurf(modell, variante, vorlage);
  const { stand, setzen, schritt } = steuerung;
  const { jetzt } = stand;
  const gruppen = useMemo(() => gruppenVon(modell, jetzt), [modell, jetzt]);
  const schmal = useSchmal();
  const { laeuft, offen } = useAssistent();
  const kiArbeitet = laeuft?.art === 'gestalten';
  /** A wide page: the open assistant takes the place of the steps, the shoe stays in full sight beside it */
  const angedockt = offen && !schmal;

  const karte = useColorCard('ledertypen');
  merkeKarte(karte.colors);
  const futterkarte = useColorCard('innenfutter');
  const sohlen = useLaufsohlen();
  const [danke, setDanke] = useState<{ code: string; vorname: string; bild: string; geaendert: boolean } | null>(null);
  const [sendet, setSendet] = useState(false);
  const [neu] = useState(neueId);
  const buehne = useRef<Buehne3dGriff>(null);

  const [anfang] = useState(() => anfangVon(stand.schritt, modell));
  const [blick, setBlick] = useState<Blick>(() => ({ ...blickAuf(anfang, modell, gruppen), teile: [] }));
  /** The place shown last. A tap on the shoe changes only this: there the part is in sight already */
  const stelle = useRef<Stelle>(anfang);
  const angetippt = useRef(false);
  /** A layer of the sole tapped on the shoe: its colours come into sight among the steps */
  const [gesucht, setGesucht] = useState<{ stelle: Stelle } | null>(null);
  const merken = useCallback((neu: Stelle) => {
    stelle.current = neu;
    angetippt.current = true;
    setGesucht({ stelle: neu });
  }, []);
  /** `immer`: asked for by a button, so the shoe turns in any case */
  const zeigen = (neu: Stelle, immer = false) => {
    const noch = stelle.current === neu;
    stelle.current = neu;
    const { ansicht, teile } = blickAuf(neu, modell, gruppen);
    // (a new leather shows from every side, and what was tapped is in sight: a shoe turned by hand stays as it is)
    if (noch && !immer && (ansicht === 'ganz' || angetippt.current)) return;
    angetippt.current = false;
    setBlick({ ansicht, teile: noch ? [] : teile });
  };
  const gehe = (nr: number) => {
    schritt(nr);
    zeigen(anfangVon(nr, modell));
  };

  useKiKontext({
    modell,
    variante,
    steuerung,
    lage: {
      modell,
      entwurf: jetzt,
      schritt: stand.schritt,
      leder: karte.colors,
      futter: futterkarte.colors,
      sohlen: sohlen.list,
      name: stand.name,
    },
    gehe,
    zeigen,
  });

  const { flaeche, haftet } = useHaften(Boolean(modell.drei) && !danke);
  const rollen = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = rollen.current;
    if (!element) return;
    element.scrollTop = 0;
    // (on a narrow page the whole page scrolls: back up to the steps)
    const schritte = element.parentElement;
    // (they stop under the shoe, which stays at the top of a phone)
    if (schritte && schritte.getBoundingClientRect().top < parseFloat(getComputedStyle(schritte).scrollMarginTop))
      schritte.scrollIntoView({ behavior: 'smooth' });
  }, [stand.schritt]);
  useEffect(() => {
    if (!gesucht || !Object.keys(SOHLENTEILE).includes(gesucht.stelle)) return;
    // (the step before still fades out: its place is taken a moment later)
    let nochmal = 40;
    const suche = () => {
      const ziel = rollen.current?.querySelector<HTMLElement>(`[data-stelle="${gesucht.stelle}"]`);
      if (ziel) {
        window.clearInterval(uhr);
        ziel.style.scrollMarginTop = 'calc(var(--schuh, 0px) + 16px)';
        ziel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        const ring = { boxShadow: '0 0 0 10px #f1ede4', backgroundColor: '#f1ede4', borderRadius: '6px' };
        ziel.animate([ring, { ...ring, offset: 0.6 }, { ...ring, boxShadow: '0 0 0 10px transparent', backgroundColor: 'transparent' }], 1600);
      } else if (!--nochmal) window.clearInterval(uhr);
    };
    const uhr = window.setInterval(suche, 50);
    return () => window.clearInterval(uhr);
  }, [gesucht]);

  const weiter = async () => {
    if (sendet) return;
    if (stand.schritt === LAUFSOHLE && !jetzt.sohle) {
      setzen({ fehlt: 'Wähle eine Laufsohle oder überlass sie deinem Techniker.' });
    } else if (stand.schritt < FERTIG) {
      gehe(stand.schritt + 1);
    } else if (!stand.name.trim()) {
      setzen({ fehlt: 'Bitte trag noch den Namen ein.' });
      document.getElementById('kunde-name')?.focus();
    } else {
      setSendet(true);
      setzen({ fehlt: '' });
      try {
        const bild = (await buehne.current?.bild().catch(() => null)) ?? null;
        const antwort = await absenden({ modell, stand, bild, futterfarben: futterkarte.colors, sohlen: sohlen.list, neu });
        setDanke({ ...antwort, vorname: stand.name.trim().split(/\s+/)[0], bild: bild ?? modell.foto });
        // (nothing of it stays here: the next customer at the shop's tablet sees neither design, name nor chat)
        verwerfen(modell.id);
        neuerChat();
        window.scrollTo({ top: 0 });
      } catch (fehler) {
        const zuViele = fehler instanceof ApiFehler && fehler.response.status === 429;
        setzen({
          fehlt: zuViele
            ? 'Von hier wurden gerade sehr viele Entwürfe gesendet. Bitte versuch es in einer Stunde noch einmal.'
            : 'Das Senden hat nicht geklappt. Dein Entwurf ist noch da, bitte versuch es gleich noch einmal.',
        });
      } finally {
        setSendet(false);
      }
    }
  };

  const sohle = gewaehlteSohle(jetzt, sohlen.list);
  const tritt = useMemo<Outsole | null>(
    () => sohle && trittIn3d(sohle, jetzt.sohlenfarbe),
    [sohle, jetzt.sohlenfarbe]
  );

  if (danke) return <Danke {...danke} modell={modell.name} />;
  const aktuell = SCHRITTE[stand.schritt];

  return (
    // (the steps are wide enough for three choices side by side, also with the longest one chosen)
    <div className="grid h-dvh flex-none grid-cols-[minmax(0,1fr)_clamp(480px,41vw,600px)] grid-rows-[minmax(0,1fr)] bg-[#f3f1ed] max-[980px]:block max-[980px]:h-auto">
      <Buehne
        modell={modell}
        gruppen={gruppen}
        steuerung={steuerung}
        laufsohle={tritt}
        blick={blick}
        zeigen={zeigen}
        merken={merken}
        griff={buehne}
        schmal={schmal}
        kiArbeitet={kiArbeitet}
        angedockt={angedockt}
        chatOffen={offen}
        flaeche={flaeche}
        haftet={haftet}
      />
      <div className="flex min-h-0 flex-col p-3 pl-0 max-[980px]:relative max-[980px]:z-3 max-[980px]:-mt-7 max-[980px]:p-0">
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[28px] bg-white shadow-[0_2px_8px_rgba(0,0,0,.04),0_18px_48px_rgba(31,36,33,.08)] max-[980px]:overflow-visible max-[980px]:rounded-b-none max-[980px]:shadow-[0_-10px_30px_rgba(31,36,33,.08)]">
          {/* (the steps stay where they are while the assistant is open – scroll place and typed name are kept – but nobody can reach them) */}
          <motion.div
            inert={offen}
            aria-hidden={offen || undefined}
            initial={false}
            animate={angedockt ? { opacity: 0, scale: 0.985 } : { opacity: 1, scale: 1 }}
            transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
            className="flex min-h-0 flex-1 origin-top scroll-mt-(--schuh,0px) flex-col"
          >
          <Fortschritt schritt={stand.schritt} besucht={stand.besucht} onSchritt={gehe} />
          <div className="px-5 pt-1 pb-3">
            {ASSISTENT_DA ? (
              <KiLeiste laeuft={kiArbeitet} />
            ) : (
              <div className="flex items-center gap-3 rounded-full border border-[#efece6] bg-[#faf9f7] py-1.5 pr-2.5 pl-1.5 text-[15px] text-[#5b605c]">
                <Orb groesse={34} className="opacity-60" />
                <span className="min-w-0 flex-1 truncate">Schuh-Assistent</span>
                <KommtBald />
              </div>
            )}
          </div>
          <div
            ref={rollen}
            onClick={({ target }) => {
              const neu = stelleVon(target);
              if (neu) zeigen(neu);
            }}
            className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-6 pt-3 pb-6 [scrollbar-color:#d6d3cc_transparent] [scrollbar-width:thin] max-[980px]:overflow-visible max-[980px]:px-5"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={stand.schritt}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
                className="flex flex-col gap-6"
              >
                <header>
                  <h1 className="text-[24px] leading-tight font-semibold tracking-[-.01em]">{aktuell.kopf}</h1>
                  <p className="mt-1.5 text-[15.5px] leading-snug text-[#5b605c]">{aktuell.text}</p>
                </header>
                {stand.schritt === LEDER ? (
                  <SchrittLeder modell={modell} gruppen={gruppen} steuerung={steuerung} karte={karte} />
                ) : null}
                {stand.schritt === DETAILS ? (
                  <SchrittDetails modell={modell} steuerung={steuerung} futterkarte={futterkarte} />
                ) : null}
                {stand.schritt === BODEN ? <SchrittBoden
                    steuerung={steuerung}
                    eigenerAbsatz={sohle?.gruppe === 'absatz'}
                    einteilig={Boolean(modell.drei?.stage.heelOnePiece)}
                  /> : null}
                {stand.schritt === LAUFSOHLE ? <SchrittLaufsohle steuerung={steuerung} sohlen={sohlen} /> : null}
                {stand.schritt === FERTIG ? (
                  <SchrittFertig
                    modell={modell}
                    gruppen={gruppen}
                    steuerung={{ ...steuerung, schritt: gehe }}
                    futterfarben={futterkarte.colors}
                    sohlen={sohlen.list}
                  />
                ) : null}
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="flex flex-col gap-2.5 border-t border-[#f0ede7] bg-white/95 px-5 pt-3.5 pb-4 backdrop-blur max-[980px]:sticky max-[980px]:bottom-0 max-[980px]:z-4 max-[980px]:pb-[max(16px,env(safe-area-inset-bottom))]">
            <AnimatePresence>
              {stand.fehlt ? (
                <motion.p
                  role="alert"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="rounded-2xl bg-[#fbf1eb] px-4 py-2.5 text-[14.5px] font-medium text-[#94401c]"
                >
                  {stand.fehlt}
                </motion.p>
              ) : null}
            </AnimatePresence>
            <div className="flex gap-2">
              {stand.schritt > 0 ? (
                <button
                  type="button"
                  onClick={() => gehe(stand.schritt - 1)}
                  aria-label={`Zurück zu ${SCHRITTE[stand.schritt - 1].titel}`}
                  title={`Zurück zu ${SCHRITTE[stand.schritt - 1].titel}`}
                  className={cn(KNOPF_HELL, 'min-h-14 w-14 flex-none px-0')}
                >
                  <PfeilLinks />
                </button>
              ) : null}
              {/* (on a narrow page the assistant opens from here: the bar at the top has scrolled away) */}
              {ASSISTENT_DA ? (
                <button
                  type="button"
                  onClick={oeffnen}
                  aria-label="Assistent fragen"
                  className={cn(KNOPF_HELL, 'hidden min-h-14 w-14 flex-none px-0 max-[980px]:inline-flex')}
                >
                  <Orb groesse={34} aktiv={kiArbeitet} />
                </button>
              ) : null}
              <button
                type="button"
                onClick={weiter}
                aria-busy={sendet}
                className={cn(
                  KNOPF,
                  'min-h-14 flex-1 px-5 text-[16.5px] max-[420px]:text-[15px]',
                  sendet && 'cursor-wait opacity-70'
                )}
              >
                {sendet
                  ? 'Wird gesendet …'
                  : stand.schritt === FERTIG && stand.gesendet
                    ? 'Änderung senden'
                    : aktuell.weiter}
                {sendet ? null : <PfeilRechts />}
              </button>
            </div>
          </div>
          </motion.div>
          <AnimatePresence>
            {angedockt ? (
              <motion.div
                key="assistent"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.26, delay: 0.06, ease: [0.2, 0.8, 0.2, 1] } }}
                exit={{ opacity: 0, y: 6, transition: { duration: 0.14 } }}
                className="absolute inset-0 flex flex-col"
              >
                <AssistentAngedockt zurueckText={aktuell.titel} />
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

/** The five steps as a calm line: where the customer is, where they were, where it goes on */
function Fortschritt({ schritt, besucht, onSchritt }: { schritt: number; besucht: boolean[]; onSchritt: (nr: number) => void }) {
  return (
    <nav aria-label="Schritte" className="relative px-4 pt-5 pb-3">
      <span aria-hidden className="absolute top-[39px] right-[calc(10%+16px)] left-[calc(10%+16px)] h-0.5 rounded-full bg-[#eeebe5]">
        <motion.span
          className="absolute inset-y-0 left-0 rounded-full bg-[#1f2421]"
          initial={false}
          animate={{ width: `${(schritt / (SCHRITTE.length - 1)) * 100}%` }}
          transition={{ type: 'spring', stiffness: 260, damping: 32 }}
        />
      </span>
      <ol className="relative grid grid-cols-5">
        {SCHRITTE.map(({ titel, Zeichen }, i) => {
          const hier = i === schritt;
          const fertig = !hier && (i < schritt || besucht[i]);
          return (
            <li key={titel} className="flex justify-center">
              <button
                type="button"
                aria-current={hier ? 'step' : undefined}
                onClick={() => onSchritt(i)}
                className="group flex cursor-pointer flex-col items-center gap-1.5"
              >
                <span
                  className={cn(
                    'relative grid size-10 place-items-center rounded-full border-2 transition-[background-color,border-color,color,transform] duration-300 group-hover:scale-105',
                    hier
                      ? 'border-[#1f2421] bg-[#1f2421] text-white shadow-[0_6px_16px_rgba(31,36,33,.25)]'
                      : fertig
                        ? 'border-[#1f2421] bg-white text-[#1f2421]'
                        : 'border-[#e3e0d9] bg-white text-[#9a9d99] group-hover:border-[#bdbab3]'
                  )}
                >
                  <Zeichen aria-hidden className="size-4.5" strokeWidth={1.8} />
                  {fertig ? (
                    <span className="absolute -top-1 -right-1 grid size-4.5 place-items-center rounded-full bg-[#2f6b4a] text-white">
                      <Check aria-hidden className="size-3" strokeWidth={3} />
                    </span>
                  ) : null}
                </span>
                <span className={cn('text-[13px] leading-none transition-colors', hier ? 'font-semibold text-[#1f2421]' : 'text-[#6b706c]')}>
                  {titel}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** The way into the assistant, over the steps: it looks like the field it opens */
function KiLeiste({ laeuft }: { laeuft: boolean }) {
  return (
    <motion.button
      type="button"
      onClick={oeffnen}
      whileTap={{ scale: 0.985 }}
      className="group relative flex w-full cursor-pointer items-center gap-3 overflow-hidden rounded-full border border-[#e6e2da] bg-[#faf9f7] py-1.5 pr-4 pl-1.5 text-left transition-[border-color,box-shadow] duration-200 hover:border-[#1f2421] hover:shadow-[0_6px_18px_rgba(31,36,33,.08)]"
    >
      <Orb groesse={38} aktiv={laeuft} />
      <span className="min-w-0 flex-1 truncate text-[15px] text-[#5b605c]">
        {laeuft ? 'Dein Assistent gestaltet gerade …' : 'Sag mir einfach, was du ändern möchtest …'}
      </span>
      <span className="text-[13px] font-medium text-[#1f2421] transition-transform duration-200 group-hover:translate-x-0.5">
        Assistent
      </span>
    </motion.button>
  );
}

function Buehne({
  modell,
  gruppen,
  steuerung,
  laufsohle,
  blick,
  zeigen,
  merken,
  griff,
  schmal,
  kiArbeitet,
  angedockt,
  chatOffen,
  flaeche,
  haftet,
}: {
  modell: Modell;
  gruppen: Ledergruppe[];
  steuerung: EntwurfSteuerung;
  laufsohle: Outsole | null;
  blick: Blick;
  /** Turns the shoe to a place */
  zeigen: (stelle: Stelle, immer?: boolean) => void;
  /** Only takes down that the customer is at a place now */
  merken: (stelle: Stelle) => void;
  griff: Ref<Buehne3dGriff>;
  schmal: boolean;
  /** The assistant is setting a wish on the shoe right now */
  kiArbeitet: boolean;
  /** The assistant has the steps' place: the controls of the manual leather step rest */
  angedockt: boolean;
  chatOffen: boolean;
  flaeche: RefObject<HTMLDivElement | null>;
  /** The shoe stays at the top of a phone, the steps go on under it */
  haftet: boolean;
}) {
  const { stand, setzen, variante, original, zurueck, vor, schritt } = steuerung;
  const { jetzt, modus } = stand;
  const { drei } = modell;

  const finishes = useMemo(() => aussehen(modell, jetzt), [modell, jetzt]);
  const { boden, bild } = jetzt;
  const sohle = useMemo(() => sohleIn3d(modell, { boden, bild }, laufsohle), [modell, boden, bild, laufsohle]);
  const waehlbar = useMemo(
    () => new Set([...modell.teile.map(({ id }) => id), 'laces', ...Object.values(SOHLENTEILE)]),
    [modell]
  );
  /** The chosen Laufsohle brings its heel along: it is one piece with it */
  const eigenerAbsatz = Boolean(laufsohle?.heelMm);
  const getippt = useCallback(
    (teil: string) => {
      // (the customer takes the shoe in hand: the steps come back, at the place they tapped)
      if (chatOffen) schliessen();
      if (teil === 'laces') {
        merken('senkel');
        return schritt(DETAILS);
      }
      const schicht = Object.keys(SOHLENTEILE).find((eine) => SOHLENTEILE[eine] === teil) as Stelle | undefined;
      if (schicht) {
        const unten = schicht === 'laufsohle' || (schicht === 'absatzkeil' && eigenerAbsatz);
        merken(unten ? 'laufsohle' : schicht);
        return schritt(unten ? LAUFSOHLE : BODEN);
      }
      const gruppe = jetzt.teile[teil] ?? 0;
      merken(`leder:${gruppe}`);
      schritt(LEDER);
      setzen(modus === 'einzeln' ? { teil } : { gruppe });
    },
    [schritt, setzen, merken, modus, jetzt.teile, chatOffen, eigenerAbsatz]
  );

  const vonUnten = blick.ansicht === 'sohle';
  const GLAS = 'bg-white/85 shadow-[0_1px_3px_rgba(0,0,0,.06),0_8px_22px_rgba(31,36,33,.08)] backdrop-blur-md';

  return (
    <div
      ref={flaeche}
      style={
        drei && schmal
          ? { top: -SCHNITT.oben, clipPath: haftet ? `inset(${SCHNITT.oben}px 0 ${SCHNITT.unten}px 0)` : undefined }
          : undefined
      }
      className={cn(
        'relative overflow-hidden bg-[#f3f1ed] max-[980px]:h-[min(112vw,580px)]',
        // (over the steps as soon as they reach it: they go on underneath)
        drei && 'max-[980px]:portrait:[@media(min-height:560px)]:sticky',
        haftet && 'z-4'
      )}
    >
      {drei ? (
        <Buehne3d
          ref={griff}
          schuh={drei}
          finishes={finishes}
          sohle={sohle}
          blick={blick}
          raender={schmal ? RAENDER.schmal : RAENDER.breit}
          waehlbar={waehlbar}
          zoombar={!schmal}
          onTeil={getippt}
        />
      ) : (
        <Foto modell={modell} gruppen={gruppen} />
      )}
      {drei ? (
        <button
          type="button"
          aria-pressed={vonUnten}
          onClick={() => zeigen(vonUnten ? 'ganz' : 'laufsohle', true)}
          className={cn(
            GLAS,
            'absolute right-4 bottom-42 z-2 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-[14.5px] font-medium transition-colors hover:bg-white max-[980px]:right-3 max-[980px]:bottom-41 max-[980px]:min-h-10 max-[980px]:px-3.5 max-[980px]:text-[13.5px]'
          )}
        >
          <FlipVertical2 aria-hidden className="size-4.5" strokeWidth={1.8} />
          {vonUnten ? 'Von der Seite' : 'Von unten'}
        </button>
      ) : null}

      {/* (while the assistant works, a soft light breathes round the shoe: something is happening for the customer) */}
      <AnimatePresence>
        {kiArbeitet ? (
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-0 z-1"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0.35, 0.85, 0.35] }}
            exit={{ opacity: 0, transition: { duration: 0.5 } }}
            transition={{ repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}
            style={{
              background:
                'radial-gradient(60% 45% at 50% 55%, rgba(232,211,176,.55), rgba(169,198,181,.25) 55%, transparent 75%)',
            }}
          />
        ) : null}
      </AnimatePresence>

      <div className="pointer-events-none absolute inset-x-4 top-4 z-2 flex items-center gap-2 *:pointer-events-auto max-[700px]:inset-x-2.5 max-[700px]:top-2.5 max-[700px]:gap-1.5">
        <Link
          href={`/${modell.id}`}
          aria-label="Zurück zum Modell"
          className={cn(
            GLAS,
            'inline-flex min-h-11 flex-none items-center gap-2 rounded-full px-4 text-[15px] font-medium transition-colors hover:bg-white max-[700px]:px-3'
          )}
        >
          <PfeilLinks />
          <span className="max-w-[24vw] truncate">{modell.name}</span>
        </Link>
        <div className={cn(GLAS, 'flex min-h-11 items-center rounded-full p-1')}>
          <button
            type="button"
            onClick={zurueck}
            disabled={!stand.zurueck.length}
            aria-label="Rückgängig"
            title="Rückgängig"
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[14.5px] transition-colors hover:bg-black/[.05] disabled:cursor-default disabled:text-[#b3b5b2] disabled:hover:bg-transparent"
          >
            <Zurueck />
            <span className={NUR_BREIT}>Rückgängig</span>
          </button>
          <button
            type="button"
            onClick={vor}
            disabled={!stand.vor.length}
            aria-label="Wiederholen"
            title="Wiederholen"
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[14.5px] transition-colors hover:bg-black/[.05] disabled:cursor-default disabled:text-[#b3b5b2] disabled:hover:bg-transparent"
          >
            <span className={NUR_BREIT}>Wiederholen</span>
            <Vor />
          </button>
          <span aria-hidden className="mx-1 h-5 w-px bg-[#e0ddd6]" />
          <button
            type="button"
            onClick={() => {
              original();
              zeigen('ganz');
            }}
            title="Zurück auf das Original-Design"
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[14.5px] whitespace-nowrap transition-colors hover:bg-black/[.05]"
          >
            <RotateCcw aria-hidden className="size-4" strokeWidth={1.8} />
            Original
          </button>
        </div>
      </div>

      {stand.schritt === LEDER && !angedockt ? (
        <div className="absolute top-19 left-1/2 z-2 flex -translate-x-1/2 flex-col items-center gap-2 max-[700px]:top-16">
          <div role="group" aria-label="Bearbeitungsart" className={cn(GLAS, 'flex rounded-full p-1 whitespace-nowrap')}>
            {MODI.filter(({ id }) => drei || id !== 'einzeln').map(({ id, text }) => {
              const on = modus === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setzen({ modus: id, teil: null, hinweis: '' });
                    zeigen('ganz');
                  }}
                  className={cn(
                    'relative min-h-10 cursor-pointer rounded-full px-4.5 text-[15px] transition-colors max-[700px]:min-h-9 max-[700px]:px-3 max-[700px]:text-[13.5px]',
                    on ? 'text-white' : 'text-[#3d423f] hover:text-[#1f2421]'
                  )}
                >
                  {on ? (
                    <motion.span
                      layoutId="modus-marke"
                      className="absolute inset-0 rounded-full bg-[#1f2421]"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  ) : null}
                  <span className="relative">{text}</span>
                </button>
              );
            })}
          </div>
          <p className="rounded-full bg-white/60 px-3 py-1 text-[13.5px] text-[#4b504c] backdrop-blur max-[700px]:hidden">
            {drei ? MODI.find(({ id }) => id === modus)?.hinweis : 'Das Foto zeigt das Original. Gefertigt wird in deinen Farben.'}
          </p>
        </div>
      ) : null}

      <AnimatePresence>
        {kiArbeitet ? (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className={cn(
              GLAS,
              'absolute bottom-38 left-1/2 z-2 flex -translate-x-1/2 items-center gap-2.5 rounded-full py-1.5 pr-4 pl-1.5 text-[14.5px] whitespace-nowrap max-[980px]:bottom-40'
            )}
          >
            <Orb groesse={30} aktiv />
            Dein Assistent gestaltet deinen Schuh …
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div
        className={cn(
          'absolute bottom-4 left-4 z-2 flex max-w-[calc(100%-32px)] flex-col gap-2 transition-opacity duration-150 max-[980px]:inset-x-0 max-[980px]:bottom-9 max-[980px]:max-w-none max-[980px]:px-3',
          // (cut off there: its heading must not stay behind under the shoe)
          haftet && 'invisible opacity-0'
        )}
      >
        <span className="pl-1 text-[13px] font-medium text-[#4b504c]">Fertige Designs</span>
        <div className="flex gap-2.5 overflow-x-auto p-1 [scrollbar-width:none]">
          {modell.varianten.map((eintrag) => (
            <Variantenkarte
              key={eintrag.id}
              modell={modell}
              variante={eintrag}
              on={jetzt.variante === eintrag.id}
              onClick={() => {
                variante(eintrag);
                zeigen('ganz');
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function Variantenkarte({
  modell,
  variante,
  on,
  onClick,
}: {
  modell: Modell;
  variante: Variante;
  on: boolean;
  onClick: () => void;
}) {
  const farben = [...new Map(variante.leder.map((leder) => [lederName(leder), leder.farbe?.hex ?? leder.hex])).values()];
  return (
    <motion.button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
      className={cn(
        'relative flex w-31 flex-none cursor-pointer flex-col rounded-[18px] bg-white/95 p-1.5 pb-2 text-left transition-shadow max-[980px]:w-27',
        on
          ? 'shadow-[0_0_0_2px_#1f2421,0_10px_24px_rgba(31,36,33,.14)]'
          : 'shadow-[0_1px_3px_rgba(0,0,0,.06),0_8px_20px_rgba(31,36,33,.08)] hover:shadow-[0_1px_3px_rgba(0,0,0,.06),0_12px_26px_rgba(31,36,33,.14)]'
      )}
    >
      {modell.drei ? (
        <span className="block aspect-3/2 w-full overflow-hidden rounded-[13px] bg-[#f3f1ed]">
          <img src={variante.bild ?? modell.drei.poster} alt="" className="size-full object-contain mix-blend-multiply" />
        </span>
      ) : (
        <span className="flex h-14 w-full overflow-hidden rounded-[13px]">
          {farben.map((hex, i) => (
            <span key={i} className="flex-1" style={{ background: hex }} />
          ))}
        </span>
      )}
      <span className="mx-1 mt-1.5 max-w-full truncate text-[13.5px] font-semibold" title={variante.name}>
        {variante.name}
      </span>
      <span aria-hidden className="mx-1 mt-1 flex gap-1">
        {farben.slice(0, 6).map((hex, i) => (
          <span key={i} className="size-2.5 rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,.15)]" style={{ background: hex }} />
        ))}
      </span>
      {on ? (
        <span className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-[#1f2421] text-white shadow-[0_2px_6px_rgba(0,0,0,.2)] animate-in fade-in zoom-in-50 duration-200">
          <Check aria-hidden className="size-3.5" strokeWidth={3} />
        </span>
      ) : null}
    </motion.button>
  );
}

/** No 3D model: the shoe's photo, and beside it the leathers as they will be made. */
function Foto({ modell, gruppen }: { modell: Modell; gruppen: Ledergruppe[] }) {
  return (
    <>
      <img
        {...fotoQuelle(modell.foto, '(max-width: 980px) 56vw, 40vw')}
        alt={`${modell.name}, Originalfarben`}
        className="absolute top-[16%] left-[6%] h-[60%] w-[60%] object-contain mix-blend-multiply max-[980px]:top-[24%] max-[980px]:left-[3%] max-[980px]:h-[46%] max-[980px]:w-[56%]"
      />
      <div className="absolute top-28 right-6 flex w-[min(30%,250px)] flex-col gap-2 max-[980px]:top-29 max-[980px]:right-3 max-[980px]:w-[38%] max-[980px]:gap-1.5">
        <span className="text-[13px] font-semibold">Deine Farben</span>
        {gruppen.map(({ index, name, leder, teile }) => (
          <div key={index} className="flex items-center gap-2.5 rounded-2xl bg-white/85 p-2 shadow-[0_1px_3px_rgba(0,0,0,.05)] backdrop-blur">
            <Lederstueck leder={leder} className="size-11 max-[980px]:size-8" />
            <span className="min-w-0 text-[13px] leading-[1.3]">
              <b className="font-semibold">{name}</b>
              <br />
              <span className="max-[980px]:hidden">{teile.map(({ label }) => label).join(', ')}</span>
              <span className="hidden max-[980px]:inline">{lederName(leder)}</span>
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
