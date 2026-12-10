"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, segmentClass, textareaClass } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { showToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatEuro } from "@/lib/listino";
import {
  formatDayLong,
  formatDelta,
  PERIOD_PRESETS,
  REASON_FILTERS,
  REASON_LABEL,
  reorderText,
  type PeriodKey,
  type Reason,
} from "@/lib/movimenti";
import type { LogEntry, ReasonTotal, ReorderData, SoldReport, WineOption } from "@/lib/movimenti-data";
import { matches, normalize } from "@/lib/search";

export type MovimentiView =
  | { kind: "registro"; data: { entries: LogEntry[]; hasMore: boolean; totals: ReasonTotal[] }; limit: number }
  | { kind: "venduto"; data: SoldReport }
  | { kind: "riordino"; data: ReorderData; venueName: string; date: string };

type PeriodView = { key: PeriodKey; fromDay: string; toDay: string; label: string };
type Filters = { reason: Reason | null; wineId: string | null };

type Params = {
  vista: MovimentiView["kind"];
  periodo: PeriodKey;
  dal: string | null;
  al: string | null;
  motivo: Reason | null;
  vino: string | null;
  limite: number | null;
};

/** Indirizzo della schermata con i parametri dati; quelli di default non compaiono. */
function hrefFor(p: Params): string {
  const q = new URLSearchParams();
  if (p.vista !== "registro") q.set("vista", p.vista);
  if (p.vista !== "riordino") {
    if (p.periodo !== "7g") q.set("periodo", p.periodo);
    if (p.periodo === "date" && p.dal) {
      q.set("dal", p.dal);
      if (p.al && p.al !== p.dal) q.set("al", p.al);
    }
    if (p.vino) q.set("vino", p.vino);
    if (p.vista === "registro" && p.motivo) q.set("motivo", p.motivo);
    if (p.vista === "registro" && p.limite && p.limite > 100) q.set("limite", String(p.limite));
  }
  const s = q.toString();
  return s ? `/admin/movimenti?${s}` : "/admin/movimenti";
}

const TABS: { kind: MovimentiView["kind"]; label: string }[] = [
  { kind: "registro", label: "Registro" },
  { kind: "venduto", label: "Venduto" },
  { kind: "riordino", label: "Da riordinare" },
];

/** Movimenti e riordino (punto 7.6): registro filtrabile, venduto per etichetta, vini da riordinare. */
export function Movimenti({
  view,
  period,
  filters,
  wines,
  today,
  boundary,
}: {
  view: MovimentiView;
  period: PeriodView;
  filters: Filters;
  wines: WineOption[];
  today: string;
  boundary: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [picking, setPicking] = useState<"vino" | "date" | null>(null);
  const current: Params = {
    vista: view.kind,
    periodo: period.key,
    dal: period.fromDay,
    al: period.toDay,
    motivo: filters.reason,
    vino: filters.wineId,
    limite: view.kind === "registro" ? view.limit : null,
  };
  // I risultati restano a schermo (sbiaditi) finché arrivano quelli nuovi.
  const go = (changes: Partial<Params>, opts: { keepLimit?: boolean } = {}) =>
    startTransition(() => router.replace(hrefFor({ ...current, limite: opts.keepLimit ? current.limite : null, ...changes }), { scroll: false }));
  const wine = wines.find((w) => w.id === filters.wineId) ?? null;

  return (
    <div className="pb-6">
      <div className="mt-3 flex gap-2" role="tablist" aria-label="Vista">
        {TABS.map((t) => (
          <button
            key={t.kind}
            type="button"
            role="tab"
            aria-selected={view.kind === t.kind}
            onClick={() => go({ vista: t.kind })}
            className={cn(segmentClass(view.kind === t.kind), "text-sm")}
          >
            {t.label}
          </button>
        ))}
      </div>

      {view.kind !== "riordino" && (
        <div className="mt-3 space-y-2">
          <div className="-mx-3 flex gap-1.5 overflow-x-auto px-3 [scrollbar-width:none]" role="toolbar" aria-label="Periodo">
            {PERIOD_PRESETS.map((p) => (
              <Chip key={p.key} active={period.key === p.key} onClick={() => go({ periodo: p.key })}>
                {p.label}
              </Chip>
            ))}
            <Chip active={period.key === "date"} onClick={() => setPicking("date")}>
              Scegli date…
            </Chip>
          </div>
          <p className="px-1 text-sm font-medium text-stone-800">{period.label}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPicking("vino")}
              className={cn(
                "flex h-11 min-w-0 flex-1 items-center gap-2 rounded-lg border px-3 text-left text-[15px]",
                wine ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 bg-white text-stone-800",
              )}
            >
              <span className="min-w-0 flex-1 truncate">{wine ? `${wine.producer} · ${wine.label}` : "Tutti i vini"}</span>
              <span aria-hidden>▾</span>
            </button>
            {wine && (
              <Button variant="outline" size="icon" aria-label="Togli il filtro sul vino" onClick={() => go({ vino: null })}>
                ✕
              </Button>
            )}
          </div>
          {view.kind === "registro" && (
            <div className="-mx-3 flex gap-1.5 overflow-x-auto px-3 [scrollbar-width:none]" role="toolbar" aria-label="Motivo">
              <Chip active={!filters.reason} onClick={() => go({ motivo: null })}>
                Tutti
              </Chip>
              {REASON_FILTERS.map((r) => (
                <Chip key={r.key} active={filters.reason === r.key} onClick={() => go({ motivo: r.key })}>
                  {r.label}
                </Chip>
              ))}
            </div>
          )}
        </div>
      )}

      <div className={cn("transition-opacity", pending && "opacity-50")} aria-busy={pending}>
        {view.kind === "registro" && (
          <Registro
            data={view.data}
            today={today}
            filters={filters}
            onFilter={(changes) => go(changes)}
            onMore={() => go({ limite: view.limit + 100 })}
          />
        )}
        {view.kind === "venduto" && <Venduto data={view.data} onWine={(id) => go({ vista: "registro", vino: id, motivo: "SALE" })} />}
        {view.kind === "riordino" && <Riordino data={view.data} venueName={view.venueName} date={view.date} />}
      </div>

      {view.kind !== "riordino" && (
        <p className="mt-6 px-1 text-xs text-stone-500">
          Le giornate vanno dalle {boundary} alle {boundary} del giorno dopo: il dopocena resta nella sera in cui è cominciato.
        </p>
      )}

      <WinePicker open={picking === "vino"} onClose={() => setPicking(null)} wines={wines} onPick={(id) => go({ vino: id })} />
      <DatePicker
        key={`${period.fromDay}:${period.toDay}`}
        open={picking === "date"}
        onClose={() => setPicking(null)}
        initial={{ dal: period.fromDay, al: period.toDay }}
        today={today}
        onPick={(dal, al) => go({ periodo: "date", dal, al })}
      />
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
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

// ───────────────────────── Registro ─────────────────────────

const TOTAL_LABEL: Record<Reason, string> = { SALE: "Vendute", RESTOCK: "Caricate", ADJUSTMENT: "Rettifiche", LOSS: "Rotture e omaggi" };

/** Totale leggibile: le vendite e le rotture si contano in positivo ("12 bottiglie"), le rettifiche col segno. */
function totalValue(t: ReasonTotal): string {
  if (t.reason === "ADJUSTMENT") return formatDelta(t.delta);
  return String(Math.abs(t.delta));
}

function Registro({
  data,
  today,
  filters,
  onFilter,
  onMore,
}: {
  data: { entries: LogEntry[]; hasMore: boolean; totals: ReasonTotal[] };
  today: string;
  filters: Filters;
  onFilter: (changes: Partial<Params>) => void;
  onMore: () => void;
}) {
  const days: { day: string; entries: LogEntry[] }[] = [];
  for (const e of data.entries) {
    const last = days[days.length - 1];
    if (last && last.day === e.day) last.entries.push(e);
    else days.push({ day: e.day, entries: [e] });
  }

  return (
    <>
      {data.totals.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {data.totals.map((t) => (
            <button
              key={t.reason}
              type="button"
              onClick={() => onFilter({ motivo: filters.reason === t.reason ? null : t.reason })}
              aria-pressed={filters.reason === t.reason}
              className={cn(
                "rounded-xl border px-3 py-2 text-left",
                filters.reason === t.reason ? "border-stone-900 bg-stone-900 text-white" : "border-stone-200 bg-white",
              )}
            >
              <span className={cn("block text-xs", filters.reason === t.reason ? "text-stone-300" : "text-stone-600")}>{TOTAL_LABEL[t.reason]}</span>
              <span className="block text-xl font-semibold tabular-nums">{totalValue(t)}</span>
              <span className={cn("block text-xs", filters.reason === t.reason ? "text-stone-300" : "text-stone-500")}>
                {t.count === 1 ? "1 movimento" : `${t.count} movimenti`}
              </span>
            </button>
          ))}
        </div>
      )}

      {days.length === 0 && (
        <div className="mt-6 rounded-xl border border-dashed border-stone-300 bg-white px-4 py-8 text-center text-stone-600">Nessun movimento in questo periodo.</div>
      )}

      {days.map(({ day, entries }) => (
        <section key={day} className="mt-5" aria-label={formatDayLong(day, today)}>
          <h2 className="px-1 text-xs font-semibold tracking-wide text-stone-600 uppercase">{formatDayLong(day, today)}</h2>
          <ul className="mt-2 divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200 bg-white">
            {entries.map((e) => (
              <LogRow key={e.id} entry={e} onWine={() => onFilter({ vino: e.wineId })} />
            ))}
          </ul>
        </section>
      ))}

      {data.hasMore && (
        <Button variant="outline" className="mt-4 w-full" onClick={onMore}>
          Mostra altri movimenti
        </Button>
      )}
    </>
  );
}

function LogRow({ entry: e, onWine }: { entry: LogEntry; onWine: () => void }) {
  const details = [
    e.undoes !== null ? `${REASON_LABEL[e.reason]} annullata${e.undoes ? ` (quella delle ${e.undoes})` : ""}` : REASON_LABEL[e.reason],
    e.reason === "SALE" && e.unitPriceCents != null ? formatEuro(e.unitPriceCents) : null,
    e.user,
  ].filter(Boolean);
  return (
    <li className={cn("flex gap-3 px-3 py-2.5", e.undone && "bg-stone-50")}>
      <span className="w-11 shrink-0 pt-0.5 text-sm text-stone-600 tabular-nums">{e.time}</span>
      <button type="button" onClick={onWine} className="min-w-0 flex-1 text-left" aria-label={`Solo ${e.producer} ${e.label}`}>
        <span className="block truncate text-xs tracking-wide text-stone-600 uppercase">{e.producer}</span>
        <span className={cn("block text-[15px] leading-snug text-stone-900", e.undone && "text-stone-500 line-through")}>{e.label}</span>
        <span className="mt-0.5 block text-sm text-stone-600">
          {details.join(" · ")}
          {e.undone && <span className="ml-1.5 rounded bg-stone-200 px-1.5 py-0.5 text-xs font-medium text-stone-700">annullata</span>}
        </span>
        {e.note && <span className="mt-0.5 block text-sm text-stone-800 italic">«{e.note}»</span>}
      </button>
      <span className="shrink-0 text-right">
        <span className={cn("block text-lg leading-tight font-semibold tabular-nums", e.delta > 0 ? "text-emerald-800" : "text-stone-900")}>{formatDelta(e.delta)}</span>
        <span className="block text-xs text-stone-500 tabular-nums">restano {e.stockAfter}</span>
      </span>
    </li>
  );
}

// ───────────────────────── Venduto ─────────────────────────

function Venduto({ data, onWine }: { data: SoldReport; onWine: (wineId: string) => void }) {
  const max = Math.max(1, ...data.rows.map((r) => r.bottles));
  const missing = data.rows.reduce((n, r) => n + r.missingPrice, 0);
  return (
    <>
      <div className="mt-3 rounded-xl border border-stone-200 bg-white px-4 py-3">
        <p className="text-sm text-stone-600">Valore venduto</p>
        <p className="text-3xl font-semibold tracking-tight tabular-nums">{formatEuro(data.valueCents)}</p>
        <p className="mt-0.5 text-sm text-stone-700">
          {data.bottles === 1 ? "1 bottiglia" : `${data.bottles} bottiglie`} · {data.rows.length === 1 ? "1 etichetta" : `${data.rows.length} etichette`}
          {data.losses > 0 && <> · rotture e omaggi: {data.losses}</>}
        </p>
        <p className="mt-1 text-xs text-stone-500">Ai prezzi del momento della vendita: cena, dopocena o promo.</p>
      </div>

      {data.rows.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-stone-300 bg-white px-4 py-8 text-center text-stone-600">Nessuna vendita in questo periodo.</div>
      ) : (
        <ol className="mt-3 divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {data.rows.map((r) => (
            <li key={r.wineId}>
              <button type="button" onClick={() => onWine(r.wineId)} className="flex w-full gap-3 px-3 py-2.5 text-left hover:bg-stone-50">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs tracking-wide text-stone-600 uppercase">{r.producer}</span>
                  <span className="block text-[15px] leading-snug text-stone-900">{r.label}</span>
                  <span className="mt-1.5 block h-1.5 rounded-full bg-stone-100" aria-hidden>
                    <span className="block h-1.5 rounded-full bg-stone-800" style={{ width: `${Math.max(4, (r.bottles / max) * 100)}%` }} />
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-lg leading-tight font-semibold tabular-nums">
                    {r.bottles} <span className="text-sm font-normal text-stone-600">bt</span>
                  </span>
                  <span className="block text-sm text-stone-800 tabular-nums">{formatEuro(r.valueCents)}</span>
                  {r.bottles > 0 && <span className="block text-xs text-stone-500 tabular-nums">media {formatEuro(Math.round(r.valueCents / r.bottles))}</span>}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {missing > 0 && <p className="mt-2 px-1 text-xs text-amber-900">{missing} vendite senza prezzo registrato: contano nelle bottiglie, non nel valore.</p>}
    </>
  );
}

// ───────────────────────── Da riordinare ─────────────────────────

const subscribeNothing = () => () => {};

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Browser vecchi o pagina non sicura: si prova col metodo classico.
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

function Riordino({ data, venueName, date }: { data: ReorderData; venueName: string; date: string }) {
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [manual, setManual] = useState<string | null>(null);
  const canShare = useSyncExternalStore(subscribeNothing, () => typeof navigator.share === "function", () => false);
  const count = data.groups.reduce((n, g) => n + g.wines.length, 0);

  const numbers = useMemo(() => {
    const out: Record<string, number> = {};
    for (const [id, v] of Object.entries(quantities)) if (/^\d+$/.test(v) && Number(v) > 0) out[id] = Number(v);
    return out;
  }, [quantities]);

  const textFor = (groups: ReorderData["groups"]) => reorderText(groups, { venueName, date, quantities: numbers });

  async function copy(groups: ReorderData["groups"], what: string) {
    const text = textFor(groups);
    if (await copyText(text)) showToast({ message: `${what} copiato: incollalo in WhatsApp o in una mail.`, tone: "success" });
    else setManual(text);
  }

  async function share() {
    try {
      await navigator.share({ title: "Da riordinare", text: textFor(data.groups) });
    } catch (err) {
      if ((err as Error).name !== "AbortError") setManual(textFor(data.groups));
    }
  }

  return (
    <>
      <p className="mt-3 px-1 text-sm text-stone-600">
        Vini in carta sotto soglia, per produttore. Le quantità sono facoltative: se le scrivi, finiscono nell&apos;elenco.
      </p>

      {count === 0 && (
        <div className="mt-6 rounded-xl border border-dashed border-stone-300 bg-white px-4 py-8 text-center text-stone-600">Nessun vino sotto soglia.</div>
      )}

      {data.groups.map((g) => (
        <section key={g.producer} className="mt-4 overflow-hidden rounded-xl border border-stone-200 bg-white" aria-label={g.producer}>
          <div className="flex items-center justify-between gap-2 border-b border-stone-100 py-1 pr-1 pl-3">
            <h2 className="min-w-0 truncate text-base font-semibold text-stone-900">{g.producer}</h2>
            <Button variant="ghost" size="sm" onClick={() => copy([g], `Elenco di ${g.producer}`)}>
              Copia
            </Button>
          </div>
          <ul className="divide-y divide-stone-100">
            {g.wines.map((w) => (
              <li key={w.id} className="flex items-center gap-3 px-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] leading-snug text-stone-900">{w.label}</span>
                  <span className="mt-0.5 block text-sm text-stone-600">
                    <strong className={cn("font-semibold tabular-nums", w.stock === 0 ? "text-red-800" : "text-stone-900")}>
                      {w.stock === 0 ? "finito" : w.stock === 1 ? "ne resta 1" : `ne restano ${w.stock}`}
                    </strong>{" "}
                    · soglia {w.threshold} · vendute in 30 gg: {w.sold30}
                  </span>
                </span>
                <label className="shrink-0 text-center">
                  <span className="sr-only">Bottiglie da ordinare: {w.label}</span>
                  <Input
                    inputMode="numeric"
                    value={quantities[w.id] ?? ""}
                    onChange={(e) => setQuantities((q) => ({ ...q, [w.id]: e.target.value.replace(/\D/g, "").slice(0, 3) }))}
                    placeholder="—"
                    className="w-16 text-center text-lg font-semibold tabular-nums"
                  />
                  <span className="mt-0.5 block text-[11px] text-stone-500">da ordinare</span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {data.untracked > 0 && (
        <p className="mt-4 px-1 text-sm text-stone-600">
          {data.untracked === 1 ? "1 vino non ancora contato non compare" : `${data.untracked} vini non ancora contati non compaiono`}: senza giacenza non si
          sa se vanno riordinati. Si contano dalla <Link href="/admin/conta" className="font-medium underline">Conta</Link>.
        </p>
      )}

      {count > 0 && (
        <div className="sticky bottom-0 z-10 -mx-3 mt-4 flex gap-2 border-t border-stone-200 bg-stone-50/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur">
          <Button size="lg" className="flex-1" onClick={() => copy(data.groups, "Elenco")}>
            Copia elenco
          </Button>
          {canShare && (
            <Button size="lg" variant="outline" onClick={share}>
              Condividi
            </Button>
          )}
        </div>
      )}

      <Sheet open={manual !== null} onClose={() => setManual(null)} title="Copia l'elenco" description="Il telefono non ha permesso la copia automatica: tieni premuto sul testo e scegli Copia.">
        <textarea readOnly value={manual ?? ""} rows={10} className={textareaClass} onFocus={(e) => e.currentTarget.select()} />
        <Button size="lg" className="mt-3 w-full" onClick={() => setManual(null)}>
          Fatto
        </Button>
      </Sheet>
    </>
  );
}

// ───────────────────────── Scelte ─────────────────────────

function WinePicker({ open, onClose, wines, onPick }: { open: boolean; onClose: () => void; wines: WineOption[]; onPick: (id: string | null) => void }) {
  const [query, setQuery] = useState("");
  const index = useMemo(() => new Map(wines.map((w) => [w.id, normalize(`${w.producer} ${w.label}`)])), [wines]);
  const shown = wines.filter((w) => !query.trim() || matches(index.get(w.id) ?? "", query));
  const pick = (id: string | null) => {
    onClose();
    onPick(id);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Scegli un vino">
      <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cerca produttore o vino" enterKeyHint="search" aria-label="Cerca un vino" />
      <ul className="-mx-4 mt-2 max-h-[55vh] overflow-y-auto overscroll-contain px-4">
        <li>
          <button type="button" onClick={() => pick(null)} className="flex min-h-12 w-full items-center border-b border-stone-100 text-left text-[15px] font-medium text-stone-900">
            Tutti i vini
          </button>
        </li>
        {shown.map((w) => (
          <li key={w.id}>
            <button type="button" onClick={() => pick(w.id)} className="flex min-h-12 w-full flex-col justify-center border-b border-stone-100 py-1.5 text-left">
              <span className="block truncate text-xs text-stone-600">{w.producer}</span>
              <span className="block text-[15px] leading-snug text-stone-900">{w.label}</span>
            </button>
          </li>
        ))}
        {shown.length === 0 && <li className="py-6 text-center text-stone-600">Nessun vino trovato.</li>}
      </ul>
    </Sheet>
  );
}

function DatePicker({
  open,
  onClose,
  initial,
  today,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  initial: { dal: string; al: string };
  today: string;
  onPick: (dal: string, al: string) => void;
}) {
  const [dal, setDal] = useState(initial.dal);
  const [al, setAl] = useState(initial.al);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(dal) && (!al || /^\d{4}-\d{2}-\d{2}$/.test(al));
  return (
    <Sheet open={open} onClose={onClose} title="Scegli le date" description="Giornate comprese, al massimo un anno.">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Dal">
          <Input type="date" value={dal} max={today} onChange={(e) => setDal(e.target.value)} />
        </Field>
        <Field label="Al">
          <Input type="date" value={al} max={today} onChange={(e) => setAl(e.target.value)} />
        </Field>
      </div>
      <Button
        size="lg"
        className="mt-4 w-full"
        disabled={!valid}
        onClick={() => {
          onClose();
          onPick(dal, al || dal);
        }}
      >
        Mostra
      </Button>
    </Sheet>
  );
}
