import { useEffect } from 'react';
import type { Socket } from 'socket.io-client';
import { kundenSitzung } from '@/lib/zugang';

/** (the partner's preview is no visit) */
const kunde = () => {
  const sitzung = kundenSitzung();
  return sitzung && !sitzung.preview ? sitzung : null;
};

/**
 * A customer's visit, for the partner's admin statistics: one socket.io connection while the page is open and
 * visible. Socket.IO notices by itself when the tab is closed or the network is gone; a hidden tab closes the
 * connection, a visible one opens it again (a new visit). No heartbeat of our own, no request to the API.
 */
export function useKundenBesuch() {
  useEffect(() => {
    let socket: Socket | null = null;
    let weg = false;

    const verbinden = async () => {
      if (!kunde() || document.visibilityState !== 'visible') return;
      // (its own file, loaded after the page)
      const { io } = await import('socket.io-client');
      if (weg || !kunde() || document.visibilityState !== 'visible') return;
      if (!socket) {
        socket = io(import.meta.env.VITE_API_ENDPOINT, {
          path: '/socket.io',
          transports: ['websocket', 'polling'],
          autoConnect: false,
          // (read on every (re)connect: a new 7-day access is used at once)
          auth: (cb) => cb({ token: kunde()?.session }),
        });
        socket.on('connect', () => socket?.emit('join-customer-page'));
      }
      if (!socket.connected) socket.connect();
    };
    const trennen = () => socket?.disconnect();
    const sichtbar = () => void (document.visibilityState === 'visible' ? verbinden() : trennen());

    void verbinden();
    window.addEventListener('kunden-zugang-da', verbinden);
    window.addEventListener('kunden-zugang-aus', trennen);
    document.addEventListener('visibilitychange', sichtbar);
    return () => {
      weg = true;
      window.removeEventListener('kunden-zugang-da', verbinden);
      window.removeEventListener('kunden-zugang-aus', trennen);
      document.removeEventListener('visibilitychange', sichtbar);
      socket?.disconnect();
      socket = null;
    };
  }, []);
}
