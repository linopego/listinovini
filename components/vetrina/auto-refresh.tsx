"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect } from "react";

const MAX_DELAY = 6 * 60 * 60 * 1000; // oltre, si ricontrolla comunque
const POLL_MS = 5 * 60 * 1000; // modifiche fatte a mano dal retro (es. listino forzato)
const PROBE_URL = "/logo-gelsi.svg"; // file statico servito dalla CDN: non scomoda il server

/** true se la rete risponde davvero (navigator.onLine da solo non basta: dice "sì" anche col Wi-Fi senza internet). */
async function isOnline(): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    const r = await fetch(PROBE_URL, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(4000) });
    return r.ok;
  } catch {
    return false;
  }
}

/**
 * Tiene aggiornato il listino aperto:
 * - all'istante del prossimo cambiamento previsto (cambio modalità, inizio/fine promo);
 * - ogni volta che la pagina torna in primo piano;
 * - ogni 5 minuti mentre è visibile.
 * Il ritardo è calcolato sull'orologio del server (nextChangeAt − serverNow), così un
 * telefono con l'ora sbagliata non anticipa né ritarda il cambio.
 *
 * Senza rete non si aggiorna: se la richiesta fallisce, Next.js ripiega su un caricamento
 * completo della pagina e il cliente si ritroverebbe la pagina d'errore del browser al posto
 * della carta. Prima si controlla la rete con una richiesta minima a un file statico;
 * se manca, la carta resta com'è e si aggiorna appena la rete torna.
 */
export function AutoRefresh({ nextChangeAt, serverNow }: { nextChangeAt: string | null; serverNow: string }) {
  const router = useRouter();

  useEffect(() => {
    let missed = false;
    let checking = false;
    const refresh = async () => {
      if (checking) return;
      checking = true;
      const ok = await isOnline();
      checking = false;
      missed = !ok;
      if (ok) startTransition(() => router.refresh());
    };
    const onOnline = () => {
      if (missed) void refresh();
    };
    const loadedAt = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;

    if (nextChangeAt) {
      const delay = Date.parse(nextChangeAt) - Date.parse(serverNow) + 400;
      timer = setTimeout(() => void refresh(), Math.min(Math.max(delay, 1000), MAX_DELAY));
    }

    const onVisible = () => {
      // Ignora il ritorno immediato (es. chiusura di un menu di sistema).
      if (document.visibilityState === "visible" && Date.now() - loadedAt > 2000) void refresh();
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) void refresh(); // pagina ripresa dalla cache "indietro/avanti"
    };
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("online", onOnline);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("online", onOnline);
    };
  }, [nextChangeAt, serverNow, router]);

  return null;
}
