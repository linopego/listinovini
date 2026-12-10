"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { saveCount } from "@/app/admin/(retro)/actions";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import type { StockSection, StockWine } from "@/lib/retro";

type Entry = { wineId: string; counted: number };

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * Conta inventario (punto 7.3). Per i vini già contati il campo parte dalla giacenza registrata;
 * per quelli mai contati parte vuoto, così un salvataggio parziale non azzera (e non nasconde)
 * i vini che non sono stati ancora contati. Si salva una sezione alla volta o tutto insieme.
 */
export function Conta({ sections, wines }: { sections: StockSection[]; wines: StockWine[] }) {
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [onlyToCount, setOnlyToCount] = useState(false);
  const [pending, startTransition] = useTransition();

  const winesBySection = useMemo(() => {
    const map = new Map<string, StockWine[]>();
    for (const w of wines) map.set(w.sectionId, [...(map.get(w.sectionId) ?? []), w]);
    return map;
  }, [wines]);

  /** Vini da salvare: campo compilato e (mai contato oppure diverso dalla giacenza registrata). */
  function entriesFor(list: StockWine[]): Entry[] {
    const out: Entry[] = [];
    for (const w of list) {
      const raw = edits[w.id];
      if (raw === undefined || raw === "") continue;
      const counted = Number(raw);
      if (!w.trackStock || counted !== w.stock) out.push({ wineId: w.id, counted });
    }
    return out;
  }

  const allEntries = entriesFor(wines);
  const toCount = wines.filter((w) => !w.trackStock).length;

  // Avvisa prima di lasciare la pagina con una conta non salvata.
  const dirty = allEntries.length > 0;
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function save(entries: Entry[]) {
    if (entries.length === 0) return;
    startTransition(async () => {
      const result = await saveCount(entries);
      if (!result.ok) {
        showToast({ message: result.error, tone: "error" });
        return;
      }
      setEdits((prev) => {
        const next = { ...prev };
        for (const e of entries) if (next[e.wineId] === String(e.counted)) delete next[e.wineId];
        return next;
      });
      const parts = [
        result.adjusted > 0 && plural(result.adjusted, "rettifica", "rettifiche"),
        result.activated > 0 && plural(result.activated, "vino ora tracciato", "vini ora tracciati"),
        result.unchanged > 0 && plural(result.unchanged, "invariato", "invariati"),
      ].filter(Boolean);
      showToast({ message: `Conta salvata: ${parts.join(" · ")}`, tone: "success" });
    });
  }

  const titles = [...new Set(sections.map((s) => s.title))];
  const firstOfTitle = (title: string) => sections.find((s) => s.title === title)?.id;

  return (
    <div>
      <div className="sticky top-14 z-10 -mx-3 border-b border-stone-200 bg-stone-50/95 px-3 py-2 backdrop-blur">
        <div className="-mx-3 flex gap-1.5 overflow-x-auto px-3 [scrollbar-width:none]">
          {titles.map((t) => (
            <a
              key={t}
              href={`#s-${firstOfTitle(t)}`}
              className="inline-flex h-11 shrink-0 items-center rounded-full border border-stone-300 bg-white px-4 text-[15px] font-medium text-stone-700"
            >
              {t}
            </a>
          ))}
          {toCount > 0 && (
            <button
              type="button"
              aria-pressed={onlyToCount}
              onClick={() => setOnlyToCount((v) => !v)}
              className={cn(
                "inline-flex h-11 shrink-0 items-center rounded-full border px-4 text-[15px] font-medium whitespace-nowrap",
                onlyToCount ? "border-stone-900 bg-stone-900 text-white" : "border-dashed border-stone-400 bg-white text-stone-700",
              )}
            >
              Solo da contare · {toCount}
            </button>
          )}
        </div>
      </div>

      <h1 className="mt-4 text-xl font-semibold">Conta inventario</h1>
      <p className="mt-1 text-[15px] leading-relaxed text-stone-700">
        Scrivi le bottiglie che ci sono davvero. Ogni differenza diventa una rettifica nei movimenti. I vini mai contati
        hanno il campo vuoto: quelli che lasci vuoti restano come sono.
      </p>

      {sections.map((section) => {
        const all = winesBySection.get(section.id) ?? [];
        const list = onlyToCount ? all.filter((w) => !w.trackStock) : all;
        if (list.length === 0) return null;
        const entries = entriesFor(all);
        return (
          <section key={section.id} id={`s-${section.id}`} aria-labelledby={`h-${section.id}`} className="mt-6 scroll-mt-32">
            <div className="flex min-h-11 items-end justify-between gap-2 px-1">
              <h2 id={`h-${section.id}`} className="text-xs font-semibold tracking-wider text-stone-600 uppercase">
                {section.title}
                {section.subtitle && <span className="font-normal normal-case"> · {section.subtitle}</span>}
              </h2>
              {entries.length > 0 && (
                <Button size="sm" variant="outline" disabled={pending} onClick={() => save(entries)}>
                  Salva sezione · {entries.length}
                </Button>
              )}
            </div>
            <ul className="mt-1.5 divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
              {list.map((w) => (
                <CountRow
                  key={w.id}
                  wine={w}
                  value={edits[w.id]}
                  onChange={(v) => setEdits((prev) => ({ ...prev, [w.id]: v }))}
                />
              ))}
            </ul>
          </section>
        );
      })}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <p className="min-w-0 flex-1 text-sm text-stone-600" aria-live="polite">
            {allEntries.length === 0 ? "Nessuna modifica" : plural(allEntries.length, "vino da salvare", "vini da salvare")}
          </p>
          <Button size="lg" disabled={pending || allEntries.length === 0} onClick={() => save(allEntries)}>
            {pending ? "Salvataggio…" : "Salva conta"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function CountRow({ wine, value, onChange }: { wine: StockWine; value: string | undefined; onChange: (v: string) => void }) {
  const shown = value ?? (wine.trackStock ? String(wine.stock) : "");
  const filled = shown !== "";
  const counted = Number(shown);
  const diff = filled && wine.trackStock ? counted - wine.stock : 0;
  const ready = filled && (!wine.trackStock || diff !== 0);
  const inputId = `c-${wine.id}`;

  return (
    <li className={cn("flex items-center gap-2 py-2 pr-2 pl-3", ready && (diff < 0 ? "bg-red-50" : diff > 0 ? "bg-emerald-50" : "bg-sky-50"))}>
      <label htmlFor={inputId} className="min-w-0 flex-1">
        <span className="block truncate text-xs tracking-wide text-stone-600 uppercase">{wine.producer}</span>
        <span className="line-clamp-2 block text-[15px] leading-snug font-medium text-stone-900">{wine.label}</span>
        <span className="mt-0.5 block text-xs text-stone-600">
          {wine.trackStock ? (
            <>Registrate: {wine.stock}</>
          ) : (
            <span className="rounded border border-dashed border-stone-400 px-1.5 py-0.5">Da contare</span>
          )}
        </span>
      </label>
      <span
        className={cn(
          "w-12 text-right text-sm leading-tight font-semibold tabular-nums",
          diff < 0 ? "text-red-800" : diff > 0 ? "text-emerald-800" : "text-sky-800",
        )}
        aria-hidden={!ready}
      >
        {ready ? diff > 0 ? `+${diff}` : diff < 0 ? `−${-diff}` : <span className="text-xs">prima conta</span> : ""}
      </span>
      <input
        id={inputId}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        enterKeyHint="next"
        value={shown}
        placeholder={wine.trackStock ? String(wine.stock) : "—"}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 4))}
        className={cn(
          "h-12 w-20 shrink-0 rounded-lg border bg-white px-3 text-right text-xl font-semibold text-stone-900 tabular-nums outline-none",
          "placeholder:font-normal placeholder:text-stone-400 focus:border-stone-900 focus:ring-2 focus:ring-stone-900/10",
          wine.trackStock ? "border-stone-300" : "border-dashed border-stone-400",
        )}
      />
    </li>
  );
}
