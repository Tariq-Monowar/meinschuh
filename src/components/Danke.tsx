import Link from '@/lib/router';
import { motion } from 'motion/react';
import { KNOPF } from './bausteine';

const LEISE = [0.2, 0.8, 0.2, 1] as const;

/** After „An meinen Techniker senden“. */
export default function Danke({
  code,
  vorname,
  modell,
  bild,
  geaendert,
}: {
  code: string;
  vorname: string;
  modell: string;
  bild: string;
  /** It was sent before and is changed now */
  geaendert: boolean;
}) {
  return (
    <div className="grid min-h-dvh grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))] gap-3 bg-[#f3f1ed] p-3">
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.6, ease: LEISE }}
        className="grid min-h-80 place-items-center rounded-[28px] p-[6%]"
      >
        <img src={bild} alt={`Dein ${modell}`} className="w-full mix-blend-multiply" />
      </motion.div>
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1, ease: LEISE }}
        className="flex flex-col justify-center gap-5 rounded-[28px] bg-white p-[clamp(28px,5vw,72px)] shadow-[0_2px_8px_rgba(0,0,0,.04),0_18px_48px_rgba(31,36,33,.08)]"
      >
        <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden>
          <motion.circle
            cx="32"
            cy="32"
            r="29"
            fill="#eef4f0"
            stroke="#2f6b4a"
            strokeWidth="2.5"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.6, ease: 'easeOut', delay: 0.2 }}
          />
          <motion.path
            d="M20 33l8 8 16-17"
            fill="none"
            stroke="#2f6b4a"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.4, ease: 'easeOut', delay: 0.7 }}
          />
        </svg>
        <span className="text-[14.5px] text-[#6b706c]">Entwurf {code}</span>
        <h1 className="-mt-2 text-[clamp(32px,3.6vw,46px)] leading-tight font-semibold tracking-[-.02em] wrap-anywhere">
          Danke, {vorname}!
        </h1>
        <p className="max-w-115 text-[18px] leading-relaxed text-[#3d423f]">
          {geaendert
            ? `Deine Änderung an ${modell} liegt jetzt bei deinem Techniker.`
            : `Dein ${modell} liegt jetzt bei deinem Techniker.`}{' '}
          Er ergänzt Maße, Sohlenaufbau und Innenleben und meldet sich
          mit dem Preis bei dir.
        </p>
        <p className="-mt-2 max-w-115 text-[16px] text-[#5b605c]">
          Noch etwas ändern? Deinen Entwurf findest du auf der Startseite.
        </p>
        <div>
          <Link href="/" className={KNOPF}>
            Zur Startseite
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
