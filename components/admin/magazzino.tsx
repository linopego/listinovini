"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useOptimistic, useRef, useState, useTransition, type FormEvent } from "react";
import { recordLoss, restock, sellOne, undoMovement } from "@/app/admin/(retro)/actions";
import { Button } from "@/components/ui/button";
import { MinusIcon, PlusIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { showToast, updateToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import type { StockSection, StockWine } from "@/lib/retro";
import { haystack, matches } from "@/lib/search";

type Delta = { wineId: string; delta: number };
type SheetState = { kind: "menu" | "restock" | "loss"; wineId: string } | null;

const LOSS_REASONS = ["Rottura", "Tappo", "Omaggio"] as const;

const isLow = (w: StockWine) => w.trackStock && w.stock <= w.threshold;
const fullName = (w: StockWine) => `${w.producer} ${w.label}`;

/**
 * Magazzino (punto 7.2): la schermata che si usa durante il servizio.
 * −1 aggiorna subito il numero (ottimistico) e mostra "Annulla" per qualche secondo.
 */
export function Magazzino({ sections, wines }: { sections: StockSection[]; wines: StockWine[] }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [items, applyDelta] = useOptimistic(wines, (state: StockWine[], { wineId, delta }: Delta) =>
    state.map((w) => (w.id === wineId ? { ...w, stock: w.stock + delta } : w)),
  );

  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [tab, setTab] = useState<string | null>(null);
  const [lowOnly, setLowOnly] = useState(false);
  const [sheet, setSheet] = useState<SheetState>(null);

  // Al ritorno sulla schermata rilegge le giacenze: altri telefoni possono aver venduto nel frattempo.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);

  const sectionById = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections]);
  const tabs = useMemo(() => [...new Set(sections.map((s) => s.title))], [sections]);
  const index = useMemo(
    () => new Map(wines.map((w) => [w.id, haystack({ ...w, name: w.label })])),
    [wines],
  );

  const lowCount = items.filter(isLow).length;
  const toCount = items.filter((w) => !w.trackStock).length;

  const visible = items.filter(
    (w) =>
      (!tab || sectionById.get(w.sectionId)?.title === tab) &&
      (!lowOnly || isLow(w)) &&
      (!deferredQuery.trim() || matches(index.get(w.id) ?? "", deferredQuery)),
  );
  const groups = sections
    .map((s) => ({ section: s, wines: visible.filter((w) => w.sectionId === s.id) }))
    .filter((g) => g.wines.length > 0);

  const current = sheet ? items.find((w) => w.id === sheet.wineId) : undefined;

  /** Esegue un movimento: numero aggiornato subito, avviso con "Annulla" appena il server conferma. */
  function move(wine: StockWine, delta: number, message: string, call: () => ReturnType<typeof sellOne>) {
    const toastId = showToast({
      message,
      action: { label: "Annulla", disabled: true, onClick: () => {} },
      duration: 6000,
    });
    startTransition(async () => {
      applyDelta({ wineId: wine.id, delta });
      const result = await call();
      if (!result.ok) {
        updateToast(toastId, { message: result.error, tone: "error", action: undefined });
        router.refresh();
        return;
      }
      updateToast(toastId, {
        action: { label: "Annulla", onClick: () => undo(result.movementId, wine, delta, toastId) },
      });
    });
  }

  function undo(movementId: string, wine: StockWine, delta: number, toastId: number) {
    updateToast(toastId, { action: { label: "Annulla", disabled: true, onClick: () => {} } });
    startTransition(async () => {
      applyDelta({ wineId: wine.id, delta: -delta });
      const result = await undoMovement(movementId);
      updateToast(
        toastId,
        result.ok
          ? { message: `Annullato · ${fullName(wine)} · giacenza ${result.stockAfter}`, action: undefined, duration: 3000 }
          : { message: result.error, tone: "error", action: undefined },
      );
      if (!result.ok) router.refresh();
    });
  }

  function sell(wine: StockWine) {
    if (wine.stock <= 0) return;
    move(wine, -1, `−1 ${fullName(wine)}`, () => sellOne(wine.id));
  }

  function load(wine: StockWine, qty: number, note: string) {
    setSheet(null);
    move(wine, qty, `+${qty} ${fullName(wine)}`, () => restock(wine.id, qty, note));
  }

  function lose(wine: StockWine, qty: number, note: string) {
    setSheet(null);
    move(wine, -qty, `−${qty} ${fullName(wine)}${note ? ` (${note.toLowerCase()})` : ""}`, () =>
      recordLoss(wine.id, qty, note),
    );
  }

  return (
    <div>
      {/* Barra fissa: ricerca, schede, sotto soglia */}
      <div className="sticky top-14 z-10 -mx-3 border-b border-stone-200 bg-stone-50/95 px-3 pt-3 pb-2 backdrop-blur">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <label htmlFor="cerca-magazzino" className="sr-only">
              Cerca un vino
            </label>
            <Input
              id="cerca-magazzino"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cerca un vino"
              autoComplete="off"
              enterKeyHint="search"
              className="h-12 pr-11"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Cancella la ricerca"
                className="absolute top-0.5 right-0.5 inline-flex h-11 w-11 items-center justify-center rounded-lg text-stone-500"
              >
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            )}
          </div>
          <button
            type="button"
            aria-pressed={lowOnly}
            onClick={() => setLowOnly((v) => !v)}
            className={cn(
              "inline-flex h-12 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-[15px] font-medium whitespace-nowrap",
              lowOnly ? "border-amber-600 bg-amber-100 text-amber-950" : "border-stone-300 bg-white text-stone-800",
            )}
          >
            Sotto soglia
            {lowCount > 0 && (
              <span className="rounded-full bg-amber-500 px-1.5 text-sm leading-5 font-semibold text-white tabular-nums">{lowCount}</span>
            )}
          </button>
        </div>
        <div className="-mx-3 mt-2 flex gap-1.5 overflow-x-auto px-3 [scrollbar-width:none]" role="toolbar" aria-label="Sezioni">
          {[null, ...tabs].map((t) => (
            <Chip key={t ?? "tutti"} active={tab === t} onClick={() => setTab(t)}>
              {t ?? "Tutti"}
            </Chip>
          ))}
        </div>
      </div>

      {toCount > 0 && !lowOnly && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-3 text-sm text-stone-700">
          <p>
            <strong className="font-semibold text-stone-900">
              {toCount === 1 ? "1 vino da contare" : `${toCount} vini da contare`}
            </strong>
            : finché non li conti restano sempre visibili in carta.
          </p>
          <Link
            href="/admin/conta"
            className="inline-flex h-11 shrink-0 items-center rounded-lg bg-stone-900 px-4 font-medium text-white"
          >
            Conta
          </Link>
        </div>
      )}

      {groups.length === 0 ? (
        <p className="py-16 text-center text-stone-600">
          {lowOnly && !deferredQuery.trim() ? "Nessun vino sotto soglia." : "Nessun vino corrisponde alla ricerca."}
        </p>
      ) : (
        groups.map(({ section, wines: list }) => (
          <section key={section.id} aria-labelledby={`m-${section.id}`} className="mt-5">
            <h2 id={`m-${section.id}`} className="px-1 text-xs font-semibold tracking-wider text-stone-600 uppercase">
              {section.title}
              {section.subtitle && <span className="font-normal normal-case"> · {section.subtitle}</span>}
            </h2>
            <ul className="mt-1.5 divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
              {list.map((w) => (
                <StockRow
                  key={w.id}
                  wine={w}
                  onSell={() => sell(w)}
                  onRestock={() => setSheet({ kind: "restock", wineId: w.id })}
                  onMenu={() => setSheet({ kind: "menu", wineId: w.id })}
                />
              ))}
            </ul>
          </section>
        ))
      )}

      <Sheet
        open={!!sheet && !!current}
        onClose={() => setSheet(null)}
        title={!current ? "" : sheet?.kind === "restock" ? "Carico" : sheet?.kind === "loss" ? "Rottura / omaggio" : current.label}
        description={current && (sheet?.kind === "menu" ? current.producer : fullName(current))}
      >
        {current && sheet?.kind === "menu" && (
          <WineMenu
            wine={current}
            onRestock={() => setSheet({ kind: "restock", wineId: current.id })}
            onLoss={() => setSheet({ kind: "loss", wineId: current.id })}
          />
        )}
        {current && sheet?.kind === "restock" && <RestockForm key={current.id} wine={current} onLoad={load} />}
        {current && sheet?.kind === "loss" && <LossForm key={current.id} wine={current} onLose={lose} />}
      </Sheet>
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-11 shrink-0 items-center rounded-full border px-4 text-[15px] font-medium whitespace-nowrap",
        active ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 bg-white text-stone-700",
      )}
    >
      {children}
    </button>
  );
}

function StockRow({
  wine,
  onSell,
  onRestock,
  onMenu,
}: {
  wine: StockWine;
  onSell: () => void;
  onRestock: () => void;
  onMenu: () => void;
}) {
  const low = isLow(wine);
  const out = wine.trackStock && wine.stock <= 0;
  return (
    <li className={cn("flex items-center gap-2 py-2 pr-2 pl-3", out ? "bg-red-50" : low && "bg-amber-50")}>
      <button type="button" onClick={onMenu} className="min-h-11 min-w-0 flex-1 text-left" aria-haspopup="dialog">
        <span className="block truncate text-xs tracking-wide text-stone-600 uppercase">{wine.producer}</span>
        <span className="line-clamp-2 block text-[15px] leading-snug font-medium text-stone-900">{wine.label}</span>
        {(out || low || !wine.isActive) && (
          <span className="mt-0.5 flex flex-wrap gap-1">
            {out ? (
              <Tag className="bg-red-100 text-red-900">Esaurito</Tag>
            ) : (
              low && <Tag className="bg-amber-200/70 text-amber-950">Sotto soglia ({wine.threshold})</Tag>
            )}
            {!wine.isActive && <Tag className="bg-stone-200 text-stone-700">Nascosto in carta</Tag>}
          </span>
        )}
      </button>
      {wine.trackStock ? (
        <div className="flex shrink-0 items-center">
          <Button
            variant="outline"
            onClick={onSell}
            disabled={wine.stock <= 0}
            aria-label={`Vendi una bottiglia: ${wine.producer} ${wine.label}`}
            className="h-14 w-14 rounded-xl"
          >
            <MinusIcon />
          </Button>
          <span
            className={cn(
              "w-12 text-center text-[26px] leading-none font-semibold tabular-nums",
              out ? "text-red-800" : low ? "text-amber-900" : "text-stone-900",
            )}
            aria-label={`Giacenza ${wine.stock}`}
          >
            {wine.stock}
          </span>
          <Button
            variant="outline"
            onClick={onRestock}
            aria-label={`Carica: ${wine.producer} ${wine.label}`}
            className="h-14 w-14 rounded-xl"
          >
            <PlusIcon />
          </Button>
        </div>
      ) : (
        <Link
          href={`/admin/conta#s-${wine.sectionId}`}
          className="inline-flex h-11 shrink-0 items-center rounded-full border border-dashed border-stone-400 px-3 text-sm font-medium text-stone-700"
        >
          Da contare
        </Link>
      )}
    </li>
  );
}

function Tag({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={cn("rounded px-1.5 py-0.5 text-xs font-medium", className)}>{children}</span>;
}

function WineMenu({ wine, onRestock, onLoss }: { wine: StockWine; onRestock: () => void; onLoss: () => void }) {
  if (!wine.trackStock) {
    return (
      <div className="space-y-3">
        <p className="text-stone-700">
          Questo vino non è ancora stato contato: finché non lo conti resta sempre visibile in carta.
        </p>
        <Link
          href={`/admin/conta#s-${wine.sectionId}`}
          className="flex h-12 w-full items-center justify-center rounded-lg bg-stone-900 font-medium text-white"
        >
          Vai alla conta
        </Link>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <p className="mb-3 text-stone-700">
        Giacenza <strong className="text-stone-900 tabular-nums">{wine.stock}</strong> · soglia {wine.threshold}
        {!wine.isActive && " · nascosto in carta"}
      </p>
      <Button variant="outline" size="lg" className="w-full justify-start" onClick={onRestock}>
        <PlusIcon size={22} />
        Carico…
      </Button>
      <Button variant="outline" size="lg" className="w-full justify-start" onClick={onLoss} disabled={wine.stock <= 0}>
        <MinusIcon size={22} />
        Rottura / omaggio…
      </Button>
    </div>
  );
}

function RestockForm({ wine, onLoad }: { wine: StockWine; onLoad: (wine: StockWine, qty: number, note: string) => void }) {
  const noteRef = useRef<HTMLInputElement>(null);
  const [qty, setQty] = useState("");
  const parsed = Number(qty);
  const valid = Number.isInteger(parsed) && parsed >= 1 && parsed <= 9999;
  const note = () => noteRef.current?.value.trim() ?? "";

  function submit(e: FormEvent) {
    e.preventDefault();
    if (valid) onLoad(wine, parsed, note());
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-stone-600">
        Ora in cantina: <strong className="text-stone-900 tabular-nums">{wine.stock}</strong>
      </p>
      <div className="grid grid-cols-3 gap-2">
        {[1, 6, 12].map((n) => (
          <Button key={n} variant="secondary" className="h-16 text-xl font-semibold" onClick={() => onLoad(wine, n, note())}>
            +{n}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-[7rem_1fr] gap-2">
        <label className="block">
          <span className="text-sm font-medium text-stone-700">Quantità</span>
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            max={9999}
            step={1}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            placeholder="es. 24"
            className="mt-1 h-12 text-lg tabular-nums"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-stone-700">Nota (facoltativa)</span>
          <Input ref={noteRef} maxLength={200} placeholder="Fornitore, bolla…" className="mt-1 h-12" />
        </label>
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={!valid}>
        {valid ? `Carica ${parsed}` : "Carica"}
      </Button>
    </form>
  );
}

function LossForm({ wine, onLose }: { wine: StockWine; onLose: (wine: StockWine, qty: number, note: string) => void }) {
  const [qty, setQty] = useState(1);
  const [reason, setReason] = useState<string>("Rottura");
  const [extra, setExtra] = useState("");
  const max = Math.max(wine.stock, 0);
  const note = [reason, extra.trim()].filter(Boolean).join(" · ");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (qty >= 1 && qty <= max) onLose(wine, qty, note);
      }}
      className="space-y-4"
    >
      <div role="radiogroup" aria-label="Motivo" className="grid grid-cols-3 gap-2">
        {LOSS_REASONS.map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={reason === r}
            onClick={() => setReason(r)}
            className={cn(
              "h-12 rounded-lg border text-base font-medium",
              reason === r ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 bg-white text-stone-800",
            )}
          >
            {r}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-stone-700">Bottiglie</span>
        <div className="flex items-center">
          <Button variant="outline" className="h-12 w-12 text-2xl" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Una in meno" disabled={qty <= 1}>
            <MinusIcon size={22} />
          </Button>
          <span className="w-12 text-center text-2xl font-semibold tabular-nums" aria-live="polite">
            {qty}
          </span>
          <Button variant="outline" className="h-12 w-12 text-2xl" onClick={() => setQty((q) => Math.min(max, q + 1))} aria-label="Una in più" disabled={qty >= max}>
            <PlusIcon size={22} />
          </Button>
        </div>
      </div>
      <label className="block">
        <span className="text-sm font-medium text-stone-700">Nota (facoltativa)</span>
        <Input value={extra} onChange={(e) => setExtra(e.target.value)} maxLength={150} placeholder="es. tavolo 4, ospite" className="mt-1 h-12" />
      </label>
      <Button type="submit" variant="destructive" size="lg" className="w-full" disabled={max < 1}>
        Registra −{qty} · {reason.toLowerCase()}
      </Button>
    </form>
  );
}
