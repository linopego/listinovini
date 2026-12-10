"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * Errore imprevisto in una pagina del retro (es. database irraggiungibile): la barra in alto resta,
 * qui un messaggio e "Riprova", che richiede di nuovo i dati al server.
 */
export default function RetroError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="mt-10 rounded-xl border border-stone-200 bg-white px-4 py-8 text-center">
      <p className="text-base font-medium text-stone-900">Qualcosa non ha funzionato.</p>
      <p className="mt-1 text-sm text-stone-600">Controlla la connessione e riprova. Le modifiche già confermate sono salvate.</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={() => retry()} className="inline-flex h-11 items-center rounded-lg bg-stone-900 px-5 font-medium text-white">
          Riprova
        </button>
        <Link href="/admin" className="inline-flex h-11 items-center rounded-lg border border-stone-300 bg-white px-4 font-medium text-stone-900">
          Magazzino
        </Link>
      </div>
    </div>
  );
}
