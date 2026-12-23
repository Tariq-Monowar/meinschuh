import { useEffect } from 'react';

/** The tab's title. (The app's own title follows the address and is set in the same moment: a tick later, then.) */
export function useSeitentitel(titel: string | undefined) {
  useEffect(() => {
    if (!titel) return;
    const timer = window.setTimeout(() => (document.title = titel), 0);
    return () => window.clearTimeout(timer);
  }, [titel]);
}
