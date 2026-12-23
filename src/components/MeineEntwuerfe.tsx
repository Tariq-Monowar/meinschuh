import { useState } from 'react';
import Link from '@/lib/router';
import { cn } from '@/lib/utils';
import { KNOPF_HELL, Textknopf } from './bausteine';
import { fotoQuelle, type Modell } from './modelle';
import { useMeineEntwuerfe, type GezeigterEntwurf } from './gesendet';

/** „heute, 14:20“, „gestern, 9:05“, „23. Dezember“ */
function wann(iso: string) {
  const am = new Date(iso);
  const tag = (datum: Date) => new Date(datum.getFullYear(), datum.getMonth(), datum.getDate()).getTime();
  const her = Math.round((tag(new Date()) - tag(am)) / 86400000);
  if (her > 1) return am.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
  return `${her === 1 ? 'gestern' : 'heute'}, ${am.toLocaleTimeString('de-DE', { hour: 'numeric', minute: '2-digit' })}`;
}

/** On top of the start page: the shoes the customer has sent, to go on with. Nothing sent yet: nothing shown. */
export default function MeineEntwuerfe({ modelle, className }: { modelle: Modell[]; className?: string }) {
  const { liste, entfernen } = useMeineEntwuerfe();
  const [alle, setAlle] = useState(false);
  // (a shoe that left the collection cannot be designed any more)
  const offen = liste.flatMap((entwurf) => {
    const modell = modelle.find(({ id }) => id === entwurf.modell.id);
    return modell ? [{ entwurf, modell }] : [];
  });
  if (!offen.length) return null;

  return (
    <section className={cn(className, 'pt-[clamp(20px,3vw,40px)]')} aria-labelledby="meine-entwuerfe">
      <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="meine-entwuerfe" className="text-[clamp(22px,2.2vw,28px)] font-semibold tracking-[-.01em]">
          {offen.length === 1 ? 'Dein Entwurf' : 'Deine Entwürfe'}
        </h2>
        {offen.length > 3 ? (
          <Textknopf onClick={() => setAlle(!alle)}>{alle ? 'Weniger zeigen' : `Alle ${offen.length} zeigen`}</Textknopf>
        ) : null}
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,390px),1fr))] gap-3.5">
        {(alle ? offen : offen.slice(0, 3)).map(({ entwurf, modell }) => (
          <Karte key={entwurf.id} entwurf={entwurf} modell={modell} onEntfernen={() => entfernen(entwurf.id)} />
        ))}
      </ul>
    </section>
  );
}

function Karte({ entwurf, modell, onEntfernen }: { entwurf: GezeigterEntwurf; modell: Modell; onEntfernen: () => void }) {
  const [fragt, setFragt] = useState(false);
  const { code, am, bestellt } = entwurf;
  const bild = entwurf.bild ?? modell.foto;
  return (
    <li className="flex items-center gap-4 rounded-[24px] border border-[#efece6] bg-white p-4">
      <span className="grid aspect-4/3 w-[38%] max-w-36 flex-none place-items-center rounded-[18px] bg-[#f3f1ed] p-2">
        {bild ? (
          <img {...fotoQuelle(bild, '144px')} alt="" className="size-full object-contain mix-blend-multiply" />
        ) : null}
      </span>
      <div className="min-w-0 flex-1 leading-snug">
        <b className="block truncate text-[18px] font-semibold">{modell.name}</b>
        <span className="mt-1 flex items-start gap-2 text-[14px] text-[#5b605c]">
          <span aria-hidden className="mt-1.5 size-2 flex-none rounded-full bg-[#2f6b4a]" />
          <span>
            {bestellt ? 'Dein Techniker arbeitet damit' : 'Liegt bei deinem Techniker'}
            <span className="block text-[13px] text-[#7a7e7a]">
              {code} · {wann(am)}
            </span>
          </span>
        </span>
        {fragt ? (
          <div role="alert" className="mt-2.5 text-[13.5px] text-[#3d423f]">
            Hier ausblenden? Dein Techniker behält den Entwurf.
            <span className="mt-1 flex gap-4">
              <Textknopf className="underline" onClick={onEntfernen}>
                Ausblenden
              </Textknopf>
              <Textknopf onClick={() => setFragt(false)}>Abbrechen</Textknopf>
            </span>
          </div>
        ) : (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1">
            <Link
              href={`/${modell.id}/gestalten?entwurf=${entwurf.id}`}
              className={cn(KNOPF_HELL, 'min-h-10 px-4 text-[14.5px]')}
            >
              {bestellt ? 'Neu gestalten' : 'Weiter gestalten'}
            </Link>
            <Textknopf className="px-0 text-[13.5px] text-[#6b706c]" onClick={() => setFragt(true)}>
              Ausblenden
            </Textknopf>
          </div>
        )}
      </div>
    </li>
  );
}
