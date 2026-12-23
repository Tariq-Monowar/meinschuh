import type { ReactNode } from 'react';
import { LACE_COLORS } from '@/lib/leder';
import type { CardColor } from '@/lib/farbkarte';
import { anStelle, type Stelle } from './ansichten';
import { Pille, Pillen, Punkt, Schalter, Textknopf } from './bausteine';
import { KLETT, NAEHTE, TECHNIKER, type EntwurfSteuerung } from './entwurf';
import { deutsch } from './farben';
import { futterArt, futterWahl } from './futter';
import type { Modell } from './modelle';
import type { Farbkarte } from './SchrittLeder';

export const RIEMEN = ['Normal umgelegt', 'Mit Umlenkschlaufe'];
export const ANZAHL = ['1', '2', '3'];
export const BREITE = ['20 mm', '25 mm', '30 mm', '40 mm'];

/** Step 2: laces or straps, seams and lining. */
export default function SchrittDetails({
  modell,
  steuerung: { stand, aendern },
  futterkarte,
}: {
  modell: Modell;
  steuerung: EntwurfSteuerung;
  futterkarte: Farbkarte;
}) {
  const { senkel, klett, naht, futter } = stand.jetzt;
  const original = modell.varianten[0];
  const farben = futterkarte.colors;
  const gewaehlt = futterWahl(modell, stand.jetzt, farben);
  const arten = [...new Set(farben?.map(({ category }) => category))];
  const nehmen = ({ type, name, hex }: CardColor) => aendern({ futter: { type, name, hex } });

  return (
    <>
      {original.senkel ? (
        <Abschnitt
          stelle="senkel"
          titel="Schnürsenkel"
          techniker={senkel === TECHNIKER}
          onTechniker={(on) => aendern({ senkel: on ? TECHNIKER : original.senkel })}
        >
          <Pillen>
            {LACE_COLORS.map(({ id, label, hex }) => (
              <Pille key={id} on={senkel === id} onClick={() => aendern({ senkel: id })}>
                <Punkt farbe={hex} />
                {label}
              </Pille>
            ))}
          </Pillen>
        </Abschnitt>
      ) : null}

      {modell.klett ? (
        <Abschnitt
          stelle="klett"
          titel="Klettverschluss"
          techniker={klett === TECHNIKER}
          onTechniker={(on) => aendern({ klett: on ? TECHNIKER : KLETT })}
        >
          {klett === TECHNIKER ? null : (
            <>
              <Pillen>
                <Pille on={klett.wieImBild} onClick={() => aendern({ klett: { ...klett, wieImBild: true } })}>
                  Wie im Bild · empfohlen
                </Pille>
                <Pille on={!klett.wieImBild} onClick={() => aendern({ klett: { ...klett, wieImBild: false } })}>
                  Individuell
                </Pille>
              </Pillen>
              {klett.wieImBild ? null : (
                <>
                  <Zeile
                    titel="Wie wird der Riemen geschlossen?"
                    optionen={RIEMEN}
                    wert={klett.art}
                    onWahl={(art) => aendern({ klett: { ...klett, art } })}
                  />
                  <Zeile
                    titel="Anzahl Klettstreifen"
                    optionen={ANZAHL}
                    wert={klett.anzahl}
                    onWahl={(anzahl) => aendern({ klett: { ...klett, anzahl } })}
                  />
                  <Zeile
                    titel="Breite der Streifen"
                    optionen={BREITE}
                    wert={klett.breite}
                    onWahl={(breite) => aendern({ klett: { ...klett, breite } })}
                  />
                </>
              )}
              <Randnotiz>
                {klett.wieImBild
                  ? 'Riemen, Anzahl und Breite der Klettstreifen wie beim Modell. Nur ändern, wenn du etwas anderes möchtest.'
                  : 'Mit Umlenkschlaufe läuft der Riemen durch eine Schlaufe zurück und lässt sich leichter fest anziehen. Normal umgelegt ist schlichter.'}
              </Randnotiz>
            </>
          )}
        </Abschnitt>
      ) : null}

      <Abschnitt
        stelle="naht"
        titel="Nähte"
        techniker={naht === TECHNIKER}
        onTechniker={(on) => aendern({ naht: on ? TECHNIKER : NAEHTE[0] })}
      >
        <Pillen>
          {NAEHTE.map((name, i) => (
            <Pille key={name} on={naht === name} onClick={() => aendern({ naht: name })}>
              {name}
              {i === 0 ? ' (empfohlen)' : ''}
            </Pille>
          ))}
        </Pillen>
      </Abschnitt>

      <Abschnitt
        stelle="futter"
        titel="Innenfutter"
        techniker={futter === TECHNIKER}
        onTechniker={(on) => aendern({ futter: on ? TECHNIKER : null })}
      >
        {futterkarte.failed ? (
          <p className="text-[15px] text-[#5b605c]">
            Die Futterfarben konnten nicht geladen werden.{' '}
            <Textknopf className="underline" onClick={futterkarte.retry}>
              Erneut laden
            </Textknopf>
          </p>
        ) : null}
        {gewaehlt && farben ? (
          <>
            <div>
              <Zeilentitel>Material</Zeilentitel>
              <Pillen>
                {arten.map((kategorie) => (
                  <Pille
                    key={kategorie}
                    on={gewaehlt.category === kategorie}
                    onClick={() => {
                      const erste = farben.find(({ category }) => category === kategorie);
                      if (erste && gewaehlt.category !== kategorie) nehmen(erste);
                    }}
                  >
                    {futterArt(kategorie).name}
                  </Pille>
                ))}
              </Pillen>
            </div>
            <div>
              <Zeilentitel>Farbe</Zeilentitel>
              <Pillen>
                {farben
                  .filter(({ category }) => category === gewaehlt.category)
                  .map((farbe) => (
                    <Pille key={farbe.id} on={farbe.id === gewaehlt.id} onClick={() => nehmen(farbe)}>
                      <Punkt farbe={farbe.hex} />
                      {deutsch(farbe)}
                    </Pille>
                  ))}
              </Pillen>
            </div>
          </>
        ) : null}
        <Randnotiz>
          {gewaehlt ? `${futterArt(gewaehlt.category).text} ` : ''}Achtung: Material und Farbe können sich noch ändern, je
          nachdem was dein Techniker für deinen Fuß empfiehlt. Er spricht das mit dir ab.
        </Randnotiz>
      </Abschnitt>
    </>
  );
}

function Abschnitt({
  stelle,
  titel,
  techniker,
  onTechniker,
  children,
}: {
  stelle: Stelle;
  titel: string;
  techniker: boolean;
  onTechniker: (on: boolean) => void;
  children: ReactNode;
}) {
  return (
    <section {...anStelle(stelle)} className="flex flex-col gap-3.5 rounded-[22px] border border-[#ece9e3] bg-white p-4.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="text-[17.5px] font-semibold">{titel}</h2>
        <Schalter an={techniker} onWechsel={onTechniker}>
          Techniker wählt
        </Schalter>
      </div>
      {techniker ? (
        <p className="rounded-2xl bg-[#f4f2ee] px-4 py-3 text-[15px] text-[#3d423f] animate-in fade-in duration-200">
          Gut – dein Techniker wählt das passend für dich aus.
        </p>
      ) : (
        children
      )}
    </section>
  );
}

const Zeilentitel = ({ children }: { children: ReactNode }) => (
  <span className="mb-2 block text-[14px] text-[#6b706c]">{children}</span>
);

const Randnotiz = ({ children }: { children: ReactNode }) => (
  <p className="rounded-2xl bg-[#f6f4f0] px-3.5 py-2.5 text-[14px] leading-snug text-[#4b504c]">{children}</p>
);

function Zeile({
  titel,
  optionen,
  wert,
  onWahl,
}: {
  titel: string;
  optionen: string[];
  wert: string;
  onWahl: (wert: string) => void;
}) {
  return (
    <div>
      <Zeilentitel>{titel}</Zeilentitel>
      <Pillen>
        {optionen.map((option) => (
          <Pille key={option} on={option === wert} onClick={() => onWahl(option)}>
            {option}
          </Pille>
        ))}
      </Pillen>
    </div>
  );
}
