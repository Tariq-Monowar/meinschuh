import { useEffect, useRef, useState } from 'react';
import { transcribeSpeech } from '@/lib/api';
import { useAssistent, type Nachricht } from './assistentChat';

/**
 * Speaking instead of typing. Where the browser understands speech itself (Chrome, Edge, Safari, Android) it
 * listens: the words show up while the customer speaks and go on a moment after they stop – nothing to wait for,
 * nothing to pay. Elsewhere (Firefox), or where the browser's own service is not there, the microphone records,
 * stops by itself when the customer is done, and the server writes it down (Whisper, then Gemini).
 */

export type Stimme = 'aus' | 'startet' | 'hoert' | 'schreibt';

/** How many bars show the level */
export const BALKEN = 7;

type Erkennung = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean } & ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type Lauf = {
  aus: boolean;
  gesprochen: boolean;
  chunks: Blob[];
  stream?: MediaStream;
  ctx?: AudioContext;
  rec?: MediaRecorder;
  raf?: number;
  erkennung?: Erkennung;
  timer?: number;
  abbruch?: AbortController;
};

const MIME = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'];
/** Silence after speaking that ends the recording, the same where the browser listens, the longest wait for a
 * first word, the longest recording */
const STILLE_MS = 1400;
const PAUSE_MS = 1200;
const WARTEN_MS = 8000;
const LAENGSTENS_MS = 30000;

const NICHTS = 'Ich habe nichts gehört – sprich ruhig etwas lauter oder näher am Gerät.';
const UNKLAR = 'Ich habe dich nicht ganz verstanden – sag es bitte noch einmal.';

/** Only one microphone at a time: a new one ends the one before */
let aktiv: (() => void) | null = null;
/** The browser's own recognition is not there on this device (Siri off, no service): the server writes from now on */
let nurServer = false;
/**
 * The server may write down what was said (Gemini, paid per recording). Off: speaking is the browser's own, free –
 * where the browser cannot listen, the customer writes (the owner's decision, 22.12.2026, to keep AI costs low).
 */
const MIT_SERVER = false;

const browserErkennung = () => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => Erkennung; webkitSpeechRecognition?: new () => Erkennung };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
const aufnahme = () =>
  typeof window !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof window.MediaRecorder !== 'undefined';

/**
 * A language the recognition must be told: only scripts it cannot tell apart by itself (Bengali is heard as Hindi
 * otherwise). Latin languages are found by themselves, and forcing one would spoil the next language.
 */
function sprachhinweis(nachrichten: Nachricht[]) {
  const zuletzt = [...nachrichten].reverse().find(({ rolle }) => rolle === 'kunde')?.text ?? '';
  if (/[\u0980-\u09FF]/.test(zuletzt)) return 'bn';
  if (/[\u0370-\u03FF]/.test(zuletzt)) return 'el';
  const geraet = typeof navigator === 'undefined' ? '' : navigator.language.slice(0, 2).toLowerCase();
  return ['bn', 'el', 'ar', 'fa', 'ur', 'hi', 'ru', 'uk'].includes(geraet) ? geraet : null;
}

/**
 * The language the browser must listen in (it hears one language at a time): the one the customer last wrote in
 * (German, English, Italian – the customers are in Germany), else the device's, else German.
 */
function hoersprache(nachrichten: Nachricht[]) {
  const zuletzt = ` ${[...nachrichten].reverse().find(({ rolle }) => rolle === 'kunde')?.text?.toLowerCase() ?? ''} `;
  const treffer = (woerter: string[]) => woerter.filter((wort) => zuletzt.includes(` ${wort} `)).length;
  const en = treffer(['the', 'and', 'is', 'make', 'it', 'with', 'please', 'i', 'want', 'my', 'color', 'colour', 'shoe', 'leather', 'all', 'to', 'of', 'in', 'black', 'white', 'blue', 'brown']);
  const de = treffer(['der', 'die', 'das', 'und', 'ist', 'bitte', 'ich', 'mach', 'mit', 'schuh', 'leder', 'ganz', 'in', 'schwarz', 'weiß', 'blau', 'braun', 'nicht', 'ein', 'eine']);
  const it = treffer(['il', 'la', 'e', 'di', 'con', 'per', 'scarpa', 'pelle', 'nero', 'bianco', 'blu', 'marrone', 'vorrei', 'tutto', 'una', 'un', 'grazie', 'colore']);
  const best = Math.max(en, de, it);
  if (best >= 2) return best === de ? 'de-DE' : best === en ? 'en-US' : 'it-IT';
  const geraet = typeof navigator === 'undefined' ? '' : navigator.language;
  return geraet || 'de-DE';
}

/** Words of a shoe wish: of several readings of the same words, the one with the most of them is meant */
const SCHUHWORT =
  /\b(laces?|shoelaces?|leather|croc\w*|python|snake|sole|heel|toe|lining|stitch\w*|strap\w*|velcro|suede|nappa|schnürsenkel|senkel|leder|kroko\w*|schlange|sohle|ferse|spitze|futter|naht|nähte|klett\w*|riemen|black|white|brown|grey|gray|blue|red|yellow|green|pink|beige|schwarz|weiß|weiss|braun|grau|blau|rot|gelb|grün|rosa)\b/giu;
function besteLesart(lesarten: ArrayLike<{ transcript: string }>) {
  let beste = lesarten[0]?.transcript ?? '';
  let punkte = (beste.match(SCHUHWORT) ?? []).length;
  for (let i = 1; i < lesarten.length; i++) {
    const text = lesarten[i]?.transcript ?? '';
    const treffer = (text.match(SCHUHWORT) ?? []).length;
    if (treffer > punkte) [beste, punkte] = [text, treffer];
  }
  return beste;
}

function mikrofonFehler(error: unknown) {
  const name = (error as { name?: string })?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return 'Das Mikrofon ist blockiert. Erlaube es oben in der Adressleiste (beim Schloss-Symbol) und tippe dann nochmal.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Ich finde kein Mikrofon an diesem Gerät.';
  if (name === 'NotReadableError') return 'Das Mikrofon wird gerade von einer anderen App benutzt.';
  return 'Das Mikrofon lässt sich gerade nicht starten.';
}

export function useStimme(onText: (text: string) => void) {
  const { nachrichten } = useAssistent();
  const [zustand, setZustand] = useState<Stimme>('aus');
  /** The level, newest bar last (0–1); empty while the browser listens itself (its level is not to be had) */
  const [pegel, setPegel] = useState<number[]>(() => Array(BALKEN).fill(0));
  const [sekunden, setSekunden] = useState(0);
  /** What the browser has understood so far (only where it listens itself) */
  const [zwischen, setZwischen] = useState('');
  const [fehler, setFehler] = useState('');
  const [kann, setKann] = useState(false);
  const lauf = useRef<Lauf | null>(null);
  const weiter = useRef(onText);
  weiter.current = onText;
  const hinweis = useRef<string | null>(null);
  hinweis.current = sprachhinweis(nachrichten);
  const hoeren = useRef('de-DE');
  hoeren.current = hoersprache(nachrichten);

  useEffect(() => setKann((MIT_SERVER && aufnahme()) || Boolean(browserErkennung())), []);
  useEffect(
    () => () => {
      if (lauf.current) beenden(lauf.current, true);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the field goes away
    []
  );
  useEffect(() => {
    if (!fehler) return;
    const timer = window.setTimeout(() => setFehler(''), 7000);
    return () => window.clearTimeout(timer);
  }, [fehler]);

  /** Microphone, sound and timers off; with `verwerfen` the recording is thrown away */
  function beenden(l: Lauf, verwerfen: boolean) {
    if (l.raf) cancelAnimationFrame(l.raf);
    if (l.timer) window.clearTimeout(l.timer);
    if (verwerfen) {
      l.aus = true;
      l.abbruch?.abort();
      if (l.rec) l.rec.onstop = null;
      if (l.erkennung) {
        l.erkennung.onend = null;
        l.erkennung.abort();
      }
    }
    if (l.rec?.state === 'recording') l.rec.stop();
    l.stream?.getTracks().forEach((track) => track.stop());
    void l.ctx?.close().catch(() => undefined);
    l.stream = undefined;
    l.ctx = undefined;
    if (verwerfen) fertig(l);
  }

  function fertig(l: Lauf) {
    if (lauf.current === l) lauf.current = null;
    if (aktiv === abbrechen) aktiv = null;
    setZustand('aus');
    setPegel(Array(BALKEN).fill(0));
    setSekunden(0);
    setZwischen('');
  }

  async function hochladen(l: Lauf) {
    beenden(l, false);
    if (l.aus) return;
    if (!l.gesprochen || !l.chunks.length) {
      setFehler(NICHTS);
      return fertig(l);
    }
    setZustand('schreibt');
    const type = l.rec?.mimeType || l.chunks[0]?.type || 'audio/webm';
    const endung = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
    l.abbruch = new AbortController();
    try {
      const antwort = await transcribeSpeech(new Blob(l.chunks, { type }), `stimme.${endung}`, hinweis.current, l.abbruch.signal);
      if (l.aus) return;
      const text = antwort.data?.text?.trim();
      if (text) weiter.current(text);
      else setFehler(UNKLAR);
    } catch (error) {
      if (l.aus) return;
      const status = (error as { response?: { status?: number } } | null)?.response?.status;
      if (status === 422) setFehler(UNKLAR);
      else if (status === 413) setFehler('Das war mir zu lang – sag es bitte etwas kürzer.');
      else setFehler('Die Spracherkennung ist gerade nicht erreichbar – schreib mir einfach.');
    }
    fertig(l);
  }

  async function aufnehmen(l: Lauf) {
    setZustand('startet');
    // (made in the tap itself: an iPhone only lets sound start from a tap)
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    const ctx = Ctx ? new Ctx() : undefined;
    void ctx?.resume().catch(() => undefined);
    l.ctx = ctx;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch (error) {
      void ctx?.close().catch(() => undefined);
      if (l.aus) return;
      setFehler(mikrofonFehler(error));
      return fertig(l);
    }
    if (l.aus) return stream.getTracks().forEach((track) => track.stop());
    l.stream = stream;

    const mime = MIME.find((typ) => MediaRecorder.isTypeSupported?.(typ));
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
    l.rec = rec;
    rec.ondataavailable = (event) => void (event.data.size && l.chunks.push(event.data));
    rec.onstop = () => void hochladen(l);
    rec.start(250);
    setZustand('hoert');

    if (!ctx) {
      // (no level to be had: the recording ends at the longest length or by a tap)
      l.gesprochen = true;
      l.timer = window.setTimeout(() => rec.state === 'recording' && rec.stop(), LAENGSTENS_MS);
      return;
    }
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const werte = new Float32Array(analyser.fftSize);
    const anfang = performance.now();
    let boden = Number.NaN;
    let spricht = false;
    let lautSeit = 0;
    let stillSeit = 0;
    let zuletzt = anfang;
    let gezeigt = 0;
    const balken: number[] = Array(BALKEN).fill(0);

    const tick = (jetzt: number) => {
      if (l.aus || !l.stream) return;
      if (ctx.state !== 'running') {
        if (jetzt - anfang < 700) {
          l.raf = requestAnimationFrame(tick);
          return;
        }
        // (the browser keeps the sound off: no level to be had, so the recording ends by a tap or at the longest length)
        l.gesprochen = true;
        setPegel([]);
        l.timer = window.setTimeout(() => rec.state === 'recording' && rec.stop(), LAENGSTENS_MS - 700);
        return;
      }
      analyser.getFloatTimeDomainData(werte);
      let summe = 0;
      for (const wert of werte) summe += wert * wert;
      const db = 10 * Math.log10(summe / werte.length + 1e-10);
      // (the room's own noise: follows a quieter room at once, a louder one only slowly, and never while someone speaks)
      if (Number.isNaN(boden)) boden = db;
      else if (!spricht) boden = db < boden ? boden * 0.7 + db * 0.3 : boden * 0.995 + db * 0.005;
      const ueber = db - boden;
      const dt = jetzt - zuletzt;
      zuletzt = jetzt;
      // (quiet is counted all the time; speaking starts after 120 ms clearly over the room, and ends after 350 ms of quiet)
      if (ueber > (spricht ? 4 : 6) && db > -72) stillSeit = 0;
      else stillSeit += dt;
      if (!spricht) {
        lautSeit = ueber > 9 && db > -72 ? lautSeit + dt : 0;
        if (lautSeit > 120) {
          spricht = true;
          l.gesprochen = true;
          stillSeit = 0;
        }
      } else if (stillSeit > 350) spricht = false;
      const dauer = jetzt - anfang;
      if (jetzt - gezeigt > 60) {
        gezeigt = jetzt;
        balken.shift();
        balken.push(Math.max(0.06, Math.min(1, ueber / 32)));
        setPegel([...balken]);
        setSekunden(Math.floor(dauer / 1000));
      }
      if ((l.gesprochen && stillSeit > STILLE_MS) || dauer > LAENGSTENS_MS) {
        if (rec.state === 'recording') rec.stop();
        return;
      }
      if (!l.gesprochen && dauer > WARTEN_MS) {
        setFehler(NICHTS);
        return beenden(l, true);
      }
      l.raf = requestAnimationFrame(tick);
    };
    l.raf = requestAnimationFrame(tick);
  }

  /** The browser's own recognition: the words show while the customer speaks and go on after a short pause */
  function browserHoeren(l: Lauf, Klasse: new () => Erkennung) {
    const erkennung = new Klasse();
    l.erkennung = erkennung;
    erkennung.lang = hinweis.current ?? hoeren.current;
    // (Android repeats the whole text in every result when it listens on: there it stops at the first pause)
    erkennung.continuous = !/android/i.test(navigator.userAgent);
    erkennung.interimResults = true;
    // (several readings of what was heard: the one with the most shoe words wins – „laces“, not „less“)
    erkennung.maxAlternatives = 5;
    let fest = '';
    let letzt = '';
    let wechseln = false;
    const nachStille = () => {
      if (l.timer) window.clearTimeout(l.timer);
      l.timer = window.setTimeout(() => erkennung.stop(), letzt ? PAUSE_MS : WARTEN_MS);
    };
    erkennung.onresult = (event) => {
      let offen = '';
      fest = '';
      for (let i = 0; i < event.results.length; i++) {
        const stueck = event.results[i];
        const text = stueck.isFinal ? besteLesart(stueck) : (stueck[0]?.transcript ?? '');
        if (stueck.isFinal) fest += text;
        else offen += text;
      }
      l.gesprochen = true;
      letzt = `${fest} ${offen}`.replace(/\s+/g, ' ').trim();
      setZwischen(letzt);
      nachStille();
    };
    erkennung.onerror = ({ error }) => {
      if (error === 'not-allowed') setFehler(mikrofonFehler({ name: 'NotAllowedError' }));
      else if (error === 'audio-capture') setFehler(mikrofonFehler({ name: 'NotFoundError' }));
      else if (error === 'no-speech') setFehler(NICHTS);
      else if (error !== 'aborted' && !letzt && MIT_SERVER && aufnahme()) {
        // (the browser's own service is not there – Siri off, offline service, a browser without it: the server
        // writes from now on, and this time already)
        nurServer = true;
        wechseln = true;
      } else if (error !== 'aborted') setFehler('Die Spracherkennung ist gerade nicht erreichbar – schreib mir einfach.');
    };
    erkennung.onend = () => {
      if (l.timer) window.clearTimeout(l.timer);
      if (l.aus) return;
      if (wechseln) {
        l.erkennung = undefined;
        l.gesprochen = false;
        void aufnehmen(l);
        return;
      }
      const text = fest.trim() || letzt;
      if (text) weiter.current(text);
      fertig(l);
    };
    setPegel([]);
    setZustand('hoert');
    nachStille();
    try {
      erkennung.start();
    } catch {
      fertig(l);
    }
  }

  function abbrechen() {
    if (lauf.current) beenden(lauf.current, true);
  }

  const start = () => {
    if (lauf.current) return;
    aktiv?.();
    aktiv = abbrechen;
    setFehler('');
    const l: Lauf = { aus: false, gesprochen: false, chunks: [] };
    lauf.current = l;
    const Klasse = nurServer ? null : browserErkennung();
    if (Klasse) browserHoeren(l, Klasse);
    else if (MIT_SERVER && aufnahme()) void aufnehmen(l);
    else {
      setFehler('Dein Browser kann leider nicht zuhören – schreib mir einfach.');
      fertig(l);
    }
  };

  /** "Done": what was said goes on at once */
  const stop = () => {
    const l = lauf.current;
    if (!l) return;
    if (l.erkennung) return l.erkennung.stop();
    if (l.rec?.state === 'recording') {
      // (a tap counts as having spoken: the customer knows they said something, even if it was quiet)
      l.gesprochen = true;
      l.rec.stop();
    } else beenden(l, true);
  };

  return { kann, zustand, pegel, sekunden, zwischen, fehler, start, stop, abbrechen };
}
