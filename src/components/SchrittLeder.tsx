import { useMemo, useState, type ReactNode } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { type CardLeather, sameLeather } from '@/lib/leder';
import type { CardColor, useColorCard } from '@/lib/farbkarte';
import { cn } from '@/lib/utils';
import { anStelle, type Stelle } from './ansichten';
import { Finger, Hinweis, Lederstueck, Pille, Textknopf } from './bausteine';
import { hauptleder, type EntwurfSteuerung, type Ledergruppe } from './entwurf';
import { FARBFAMILIEN, MATERIALIEN, deutsch, familieVon, lederName, materialVon } from './farben';
import { ORIGINAL, type Modell } from './modelle';

export type Farbkarte = ReturnType<typeof useColorCard>;

/** Step 1: which leather is where. */
export default function SchrittLeder({
  modell,
  gruppen,
  steuerung,
  karte,
}: {
  modell: Modell;
  gruppen: Ledergruppe[];
  steuerung: EntwurfSteuerung;
  karte: Farbkarte;
}) {
  const { stand, setzen, leder: waehlen, zuordnen } = steuerung;
  const { modus, jetzt } = stand;
  const gruppe = gruppen.find(({ index }) => index === stand.gruppe) ?? gruppen[0];
  const teil = modus === 'einzeln' ? modell.teile.find(({ id }) => id === stand.teil) : undefined;
  const teilGruppe = teil && gruppen.find(({ index }) => index === jetzt.teile[teil.id]);
  const aktuell = modus === 'ganz' ? hauptleder(gruppen).leder : (teilGruppe ?? gruppe).leder;

  const ziel = teil ? teil.label : modus === 'ganz' ? 'deinen Schuh' : gruppe.name;

  return (
    <>
      {modus === 'kombi' ? (
        <div>
          <Frage>Was möchtest du ändern?</Frage>
          <p className="-mt-1 mb-3 text-[15px] text-[#5b605c]">Tippe einen Bereich an. Der Schuh zeigt dir, wo er ist.</p>
          <div className="flex flex-col gap-2">
            {gruppen.map(({ index, name, wo, leder, teile }) => {
              const on = index === gruppe.index;
              return (
                <button
                  key={index}
                  {...anStelle(`leder:${index}`)}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setzen({ gruppe: index, hinweis: '' })}
                  className={cn(
                    'flex w-full cursor-pointer items-center gap-3.5 rounded-[20px] border bg-white p-2.5 pr-3.5 text-left transition-[border-color,box-shadow,background-color] duration-200 active:scale-[.99]',
                    on
                      ? 'border-[#1f2421] bg-[#faf9f7] shadow-[0_0_0_1px_#1f2421]'
                      : 'border-[#ebe8e2] hover:border-[#bdbab3] hover:shadow-[0_6px_16px_rgba(31,36,33,.06)]'
                  )}
                >
                  <Lederstueck leder={leder} className="size-13" />
                  <span className="min-w-0 flex-1 leading-snug">
                    <b className="text-[16px] font-semibold">{name}</b>
                    <span className="block text-[15px] text-[#3d423f]">{lederName(leder)}</span>
                    {/* (a name of one or two parts says where it is already) */}
                    {teile.length > 2 ? <span className="block truncate text-[13px] text-[#7a7e7a]">{wo}</span> : null}
                  </span>
                  {on ? (
                    <span className="grid size-6.5 flex-none place-items-center rounded-full bg-[#1f2421] text-white animate-in fade-in zoom-in-50 duration-200">
                      <Check aria-hidden className="size-3.5" strokeWidth={3} />
                    </span>
                  ) : (
                    <ChevronRight aria-hidden className="size-5 flex-none text-[#b5b7b3]" strokeWidth={1.8} />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {modus === 'einzeln' && !teil ? (
        <div className="flex items-center gap-4 rounded-[22px] bg-[#f6f4f0] p-5">
          <Finger />
          <p>
            Tippe <span className="max-[980px]:hidden">links </span>am Schuh auf das Teil, das du ändern möchtest. Nur
            dieses Teil bekommt die neue Farbe.
          </p>
        </div>
      ) : null}
      {teil && teilGruppe ? (
        <>
          <div className="flex flex-col gap-1.5">
            <span className="text-[14px] text-[#6b706c]">Ausgewählt am Schuh</span>
            <div className="flex items-center gap-3.5">
              <Lederstueck leder={teilGruppe.leder} className="size-12" />
              <span>
                <b className="text-[20px] font-semibold">{teil.label}</b>
                <br />
                <span className="text-[15px] text-[#5b605c]">{lederName(teilGruppe.leder)}</span>
              </span>
            </div>
          </div>
          <div>
            <Frage>Gleiches Leder wie …</Frage>
            <div className="flex flex-wrap gap-2.5">
              {gruppen.map(({ index, name, leder }) => (
                <Pille
                  key={index}
                  on={index === teilGruppe.index}
                  onClick={() => zuordnen(index)}
                  className="pr-3 pl-1.5"
                >
                  <Lederstueck leder={leder} className="size-7.5" />
                  {name}
                </Pille>
              ))}
            </div>
          </div>
        </>
      ) : null}

      {modus === 'ganz' ? (
        <p className="rounded-[20px] bg-[#f6f4f0] px-4 py-3.5 text-[15.5px] text-[#3d423f]">
          Wähle eine Farbe, dann bekommt der ganze Schuh dieses Leder.
          {modell.drei ? ' Danach kannst du mit „Einzelne Teile“ noch Akzente setzen.' : ''}
        </p>
      ) : null}

      {stand.hinweis ? <Hinweis role="status">{stand.hinweis}</Hinweis> : null}

      {modus !== 'einzeln' || teil ? (
        <Lederwahl
          titel={`Welche Farbe für ${ziel === 'deinen Schuh' ? ziel : `„${ziel}“`}?`}
          ziel={teil?.id ?? (modus === 'ganz' ? 'ganz' : `leder-${gruppe.index}`)}
          stelle={teil ? undefined : modus === 'ganz' ? 'ganz' : `leder:${gruppe.index}`}
          aktuell={aktuell}
          karte={karte}
          onWahl={waehlen}
        />
      ) : null}
    </>
  );
}

/** A question over a section, in plain words */
function Frage({ children }: { children: ReactNode }) {
  return <p className="mb-2.5 text-[17.5px] leading-snug font-semibold">{children}</p>;
}

/** „Alle Lederarten“: every leather of the card, sorted by colour */
const ALLE = 'alle';

/** The colour card: first the kind of leather (or all of them), then its colours. */
function Lederwahl({
  titel,
  ziel,
  stelle,
  aktuell,
  karte: { colors, failed, retry },
  onWahl,
}: {
  titel: string;
  /** What the leather is for: with another one, the kind of its own leather opens */
  ziel: string;
  /** The place on the shoe it is for; none: the part tapped there */
  stelle?: Stelle;
  aktuell: CardLeather;
  karte: Farbkarte;
  onWahl: (leder: CardLeather) => void;
}) {
  const [offen, setOffen] = useState<{ ziel: string; art?: string }>({ ziel });
  const gewaehlt = offen.ziel === ziel ? offen : { ziel };

  const materialien = useMemo(
    () =>
      MATERIALIEN.map((material) => ({
        ...material,
        farben: (colors ?? []).filter(({ type }) => materialVon(type) === material.name),
      })).filter(({ farben }) => !colors || farben.length),
    [colors]
  );
  const familien = useMemo(
    () =>
      FARBFAMILIEN.map((name) => ({ name, farben: (colors ?? []).filter(({ hex }) => familieVon(hex) === name) })).filter(
        ({ farben }) => farben.length
      ),
    [colors]
  );
  // (the model's own leather opens the first kind: ten blacks side by side tell a customer nothing)
  const eigenes = aktuell.type === ORIGINAL ? materialien[0]?.name : materialVon(aktuell.type);
  const art = gewaehlt.art ?? eigenes ?? ALLE;
  const alle = art === ALLE || !materialien.some(({ name }) => name === art);
  const material = alle ? undefined : materialien.find(({ name }) => name === art);

  const kreis = (farbe: CardColor, mitMaterial: boolean) => (
    <Farbkreis
      key={farbe.id}
      farbe={farbe}
      mitMaterial={mitMaterial}
      on={sameLeather(farbe, aktuell)}
      onClick={() => onWahl({ type: farbe.type, name: farbe.name, hex: farbe.hex })}
    />
  );

  return (
    <div {...(stelle && anStelle(stelle))} className="flex flex-col gap-3">
      <Frage>{titel}</Frage>
      {failed ? (
        <p className="text-[15px] text-[#5b605c]">
          Die Farbkarte konnte nicht geladen werden.{' '}
          <Textknopf className="underline" onClick={retry}>
            Erneut laden
          </Textknopf>
        </p>
      ) : colors && !colors.length ? (
        <p className="text-[15px] text-[#5b605c]">Für dieses Modell sind noch keine Lederfarben hinterlegt.</p>
      ) : (
        <>
          <div>
            <span className="mb-2 block text-[14px] text-[#6b706c]">Lederart</span>
            <div role="group" aria-label="Lederart" className="flex flex-wrap gap-1.5">
              {[...materialien.map(({ name }) => ({ name, text: name })), { name: ALLE, text: 'Alle Lederarten' }].map(
                ({ name, text }) => (
                  <Pille
                    key={name}
                    on={name === ALLE ? alle : name === material?.name}
                    onClick={() => setOffen({ ziel, art: name })}
                    className="min-h-9.5 px-3.5 text-[14px]"
                  >
                    {text}
                  </Pille>
                )
              )}
            </div>
            <p className="mt-2.5 text-[14px] text-[#5b605c]">
              {material ? material.text : 'Alle Farben, nach Farbton sortiert. Unter jeder Farbe steht die Lederart.'}
            </p>
          </div>
          {!colors ? (
            <div aria-busy className="grid grid-cols-4 gap-x-2 gap-y-3">
              {Array.from({ length: 12 }, (_, i) => (
                <span key={i} aria-hidden className="m-1.5 aspect-square animate-pulse rounded-full bg-[#efede8]" />
              ))}
            </div>
          ) : material ? (
            <div className="grid grid-cols-4 gap-x-2 gap-y-3">{material.farben.map((farbe) => kreis(farbe, false))}</div>
          ) : (
            familien.map(({ name, farben }) => (
              <div key={name}>
                <span className="mb-2 block text-[14px] font-semibold text-[#3d423f]">{name}</span>
                <div className="grid grid-cols-4 gap-x-2 gap-y-3">{farben.map((farbe) => kreis(farbe, true))}</div>
              </div>
            ))
          )}
        </>
      )}
    </div>
  );
}

function Farbkreis({
  farbe,
  mitMaterial,
  on,
  onClick,
}: {
  farbe: CardColor;
  mitMaterial: boolean;
  on: boolean;
  onClick: () => void;
}) {
  const name = deutsch(farbe);
  // (the narrow label breaks a compound between its words: „Marine-blau“, not „Marinebla-u“)
  const zeile = name.replace(/(\p{Ll})(blau|grau|braun|grün|weiß|bein|holz)$/u, '$1\u00AD$2');
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      title={name}
      className="group flex min-w-0 cursor-pointer flex-col items-center gap-1 text-center"
    >
      <span
        className={cn(
          'relative block w-full rounded-full border-2 p-1 transition-[border-color,transform] duration-200 group-active:scale-95',
          on ? 'border-[#1f2421]' : 'border-transparent group-hover:border-[#d0cdc6]'
        )}
      >
        <Lederstueck
          leder={farbe}
          bild={farbe.image}
          className="block aspect-square size-auto w-full rounded-full transition-transform duration-200 group-hover:scale-[1.04]"
        />
        {on ? (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 grid size-6 place-items-center rounded-full bg-[#1f2421] text-white shadow-[0_2px_6px_rgba(0,0,0,.2)] animate-in fade-in zoom-in-50 duration-200"
          >
            <Check className="size-3.5" strokeWidth={3} />
          </span>
        ) : null}
      </span>
      <span lang="de" className="w-full text-[13.5px] leading-[1.15] hyphens-auto wrap-break-word">
        {mitMaterial ? (
          <>
            <b className="font-medium">{zeile}</b>
            <br />
            <span>{materialVon(farbe.type)}</span>
          </>
        ) : (
          zeile
        )}
      </span>
    </button>
  );
}
