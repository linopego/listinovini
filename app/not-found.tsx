import Link from "next/link";

/** Indirizzo inesistente (es. un link sbagliato): niente pagina tecnica in inglese. */
export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-content-center gap-4 bg-stone-50 px-6 text-center text-stone-900">
      <p className="text-lg font-medium">Questa pagina non esiste.</p>
      <Link href="/" className="inline-flex h-11 items-center justify-center rounded-lg bg-stone-900 px-5 font-medium text-white">
        Vai alla carta dei vini
      </Link>
    </main>
  );
}
