import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { kundenZugang, linkAusAdresse, type ZugangFehler } from '@/lib/zugang';

const TEXTE: Record<ZugangFehler, { titel: string; text: string }> = {
  LINK_USED: {
    titel: 'Dieser Link ist schon vergeben',
    text: 'Er wurde bereits auf einem anderen Gerät geöffnet – jeder Link gilt nur für ein Gerät. Bitte frag dein Fachgeschäft nach einem eigenen Link.',
  },
  LINK_EXPIRED: {
    titel: 'Dieser Link ist abgelaufen',
    text: 'Ein Link gilt 7 Tage. Bitte frag dein Fachgeschäft nach einem neuen Link.',
  },
  ACCESS_EXPIRED: {
    titel: 'Deine 7 Tage sind vorbei',
    text: 'Bitte frag dein Fachgeschäft nach einem neuen Link – oder scanne den QR-Code im Geschäft.',
  },
  LINK_INVALID: {
    titel: 'Dieser Link stimmt nicht',
    text: 'Bitte öffne den Link genau so, wie du ihn von deinem Fachgeschäft bekommen hast.',
  },
  ADDRESS_UNKNOWN: {
    titel: 'Diese Adresse gibt es nicht',
    text: 'Bitte prüfe, ob du sie richtig geschrieben hast – oder scanne den QR-Code in deinem Fachgeschäft.',
  },
  PAGE_LOCKED: {
    titel: 'Diese Seite ist gerade nicht verfügbar',
    text: 'Bitte wende dich direkt an dein Fachgeschäft. Dort hilft man dir gern weiter.',
  },
  KEIN_ZUGANG: {
    titel: 'Hier geht es mit deinem Link weiter',
    text: 'Bitte öffne den Link, den du von deinem Fachgeschäft bekommen hast, oder scanne den QR-Code im Geschäft.',
  },
  TOO_MANY: {
    titel: 'Gerade zu viele Versuche',
    text: 'Bitte versuch es in ein paar Minuten noch einmal.',
  },
  OFFLINE: {
    titel: 'Keine Verbindung',
    text: 'Bitte prüfe dein Internet und versuch es noch einmal.',
  },
};

/**
 * Over the customer pages: why a customer cannot go on (link of another device, 7 days over, wrong link), and
 * the small note for the partner who looks at the page with a preview link.
 */
export default function KundenZugangHinweis() {
  const [fehler, setFehler] = useState<ZugangFehler | null>(null);
  const [vorschau, setVorschau] = useState(false);

  useEffect(() => {
    let aktiv = true;
    kundenZugang()
      .then(
        ({ preview }) => aktiv && setVorschau(Boolean(preview)),
        (grund: ZugangFehler) => aktiv && setFehler(TEXTE[grund] ? grund : 'LINK_INVALID')
      )
      .finally(linkAusAdresse);
    const aus = (event: Event) => setFehler((event as CustomEvent<ZugangFehler>).detail);
    window.addEventListener('kunden-zugang-aus', aus);
    return () => {
      aktiv = false;
      window.removeEventListener('kunden-zugang-aus', aus);
    };
  }, []);

  return (
    <>
      <AnimatePresence>
        {vorschau ? (
          <motion.p
            role="status"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="fixed top-3 left-1/2 z-60 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-3 rounded-full bg-[#1f2421] py-2 pr-2 pl-4.5 text-[14.5px] text-white shadow-[0_10px_30px_rgba(31,36,33,.25)]"
          >
            <span>Vorschau für deinen Betrieb – sie zählt nicht als Kunde.</span>
            <button
              type="button"
              onClick={() => setVorschau(false)}
              className="min-h-9 flex-none cursor-pointer rounded-full bg-white/12 px-3.5 text-[14px] transition-colors hover:bg-white/20"
            >
              OK
            </button>
          </motion.p>
        ) : null}
      </AnimatePresence>
      {fehler ? (
        <div role="alertdialog" aria-modal="true" aria-labelledby="zugang-titel" className="fixed inset-0 z-70 grid place-items-center bg-[#fbfaf8] p-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
            className="flex w-full max-w-[460px] flex-col items-start gap-4 rounded-[28px] bg-white p-[clamp(26px,6vw,44px)] shadow-[0_2px_8px_rgba(0,0,0,.04),0_18px_48px_rgba(31,36,33,.08)]"
          >
            <h1 id="zugang-titel" className="text-[24px] leading-tight font-semibold">
              {TEXTE[fehler].titel}
            </h1>
            <p className="text-[16.5px] leading-relaxed text-[#4d534f]">{TEXTE[fehler].text}</p>
            {fehler === 'OFFLINE' || fehler === 'TOO_MANY' ? (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-12 cursor-pointer rounded-full bg-[#1f2421] px-6 text-[16px] font-medium text-white transition-colors hover:bg-[#3a403c]"
              >
                Noch einmal versuchen
              </button>
            ) : null}
          </motion.div>
        </div>
      ) : null}
    </>
  );
}
