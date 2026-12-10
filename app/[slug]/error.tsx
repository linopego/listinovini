"use client";

/**
 * Se qualcosa va storto (es. database irraggiungibile) il cliente vede un messaggio, non la pagina tecnica.
 * "Riprova" usa retry(): richiede di nuovo i dati al server (reset() ridisegnerebbe soltanto).
 */
export default function VetrinaError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="vetrina" data-mode="dinner">
      <main className="v-wrap v-empty" style={{ minHeight: "100dvh", display: "grid", placeContent: "center" }}>
        <p>La carta non è disponibile in questo momento.</p>
        <button type="button" className="v-link-btn" onClick={() => retry()}>
          Riprova
        </button>
      </main>
    </div>
  );
}
