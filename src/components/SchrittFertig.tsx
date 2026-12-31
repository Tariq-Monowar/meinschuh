import type { Laufsohle } from '@/lib/sohlen';
import { laceColor } from '@/lib/leder';
import type { CardColor } from '@/lib/farbkarte';
import { Lederstueck, Punkt, Ueberschrift } from './bausteine';
import { TECHNIKER, type Entwurf, type EntwurfSteuerung, type Ledergruppe } from './entwurf';
import { bodenHex, bodenName, lederName } from './farben';
import { rahmenName } from './rahmen';
import { futterName, futterWahl } from './futter';
import { gewaehlteSohle, sohlenHex, sohlenfarbe } from './laufsohlen';
import type { Modell } from './modelle';

const WAEHLT_TECHNIKER = 'Techniker entscheidet';
const FELD =
  'w-full rounded-[18px] border border-[#dcd8d0] bg-white px-4.5 outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-[#8a8e8a] focus:border-[#1f2421] focus:shadow-[0_0_0_4px_rgba(31,36,33,.06)]';

function detailText(modell: Modell, entwurf: Entwurf, futterfarben: CardColor[] | null) {
  const { senkel, klett, naht, futter } = entwurf;
  const gewaehlt = futterWahl(modell, entwurf, futterfarben);
  return [
    modell.klett &&
      `Klett ${klett === TECHNIKER ? WAEHLT_TECHNIKER : klett.wieImBild ? 'wie im Bild' : `${klett.art}, ${klett.anzahl} × ${klett.breite}`}`,
    modell.varianten[0].senkel &&
      `Senkel ${senkel === TECHNIKER ? WAEHLT_TECHNIKER : (laceColor(senkel)?.label ?? 'wie im Bild')}`,
    `Nähte ${naht === TECHNIKER ? WAEHLT_TECHNIKER : naht}`,
    (futter === TECHNIKER || gewaehlt) && `Futter ${gewaehlt ? futterName(gewaehlt) : WAEHLT_TECHNIKER}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Step 5: everything once more, the customer's name and wishes. */
export default function SchrittFertig({
  modell,
  gruppen,
  steuerung: { stand, setzen, schritt },
  futterfarben,
  sohlen,
}: {
  modell: Modell;
  gruppen: Ledergruppe[];
  steuerung: EntwurfSteuerung;
  futterfarben: CardColor[] | null;
  sohlen: Laufsohle[] | null;
}) {
  const { jetzt } = stand;
  const sohle = gewaehlteSohle(jetzt, sohlen);
  const zeilen = [
    ...gruppen.map(({ name, leder, teile }) => ({
      titel: `${name}: ${lederName(leder)}`,
      text: teile.map(({ label }) => label).join(', '),
      punkt: <Lederstueck leder={leder} className="size-4.5 rounded-full" />,
      schritt: 0,
    })),
    { titel: 'Details', text: detailText(modell, jetzt, futterfarben), punkt: null, schritt: 1 },
    {
      titel: 'Boden',
      text: `Rahmen ${rahmenName(jetzt.boden.rahmen)}, Zwischensohle ${bodenName(jetzt.boden.zwischensohle)}, ${sohle?.gruppe === 'absatz' ? 'Absatz von der Laufsohle' : modell.drei?.stage.heelOnePiece ? 'Absatz im selben Stück' : `Absatzkeil ${bodenName(jetzt.boden.absatzkeil)}`}`,
      punkt: <Punkt farbe={bodenHex(jetzt.boden.zwischensohle)} />,
      schritt: 2,
    },
    {
      titel: 'Laufsohle',
      text:
        jetzt.sohle === TECHNIKER
          ? 'Wählt der Techniker'
          : sohle
            ? [sohle.item.name, sohlenfarbe(jetzt.sohlenfarbe)].filter(Boolean).join(', ')
            : 'Noch nicht gewählt',
      punkt: sohle ? <Punkt farbe={sohlenHex(sohle, jetzt.sohlenfarbe)} /> : null,
      schritt: 3,
    },
  ];

  return (
    <>
      <div>
        <Ueberschrift>Dein Entwurf</Ueberschrift>
        <div className="flex flex-col overflow-hidden rounded-[22px] border border-[#ece9e3]">
          {zeilen.map((zeile) => (
            <div key={zeile.titel} className="flex items-center gap-3 border-b border-[#f1eee9] px-4 py-3 last:border-b-0">
              {zeile.punkt}
              <span className="min-w-0 flex-1 leading-snug">
                <b className="font-semibold">{zeile.titel}</b>
                <br />
                <span className="text-[14px] text-[#5b605c]">{zeile.text}</span>
              </span>
              <button
                type="button"
                aria-label={`${zeile.titel} ändern`}
                onClick={() => schritt(zeile.schritt)}
                className="min-h-9 flex-none cursor-pointer rounded-full border border-[#dcd8d0] px-3.5 text-[14px] transition-colors hover:border-[#1f2421]"
              >
                Ändern
              </button>
            </div>
          ))}
        </div>
      </div>
      <div>
        <label htmlFor="kunde-name" className="mb-2.5 block text-[17px] font-semibold">
          Für wen ist der Schuh?
        </label>
        <input
          id="kunde-name"
          value={stand.name}
          onChange={(event) => setzen({ name: event.target.value })}
          placeholder="Vor- und Nachname"
          autoComplete="name"
          className={`${FELD} min-h-13.5 text-[17px]`}
        />
      </div>
      <div>
        <label htmlFor="kunde-wunsch" className="mb-1 block text-[17px] font-semibold">
          Deine Wünsche an den Techniker <span className="font-normal text-[#6b706c]">(freiwillig)</span>
        </label>
        <p className="mb-2.5 text-[14px] text-[#5b605c]">
          Was du hier nicht auswählen konntest, schreib es einfach dazu. Zum Beispiel: Reißverschluss gewünscht, Klett
          statt Schnürung, besonders weiche Polsterung.
        </p>
        <textarea
          id="kunde-wunsch"
          rows={4}
          value={stand.wunsch}
          onChange={(event) => setzen({ wunsch: event.target.value })}
          placeholder="Deine Wünsche, Fragen oder Hinweise"
          className={`${FELD} block resize-y py-3 text-[16px]`}
        />
      </div>
      <p className="rounded-2xl bg-[#f6f4f0] px-4 py-3 text-[14px] leading-snug text-[#4b504c]">
        Danach geht der Entwurf an deinen Techniker. Er nimmt Maße und Aufbau auf und bespricht den Preis mit dir.
      </p>
    </>
  );
}
