"use client";

/** Ultima rete di sicurezza: un errore nel layout principale. Deve avere i suoi <html> e <body>. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="it">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#fafaf9", color: "#1c1917" }}>
        <title>Carta Vini</title>
        <main style={{ minHeight: "100dvh", display: "grid", placeContent: "center", gap: 16, padding: 24, textAlign: "center" }}>
          <p style={{ fontSize: 18, margin: 0 }}>La pagina non è disponibile in questo momento.</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ height: 44, padding: "0 20px", border: 0, borderRadius: 8, background: "#1c1917", color: "#fff", fontSize: 16 }}
          >
            Riprova
          </button>
        </main>
      </body>
    </html>
  );
}
