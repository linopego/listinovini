"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect } from "react";

const MAX_DELAY = 6 * 60 * 60 * 1000; // oltre, si ricontrolla comunque
const POLL_MS = 5 * 60 * 1000; // modifiche fatte a mano dal retro (es. listino forzato)

/**
 * Tiene aggiornato il listino aperto:
 * - all'istante del prossimo cambiamento previsto (cambio modalità, inizio/fine promo);
 * - ogni volta che la pagina torna in primo piano;
 * - ogni 5 minuti mentre è visibile.
 * Il ritardo è calcolato sull'orologio del server (nextChangeAt − serverNow), così un
 * telefono con l'ora sbagliata non anticipa né ritarda il cambio.
 */
export function AutoRefresh({ nextChangeAt, serverNow }: { nextChangeAt: string | null; serverNow: string }) {
  const router = useRouter();

  useEffect(() => {
    const refresh = () => startTransition(() => router.refresh());
    const loadedAt = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;

    if (nextChangeAt) {
      const delay = Date.parse(nextChangeAt) - Date.parse(serverNow) + 400;
      timer = setTimeout(refresh, Math.min(Math.max(delay, 1000), MAX_DELAY));
    }

    const onVisible = () => {
      // Ignora il ritorno immediato (es. chiusura di un menu di sistema).
      if (document.visibilityState === "visible" && Date.now() - loadedAt > 2000) refresh();
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) refresh(); // pagina ripresa dalla cache "indietro/avanti"
    };
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, POLL_MS);

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [nextChangeAt, serverNow, router]);

  return null;
}
