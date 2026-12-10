/** Segnaposto mentre arrivano le giacenze: la navigazione tra Magazzino e Conta resta istantanea. */
export function ListSkeleton() {
  return (
    <div className="animate-pulse pt-3" aria-busy="true" aria-label="Caricamento">
      <div className="h-12 rounded-lg bg-stone-200" />
      <div className="mt-2 flex gap-1.5">
        {[16, 20, 16, 14].map((w, i) => (
          <div key={i} className="h-11 rounded-full bg-stone-200" style={{ width: `${w * 4}px` }} />
        ))}
      </div>
      <div className="mt-6 space-y-px overflow-hidden rounded-xl border border-stone-200 bg-white">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex h-[72px] items-center gap-3 px-3">
            <div className="flex-1 space-y-2">
              <div className="h-3 w-24 rounded bg-stone-200" />
              <div className="h-4 w-44 rounded bg-stone-200" />
            </div>
            <div className="h-14 w-40 rounded-xl bg-stone-100" />
          </div>
        ))}
      </div>
    </div>
  );
}
