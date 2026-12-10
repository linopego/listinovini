"use client";

/** Se qualcosa va storto (es. database irraggiungibile) il cliente vede un messaggio, non la pagina tecnica. */
export default function VetrinaError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="vetrina" data-mode="dinner">
      <main className="v-wrap v-empty" style={{ minHeight: "100dvh", display: "grid", placeContent: "center" }}>
        <p>La carta non è disponibile in questo momento.</p>
        <button type="button" className="v-link-btn" onClick={() => reset()}>
          Riprova
        </button>
      </main>
    </div>
  );
}
