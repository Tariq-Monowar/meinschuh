import { useEffect, useRef, useState } from 'react';
import type { Laufsohle, Sohlengruppe, useLaufsohlen } from '@/lib/sohlen';
import { cn } from '@/lib/utils';
import { anStelle } from './ansichten';
import { Check, X } from 'lucide-react';
import { KLEINTITEL, KNOPF_HELL, Lupe, Pille, Pillen, Punkt, Textknopf } from './bausteine';
import { TECHNIKER, type EntwurfSteuerung } from './entwurf';
import { GRUPPEN, gewaehlteSohle, sohlenAngaben, sohlenHex, sohlenTexte, sohlenfarbe } from './laufsohlen';

/** Step 4: the tread. */
export default function SchrittLaufsohle({
  steuerung: { stand, aendern },
  sohlen: { list, failed, retry },
}: {
  steuerung: EntwurfSteuerung;
  sohlen: ReturnType<typeof useLaufsohlen>;
}) {
  const { sohle, sohlenfarbe: farbe } = stand.jetzt;
  const [gross, setGross] = useState<Laufsohle | null>(null);
  // (a group looked at, until another sole is chosen: then the one that sole is in)
  const [offen, setOffen] = useState<{ gruppe: Sohlengruppe; bei: string | null } | null>(null);
  const gruppe = offen?.bei === sohle && offen ? offen.gruppe : (gewaehlteSohle(stand.jetzt, list)?.gruppe ?? 'platte');
  const gruppen = GRUPPEN.filter((eine) => !list || list.some((eintrag) => eintrag.gruppe === eine.gruppe));

  const waehlen = ({ item }: Laufsohle) => {
    const farben: string[] = item.colors;
    aendern({ sohle: String(item.id), sohlenfarbe: farben.includes(farbe) ? farbe : (farben[0] ?? '') });
  };

  return (
    <div {...anStelle(gruppe === 'absatz' ? 'absatzsohle' : 'laufsohle')}>
      {failed ? null : (
        <div className="mb-3.5">
          <div role="group" aria-label="Art der Laufsohle" className="grid auto-cols-fr grid-flow-col gap-1 rounded-full bg-[#efede8] p-1">
            {gruppen.map((eine) => (
              <button
                key={eine.gruppe}
                type="button"
                aria-pressed={eine.gruppe === gruppe}
                onClick={() => setOffen({ gruppe: eine.gruppe, bei: sohle })}
                className={cn(
                  'min-h-11 cursor-pointer rounded-full px-1 text-[14px] font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-200',
                  eine.gruppe === gruppe
                    ? 'bg-white text-[#1f2421] shadow-[0_1px_4px_rgba(0,0,0,.12)]'
                    : 'text-[#5b605c] hover:text-[#1f2421]'
                )}
              >
                {eine.titel}
              </button>
            ))}
          </div>
          <p className="mt-2.5 px-1 text-[15px] text-[#5b605c]">{GRUPPEN.find((eine) => eine.gruppe === gruppe)!.text}</p>
        </div>
      )}
      {failed ? (
        <p className="text-[15px] text-[#5b605c]">
          Die Laufsohlen konnten nicht geladen werden.{' '}
          <Textknopf className="underline" onClick={retry}>
            Erneut laden
          </Textknopf>
        </p>
      ) : (
        <div className="flex flex-col gap-2.5" aria-busy={!list}>
          {list
            ? list.filter((eintrag) => eintrag.gruppe === gruppe).map((eintrag) => (
                <Karte
                  key={eintrag.item.id}
                  sohle={eintrag}
                  on={String(eintrag.item.id) === sohle}
                  farbe={farbe}
                  onWahl={() => waehlen(eintrag)}
                  onFarbe={(neu) => aendern({ sohlenfarbe: neu })}
                  onGross={() => setGross(eintrag)}
                />
              ))
            : Array.from({ length: 4 }, (_, i) => <span key={i} className="h-29.5 animate-pulse rounded-[20px] bg-[#f3f1ec]" />)}
        </div>
      )}
      <button
        type="button"
        aria-pressed={sohle === TECHNIKER}
        onClick={() => aendern({ sohle: TECHNIKER, sohlenfarbe: '' })}
        className={cn(
          'mt-3 flex min-h-13 w-full cursor-pointer items-center justify-center gap-2 rounded-full border text-[15.5px] transition-colors',
          sohle === TECHNIKER
            ? 'border-[#1f2421] bg-[#1f2421] text-white'
            : 'border-[#dcd8d0] bg-white text-[#1f2421] hover:border-[#1f2421]'
        )}
      >
        {sohle === TECHNIKER ? <Check aria-hidden className="size-4.5" strokeWidth={2.5} /> : null}
        Weiß ich nicht – mein Techniker soll wählen
      </button>
      {sohle === TECHNIKER ? (
        <p role="status" className="mt-2 text-center text-[15px] text-[#3d423f]">
          Gut, dein Techniker wählt die passende Sohle.
        </p>
      ) : null}
      {gross ? <Profil sohle={gross} onZu={() => setGross(null)} /> : null}
    </div>
  );
}

function Karte({
  sohle,
  on,
  farbe,
  onWahl,
  onFarbe,
  onGross,
}: {
  sohle: Laufsohle;
  on: boolean;
  farbe: string;
  onWahl: () => void;
  onFarbe: (farbe: string) => void;
  onGross: () => void;
}) {
  const { item } = sohle;
  const { kurz, text, tags } = sohlenTexte(sohle);
  const farben: string[] = item.colors;
  // (a photo gone from storage shows the empty field, not a broken picture)
  const [bildFehlt, setBildFehlt] = useState(false);
  return (
    <div
      className={cn(
        'overflow-hidden rounded-[20px] border bg-white transition-[border-color,box-shadow] duration-200',
        on
          ? 'border-[#1f2421] shadow-[0_0_0_1px_#1f2421,0_10px_26px_rgba(31,36,33,.08)]'
          : 'border-[#ebe8e2] hover:border-[#bdbab3] hover:shadow-[0_6px_16px_rgba(31,36,33,.06)]'
      )}
    >
      <button
        type="button"
        aria-pressed={on}
        onClick={onWahl}
        className="flex w-full cursor-pointer items-center gap-3.5 p-2.5 text-left"
      >
        <span className="grid size-23 flex-none grid-cols-1 grid-rows-1 place-items-center overflow-hidden rounded-[14px] border border-[#efece6] bg-white">
          {item.image && !bildFehlt ? (
            <img
              src={item.image}
              alt={`Laufsohle ${item.name}`}
              loading="lazy"
              onError={() => setBildFehlt(true)}
              className={cn('size-full', sohle.gruppe === 'platte' ? 'object-cover' : 'object-contain p-1')}
            />
          ) : (
            <span className="p-1.5 text-center text-[12px] text-[#8a8e8a]">Foto folgt</span>
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className={KLEINTITEL}>{item.brand}</span>
          <b className="text-[17px] font-semibold">{item.name}</b>
          <span className="text-[15px] text-[#5b605c]">{kurz}</span>
          <span className="mt-0.5 flex gap-1" aria-hidden>
            {farben.map((name) => (
              <Punkt key={name} farbe={sohlenHex(sohle, name)} className="size-3.25" />
            ))}
          </span>
        </span>
      </button>
      {on ? (
        <div className="flex flex-col gap-3.5 px-3.5 pb-4 animate-in fade-in slide-in-from-top-1 duration-200">
          <div className="grid grid-cols-3 gap-x-3 rounded-2xl bg-[#f6f4f0] px-3.5">
            {sohlenAngaben(sohle).map(({ name, wert }) => (
              <div key={name} className="py-2.5">
                <span className={KLEINTITEL}>{name}</span>
                <br />
                <b className="font-semibold">{wert}</b>
              </div>
            ))}
          </div>
          {item.image && !bildFehlt ? (
            <button type="button" onClick={onGross} className={cn(KNOPF_HELL, 'w-full border-[#1f2421]')}>
              <Lupe />
              Profil groß ansehen
            </button>
          ) : text ? (
            // (no photo, no large view: only then the text is here)
            <p className="text-[15px]">{text}</p>
          ) : null}
          {tags.length ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={cn(KLEINTITEL, 'mr-1')}>Empfohlen für</span>
              {tags.map((tag) => (
                <span key={tag} className="rounded-full bg-[#f1efea] px-3 py-1 text-[13.5px]">
                  {tag}
                </span>
              ))}
            </div>
          ) : null}
          {farben.length ? (
            <div>
              <span className={cn(KLEINTITEL, 'mb-2 block')}>Farbe der Laufsohle</span>
              <Pillen>
                {farben.map((name) => (
                  <Pille key={name} on={name === farbe} onClick={() => onFarbe(name)}>
                    <Punkt farbe={sohlenHex(sohle, name)} />
                    {sohlenfarbe(name)}
                  </Pille>
                ))}
              </Pillen>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** The tread's photo at full size; the browser's own dialog keeps the focus inside and closes with Escape. */
function Profil({ sohle, onZu }: { sohle: Laufsohle; onZu: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const { text, kurz } = sohlenTexte(sohle);
  return (
    <dialog
      ref={dialog}
      aria-label="Profil der Laufsohle"
      onClose={onZu}
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current.close();
      }}
      className="m-auto w-[min(620px,calc(100%-40px))] max-w-none rounded-[28px] bg-white p-0 text-[#1f2421] shadow-[0_24px_60px_rgba(0,0,0,.2)] backdrop:bg-[rgba(31,36,33,.45)] backdrop:backdrop-blur-sm animate-in fade-in zoom-in-95 duration-200"
    >
      <div className="flex flex-col gap-3.5 p-6">
        <div className="flex items-center justify-between gap-2.5">
          <b className="text-[19px] font-semibold">{sohle.item.name}</b>
          <button
            type="button"
            aria-label="Schließen"
            onClick={() => dialog.current?.close()}
            className="grid size-10 cursor-pointer place-items-center rounded-full text-[#5b605c] transition-colors hover:bg-black/[.05] hover:text-[#1f2421]"
          >
            <X className="size-5" strokeWidth={1.8} />
          </button>
        </div>
        <img
          src={sohle.item.image}
          alt="Profil der Laufsohle"
          className="aspect-square max-h-[65vh] w-full rounded-[20px] border border-[#efece6] bg-white object-contain p-2"
        />
        <p className="text-[15px] text-[#3d423f]">{text || kurz}</p>
      </div>
    </dialog>
  );
}
