import { useEffect, useState, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, Hand, Redo2, Undo2, ZoomIn } from 'lucide-react';
import { leatherSwatchStyle, type CardLeather } from '@/lib/leder';
import { cn } from '@/lib/utils';

/**
 * The look of the customer pages: soft and calm. Round buttons and chips, cards with soft corners and shadows, warm
 * greys, one dark ink for what is chosen. Every press answers with a small give; motion stays short.
 */

/** Colours of the customer pages */
export const TINTE = '#1f2421';
export const BUEHNE = '#f3f1ed';

/** For links that look like a button, too */
export const KNOPF =
  'inline-flex min-h-13 cursor-pointer items-center justify-center gap-2.5 rounded-full bg-[#1f2421] px-7 text-[16px] font-medium text-white shadow-[0_6px_18px_rgba(31,36,33,.16)] transition-[background-color,transform,box-shadow] duration-200 hover:bg-[#3a403c] hover:shadow-[0_10px_26px_rgba(31,36,33,.2)] active:scale-[.98] disabled:cursor-not-allowed disabled:bg-[#b9bbb8] disabled:shadow-none disabled:active:scale-100';

/** The quieter button beside the main one */
export const KNOPF_HELL =
  'inline-flex min-h-13 cursor-pointer items-center justify-center gap-2 rounded-full border border-[#dcd8d0] bg-white px-6 text-[16px] font-medium text-[#1f2421] transition-[border-color,background-color,transform] duration-200 hover:border-[#1f2421] active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-40';

export const TEXTKNOPF =
  'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-3.5 text-[16px] text-[#1f2421] transition-colors hover:bg-black/[.05] disabled:cursor-default disabled:text-[#aaa] disabled:hover:bg-transparent';

/** A card: soft corners, a hairline and a breath of shadow */
export const KARTE = 'rounded-[20px] border border-[#ebe8e2] bg-white shadow-[0_1px_2px_rgba(0,0,0,.03),0_8px_24px_rgba(0,0,0,.04)]';

export function Knopf({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={cn(KNOPF, className)} {...props} />;
}

export function Textknopf({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={cn(TEXTKNOPF, className)} {...props} />;
}

/** One choice of several: dark when chosen, with a tick */
export function Pille({
  on,
  className,
  children,
  ...props
}: { on: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={cn(
        'inline-flex min-h-11 cursor-pointer items-center gap-2.25 rounded-full border px-4.5 text-left text-[15.5px] leading-tight transition-[background-color,border-color,color,transform] duration-200 active:scale-[.97]',
        // (a small laptop: three of them still fit side by side)
        'min-[981px]:max-[1365px]:gap-1.5 min-[981px]:max-[1365px]:px-3 min-[981px]:max-[1365px]:text-[14.5px]',
        on
          ? 'border-[#1f2421] bg-[#1f2421] text-white [&_[data-punkt]]:shadow-[0_0_0_2px_#fff]'
          : 'border-[#e0ddd6] bg-white text-[#1f2421] hover:border-[#9a9d99] hover:bg-[#faf9f7]',
        className
      )}
      {...props}
    >
      {children}
      {on ? <Check aria-hidden className="-mr-1 size-4 flex-none animate-in fade-in zoom-in-50 duration-200" strokeWidth={2.5} /> : null}
    </button>
  );
}

export const Pillen = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('flex flex-wrap gap-2', className)} {...props} />
);

export function Punkt({ farbe, className }: { farbe: string; className?: string }) {
  return (
    <span
      aria-hidden
      data-punkt
      className={cn('size-4.5 flex-none rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,.16)]', className)}
      style={{ background: farbe }}
    />
  );
}

/** A piece of the leather, its grain in its colour */
export function Lederstueck({ leder, bild, className }: { leder: CardLeather; bild?: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('size-14.5 flex-none rounded-[14px] shadow-[inset_0_0_0_1px_rgba(0,0,0,.12)]', className)}
      style={leatherSwatchStyle(leder, bild)}
    />
  );
}

export function Ueberschrift({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('mb-3 text-[18px] leading-snug font-semibold', className)} {...props} />;
}

export function Hinweis({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('rounded-2xl bg-[#f3f1ec] px-4 py-3 text-[15px] leading-snug text-[#3d423f]', className)} {...props} />;
}

/** Small words over a value */
export const KLEINTITEL = 'text-[13px] text-[#6b706c]';

/** An on/off switch with its words beside it */
export function Schalter({
  an,
  onWechsel,
  children,
  className,
}: {
  an: boolean;
  onWechsel: (an: boolean) => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={an}
      onClick={() => onWechsel(!an)}
      className={cn('inline-flex min-h-10 cursor-pointer items-center gap-2.5 text-left text-[14.5px] text-[#3d423f]', className)}
    >
      <span
        aria-hidden
        className={cn(
          'relative h-6.5 w-11 flex-none rounded-full transition-colors duration-200',
          an ? 'bg-[#1f2421]' : 'bg-[#d9d6cf]'
        )}
      >
        <span
          className={cn(
            'absolute top-0.75 left-0.75 size-5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,.25)] transition-transform duration-200 ease-out',
            an && 'translate-x-4.5'
          )}
        />
      </span>
      {children}
    </button>
  );
}

export function Segment<T extends string>({
  label,
  optionen,
  wert,
  onWahl,
  schmal,
}: {
  label: string;
  optionen: { wert: T; text: ReactNode }[];
  wert: T;
  onWahl: (wert: T) => void;
  schmal?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'flex gap-1 rounded-full bg-[#efede8]',
        schmal ? 'flex-none p-0.75' : 'p-1 [overflow-x:auto] [scrollbar-width:none]'
      )}
    >
      {optionen.map((option) => {
        const on = option.wert === wert;
        return (
          <button
            key={option.wert}
            type="button"
            aria-pressed={on}
            // (the chosen one is in sight, also at the end of a long row)
            ref={on && !schmal ? inSicht : undefined}
            onClick={() => onWahl(option.wert)}
            className={cn(
              'inline-flex flex-none cursor-pointer items-center gap-1.5 rounded-full text-[14px] font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-200',
              schmal ? 'min-h-8 px-3' : 'min-h-10 px-4',
              on ? 'bg-white text-[#1f2421] shadow-[0_1px_4px_rgba(0,0,0,.12)]' : 'text-[#5b605c] hover:text-[#1f2421]'
            )}
          >
            {option.text}
          </button>
        );
      })}
    </div>
  );
}

function inSicht(button: HTMLButtonElement | null) {
  const row = button?.parentElement;
  if (!button || !row) return;
  const [from, to] = [button.offsetLeft - row.offsetLeft, button.offsetLeft - row.offsetLeft + button.offsetWidth];
  if (from < row.scrollLeft || to > row.scrollLeft + row.clientWidth) row.scrollLeft = from - 12;
}

export const PfeilLinks = () => <ArrowLeft aria-hidden className="size-4.5 flex-none" strokeWidth={1.8} />;
export const PfeilRechts = () => <ArrowRight aria-hidden className="size-5 flex-none" strokeWidth={1.8} />;
export const Zurueck = () => <Undo2 aria-hidden className="size-4.5 flex-none" strokeWidth={1.8} />;
export const Vor = () => <Redo2 aria-hidden className="size-4.5 flex-none" strokeWidth={1.8} />;
export const Lupe = () => <ZoomIn aria-hidden className="size-4.5 flex-none" strokeWidth={1.8} />;
export const Finger = () => <Hand aria-hidden className="size-9 flex-none text-[#1f2421]" strokeWidth={1.3} />;

/** The narrow page of a phone or a small tablet: the shoe above, the choices below */
export function useSchmal() {
  const [schmal, setSchmal] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 980px)');
    const lesen = () => setSchmal(media.matches);
    lesen();
    media.addEventListener('change', lesen);
    return () => media.removeEventListener('change', lesen);
  }, []);
  return schmal;
}
