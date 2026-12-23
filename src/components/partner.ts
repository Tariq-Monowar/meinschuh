import { useSyncExternalStore } from 'react';
import { kundenSitzung } from '@/lib/zugang';

const beiZugang = (neu: () => void) => {
  window.addEventListener('kunden-zugang-da', neu);
  return () => window.removeEventListener('kunden-zugang-da', neu);
};
/** (one text: the store compares by value) */
const ausSitzung = () => {
  const partner = kundenSitzung()?.partner;
  return `${partner?.name ?? ''}|${partner?.location ?? ''}`;
};

/** „Hauptstraße 5, 39031 Bruneck“ → „Bruneck“ */
const ortAus = (adresse: string) =>
  adresse
    .split(',')
    .pop()
    ?.replace(/^\s*(?:[A-Z]{1,2}-)?\d{4,5}\s+/, '')
    .trim() ?? '';

/** The business whose name stands over the page: it came with the customer's link. */
export function usePartner(): { name: string; ort: string } {
  const [name, ort] = useSyncExternalStore(beiZugang, ausSitzung, () => '|').split('|');
  return { name: name.trim() || 'Dein Fachgeschäft', ort: ortAus(ort) };
}
