import { anStelle } from './ansichten';
import { Pille, Pillen, Punkt, Ueberschrift } from './bausteine';
import type { EntwurfSteuerung } from './entwurf';
import { BODENFARBEN } from './farben';
import type { Bodenfarben } from './modelle';

const SCHICHTEN: { id: keyof Bodenfarben; titel: string; text: string }[] = [
  { id: 'rahmen', titel: 'Rahmen', text: 'Der schmale Rand direkt am Schaft.' },
  { id: 'zwischensohle', titel: 'Zwischensohle', text: 'Die Schicht zwischen Rahmen und Laufsohle.' },
  { id: 'absatzkeil', titel: 'Absatzkeil', text: 'Der Keil unter der Ferse.' },
];

/** Step 3: the colours of the sole's layers. */
export default function SchrittBoden({ steuerung: { stand, aendern } }: { steuerung: EntwurfSteuerung }) {
  const { boden } = stand.jetzt;
  const faerben = (neu: Partial<Bodenfarben>) => aendern({ boden: { ...boden, ...neu }, bodenSelbst: true });

  return (
    <>
      <div {...anStelle('boden')} className="rounded-[22px] border border-[#ece9e3] bg-white p-4.5">
        <Ueberschrift>Ganzer Boden in einer Farbe</Ueberschrift>
        <Farben
          ist={(name) => SCHICHTEN.every(({ id }) => boden[id] === name)}
          onWahl={(name) => faerben({ rahmen: name, zwischensohle: name, absatzkeil: name })}
        />
      </div>
      <p className="-mb-1 px-1 text-[15px] text-[#5b605c]">
        Oder jede Schicht einzeln. Die Höhen legt dein Techniker fest.
      </p>
      {SCHICHTEN.map(({ id, titel, text }) => (
        <div key={id} {...anStelle(id)} className="px-1">
          <Ueberschrift className="mb-0.5 text-[16.5px]">{titel}</Ueberschrift>
          <p className="mb-2.5 text-[14px] text-[#6b706c]">{text}</p>
          <Farben ist={(name) => boden[id] === name} onWahl={(name) => faerben({ [id]: name })} />
        </div>
      ))}
    </>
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
