import Link from "next/link";

/** Vino o promo non trovati (eliminati da un altro telefono, link vecchio…). */
export default function RetroNotFound() {
  return (
    <div className="mt-10 rounded-xl border border-dashed border-stone-300 bg-white px-4 py-8 text-center">
      <p className="text-base font-medium text-stone-900">Non trovato: forse è stato eliminato.</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Link href="/admin" className="inline-flex h-11 items-center rounded-lg bg-stone-900 px-4 font-medium text-white">
          Magazzino
        </Link>
        <Link href="/admin/listino" className="inline-flex h-11 items-center rounded-lg border border-stone-300 bg-white px-4 font-medium text-stone-900">
          Listino
        </Link>
      </div>
    </div>
  );
}
