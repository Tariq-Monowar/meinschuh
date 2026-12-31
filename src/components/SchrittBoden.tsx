import { cn } from '@/lib/utils';
import { anStelle } from './ansichten';
import { Hinweis, Pille, Pillen, Punkt, Ueberschrift } from './bausteine';
import type { EntwurfSteuerung } from './entwurf';
import { BODENFARBEN } from './farben';
import type { Bodenfarben } from './modelle';
import { RAHMEN_ARTEN, artVon, inArt, rahmenFuer, type RahmenArt } from './rahmen';

const SCHICHTEN: { id: keyof Bodenfarben; titel: string; text: string }[] = [
  { id: 'zwischensohle', titel: 'Zwischensohle', text: 'Die Schicht zwischen Rahmen und Laufsohle.' },
  { id: 'absatzkeil', titel: 'Absatzkeil', text: 'Der Keil unter der Ferse.' },
];

/** Step 3: the colours of the sole's layers, and what the Rahmen is made of. */
export default function SchrittBoden({
  steuerung: { stand, aendern },
  eigenerAbsatz,
  einteilig,
}: {
  steuerung: EntwurfSteuerung;
  /** The chosen Laufsohle brings its heel along: there is no Absatzkeil */
  eigenerAbsatz: boolean;
  /** Heel and midsole of this model are one piece: the heel wears the midsole's colour */
  einteilig: boolean;
}) {
  const { boden } = stand.jetzt;
  const faerben = (neu: Partial<Bodenfarben>) => aendern({ boden: { ...boden, ...neu }, bodenSelbst: true });
  const ganz = BODENFARBEN.find(
    ({ name }) => boden.zwischensohle === name && boden.absatzkeil === name && boden.rahmen === rahmenFuer(name)
  );

  return (
    <>
      <div {...anStelle('boden')} className="rounded-[22px] border border-[#ece9e3] bg-white p-4.5">
        <Ueberschrift>Ganzer Boden in einer Farbe</Ueberschrift>
        <Farben
          ist={(name) => ganz?.name === name}
          onWahl={(name) => faerben({ rahmen: rahmenFuer(name), zwischensohle: name, absatzkeil: name })}
        />
        {ganz && rahmenFuer(ganz.name) !== ganz.name ? (
          <Hinweis className="mt-3.5">
            Den Rahmen gibt es in {ganz.label ?? ganz.name} nur aus Leder. Hier ist er {rahmenFuer(ganz.name)}.
          </Hinweis>
        ) : null}
      </div>
      <p className="-mb-1 px-1 text-[15px] text-[#5b605c]">
        Oder jede Schicht einzeln. Die Höhen legt dein Techniker fest.
      </p>
      <Rahmenwahl wert={boden.rahmen} onWahl={(rahmen) => faerben({ rahmen })} />
      {SCHICHTEN.map(({ id, titel, text }) => (
        <div key={id} {...anStelle(id)} className="px-1">
          <Ueberschrift className="mb-0.5 text-[16.5px]">{titel}</Ueberschrift>
          <p className="mb-2.5 text-[14px] text-[#6b706c]">{text}</p>
          {id === 'absatzkeil' && eigenerAbsatz ? (
            <Hinweis>Deine Laufsohle bringt ihren eigenen Absatz mit. Ein Keil ist nicht nötig.</Hinweis>
          ) : id === 'absatzkeil' && einteilig ? (
            <Hinweis>Bei diesem Modell sind Absatz und Zwischensohle ein Stück und haben dieselbe Farbe.</Hinweis>
          ) : (
            <Farben ist={(name) => boden[id] === name} onWahl={(name) => faerben(einteilig ? { zwischensohle: name, absatzkeil: name } : { [id]: name })} />
          )}
        </div>
      ))}
    </>
  );
}

/** First what it is made of, each kind with its photo, then the colours it is made in */
function Rahmenwahl({ wert, onWahl }: { wert: string; onWahl: (name: string) => void }) {
  const jetzt = artVon(wert);
  return (
    <div {...anStelle('rahmen')} className="px-1">
      <Ueberschrift className="mb-0.5 text-[16.5px]">Rahmen</Ueberschrift>
      <p className="mb-2.5 text-[14px] text-[#6b706c]">Der schmale Rand direkt am Schaft.</p>
      <div role="group" aria-label="Material des Rahmens" className="mb-3 grid grid-cols-3 gap-2">
        {RAHMEN_ARTEN.map(({ art, titel, text }) => {
          const on = art === jetzt.art;
          return (
            <button
              key={art}
              type="button"
              aria-pressed={on}
              onClick={() => {
                if (!on) onWahl(inArt(art, wert));
              }}
              className={cn(
                'flex cursor-pointer flex-col overflow-hidden rounded-2xl border bg-white text-left transition-[border-color,box-shadow] duration-200',
                on ? 'border-[#1f2421] shadow-[inset_0_0_0_1px_#1f2421]' : 'border-[#e0ddd6] hover:border-[#9a9d99]'
              )}
            >
              <img src={`/konfigurator/rahmen/${art}.webp`} alt="" width={320} height={192} className="aspect-5/3 w-full object-cover" />
              <span className="px-2.5 pt-2 text-[14px] leading-tight font-semibold">{titel}</span>
              <span className="px-2.5 pt-0.5 pb-2.5 text-[12.5px] leading-snug text-[#6b706c]">{text}</span>
            </button>
          );
        })}
      </div>
      <Pillen>
        {jetzt.rahmen.map(({ name, farbe, hex }) => (
          <Pille key={name} on={wert === name} onClick={() => onWahl(name)}>
            {jetzt.art === 'eva' ? <Punkt farbe={hex} /> : <Streifen art={jetzt.art} farbe={hex} />}
            {farbe}
          </Pille>
        ))}
      </Pillen>
    </div>
  );
}

/** A short piece of the leather Rahmen: its seam or its notches in its colour */
function Streifen({ art, farbe }: { art: RahmenArt; farbe: string }) {
  return (
    <span
      aria-hidden
      data-punkt
      className="h-4.5 w-8 flex-none rounded-[5px] shadow-[inset_0_0_0_1px_rgba(0,0,0,.16)]"
      style={{
        background:
          art === 'profil'
            ? `repeating-linear-gradient(90deg, rgba(0,0,0,.38) 0 1px, rgba(255,255,255,.16) 1px 2px, transparent 2px 4px), ${farbe}`
            : `repeating-linear-gradient(90deg, #fffaf0 0 5px, rgba(0,0,0,.35) 5px 6px, transparent 6px 8px) 0 50% / 100% 2px no-repeat, ${farbe}`,
      }}
    />
  );
}

function Farben({ ist, onWahl }: { ist: (name: string) => boolean; onWahl: (name: string) => void }) {
  return (
    <Pillen>
      {BODENFARBEN.map(({ name, hex, label }) => (
        <Pille key={name} on={ist(name)} onClick={() => onWahl(name)}>
          <Punkt farbe={hex} />
          {label ?? name}
        </Pille>
      ))}
    </Pillen>
  );
}
