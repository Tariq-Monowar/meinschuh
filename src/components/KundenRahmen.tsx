import type { ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import Assistent from './Assistent';
import KundenZugangHinweis from './KundenZugangHinweis';
import { useAssistent } from './assistentChat';
import { useKundenBesuch } from './useKundenBesuch';

/** Round every customer page: motion that keeps to the customer's „less motion“ setting, the assistant, and the visit count. */
export default function KundenRahmen({ children }: { children: ReactNode }) {
  const { offen, kontext } = useAssistent();
  // (the customer's visit for the admin statistics: one socket while the page is open)
  useKundenBesuch();
  return (
    <MotionConfig reducedMotion="user">
      {/* (the assistant as a window over a page: the page behind cannot be reached until it closes; the configurator
          handles its own steps) */}
      <div className="contents" inert={offen && !kontext}>
        {children}
      </div>
      <Assistent />
      <KundenZugangHinweis />
    </MotionConfig>
  );
}
