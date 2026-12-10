"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type FormEvent } from "react";
import { deletePromo, savePromo, type PromoInput } from "@/app/admin/(retro)/promo/actions";
import { StatusPill } from "@/components/admin/promo-list";
import { Button } from "@/components/ui/button";
import { Card, Field, segmentClass } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { showToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatEuro, MODE_LABEL, type PromoScope, type PromoType } from "@/lib/listino";
import { addLocalDays, fromLocalInput, toLocalInput } from "@/lib/ora-locale";
import { euroInput } from "@/lib/prezzi";
import {
  formatPromoDate,
  formatPromoWhen,
  parsePromoValue,
  PERCENT_MAX,
  PERCENT_MIN,
  previewPromo,
  PROMO_SCOPE_LABEL,
  promoStatus,
  TITLE_MAX,
  WEEK_TITLE,
  weekPreset,
  type PromoStatus,
} from "@/lib/promo";
import type { PromoDetail, PromoFormOptions, PromoWineOption } from "@/lib/retro";
import { matches, normalize } from "@/lib/search";

type FormState = {
  title: string;
  type: PromoType;
  value: string;
  scope: PromoScope;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  wineIds: string[];
};

type Initial = {
  title: string;
  type?: PromoType;
  value?: number;
  scope?: PromoScope;
  startsAt: string | null;
  endsAt: string | null;
  isActive?: boolean;
  wineIds: string[];
};

function initialState(i: Initial): FormState {
  const type = i.type ?? "PERCENT_OFF";
  return {
    title: i.title,
    type,
    value: i.value == null ? "" : type === "FIXED_PRICE" ? euroInput(i.value) : String(i.value),
    scope: i.scope ?? "BOTH",
    startsAt: i.startsAt ?? "",
    endsAt: i.endsAt ?? "",
    isActive: i.isActive ?? true,
    wineIds: i.wineIds,
  };
}

const TYPES: [PromoType, string][] = [
  ["PERCENT_OFF", "Sconto %"],
  ["FIXED_PRICE", "Prezzo fisso"],
];
const SCOPES: PromoScope[] = ["BOTH", "DINNER", "LATE"];
const END_CHIPS = [1, 7, 30];

/**
 * Scheda della promo (punto 7.5): titolo, tipo e valore, vini, modalità, inizio e fine.
 * Per ogni vino scelto mostra il prezzo risultante in ogni listino in cui la promo vale.
 */
export function PromoForm({
  promo,
  initial,
  options,
  nowIso,
}: {
  /** Promo da modificare; null per una nuova. */
  promo: PromoDetail | null;
  initial: Initial;
  options: PromoFormOptions;
  /** Ora del server al caricamento: stessa resa sul server e nel browser, poi si aggiorna da sola. */
  nowIso: string;
}) {
  const router = useRouter();
  const tz = options.timezone;
  const [pending, startTransition] = useTransition();
  const [start] = useState(() => initialState(initial));
  const [f, setF] = useState<FormState>(start);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [picking, setPicking] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [now, setNow] = useState(() => new Date(nowIso));
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setF((s) => ({ ...s, [key]: value }));

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const dirty = JSON.stringify(f) !== JSON.stringify(start);
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const winesById = useMemo(() => new Map(options.wines.map((w) => [w.id, w])), [options.wines]);
  const selected = f.wineIds.map((id) => winesById.get(id)).filter((w): w is PromoWineOption => !!w);
  const value = parsePromoValue(f.type, f.value);
  const startDate = f.startsAt ? fromLocalInput(f.startsAt, tz) : null;
  const endDate = f.endsAt ? fromLocalInput(f.endsAt, tz) : null;
  const status = promoStatus({ isActive: f.isActive, startsAt: startDate, endsAt: endDate }, now);

  function changeType(type: PromoType) {
    if (type === f.type) return;
    setF((s) => ({ ...s, type, value: "" }));
    setErrors((e) => ({ ...e, value: undefined }));
  }

  function applyWeek() {
    const week = weekPreset(new Date(), tz);
    setF((s) => ({ ...s, title: WEEK_TITLE, startsAt: week.startsAt, endsAt: week.endsAt, isActive: true }));
    setErrors((e) => ({ ...e, title: undefined, startsAt: undefined, endsAt: undefined }));
  }

  function endIn(days: number) {
    const base = startDate && f.startsAt ? f.startsAt : toLocalInput(new Date(), tz);
    set("endsAt", addLocalDays(base, days, tz) ?? "");
    setErrors((e) => ({ ...e, endsAt: undefined }));
  }

  function validate(): PromoInput | null {
    const e: Partial<Record<keyof FormState, string>> = {};
    if (!f.title.trim()) e.title = "Scrivi il titolo: compare come etichetta in carta.";
    if (value == null) {
      e.value = f.type === "FIXED_PRICE" ? "Scrivi il prezzo promo, es. 30 o 29,50." : `Scrivi uno sconto da ${PERCENT_MIN} a ${PERCENT_MAX}.`;
    }
    if (f.startsAt && !startDate) e.startsAt = "Data non valida.";
    if (f.endsAt && !endDate) e.endsAt = "Data non valida.";
    else if (startDate && endDate && endDate.getTime() <= startDate.getTime()) e.endsAt = "La fine deve venire dopo l'inizio.";
    if (f.wineIds.length === 0) e.wineIds = "Scegli almeno un vino.";
    setErrors(e);
    if (Object.keys(e).length > 0) return null;
    return {
      title: f.title,
      type: f.type,
      value: value as number,
      scope: f.scope,
      startsAt: f.startsAt || null,
      endsAt: f.endsAt || null,
      isActive: f.isActive,
      wineIds: f.wineIds,
    };
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const input = validate();
    if (!input) {
      showToast({ message: "Controlla i campi segnati in rosso.", tone: "error" });
      return;
    }
    startTransition(async () => {
      const r = await savePromo(promo?.id ?? null, input);
      if (!r.ok) {
        showToast({ message: r.error, tone: "error" });
        return;
      }
      showToast({ message: savedMessage(status, startDate, tz, now), tone: "success" });
      router.push("/admin/promo");
    });
  }

  function remove() {
    if (!promo) return;
    startTransition(async () => {
      const r = await deletePromo(promo.id);
      setConfirmDelete(false);
      if (!r.ok) {
        showToast({ message: r.error, tone: "error" });
        return;
      }
      showToast({ message: "Promo eliminata." });
      router.replace("/admin/promo");
    });
  }

  return (
    <form onSubmit={submit} noValidate className="pb-6">
      <div className="mt-3 flex items-center justify-between gap-2">
        <Link href="/admin/promo" className="inline-flex h-11 items-center rounded-lg pr-2 text-[15px] font-medium text-stone-700">
          ← Promo
        </Link>
        <StatusPill status={status} />
      </div>
      <h1 className="mt-2 text-xl leading-tight font-semibold">{promo ? promo.title : "Nuova promo"}</h1>

      {!promo && (
        <button
          type="button"
          onClick={applyWeek}
          className="mt-3 flex min-h-14 w-full flex-col items-start justify-center rounded-xl border border-dashed border-stone-400 bg-white px-4 py-2 text-left hover:bg-stone-50"
        >
          <span className="text-[15px] font-semibold text-stone-900">Usa «{WEEK_TITLE}»</span>
          <span className="text-sm text-stone-600">Titolo pronto, da adesso a fra 7 giorni. Poi scegli il vino e il prezzo.</span>
        </button>
      )}

      <Card title="Promo">
        <Field label="Titolo" error={errors.title} hint={`Compare in carta come etichetta accanto al prezzo · ${f.title.trim().length}/${TITLE_MAX}`}>
          <Input value={f.title} onChange={(e) => set("title", e.target.value)} placeholder={`es. ${WEEK_TITLE}`} maxLength={TITLE_MAX} />
        </Field>
        <div>
          <span className="text-sm font-medium text-stone-800">Tipo</span>
          <div className="mt-1 flex gap-2" role="radiogroup" aria-label="Tipo di promo">
            {TYPES.map(([t, label]) => (
              <button key={t} type="button" role="radio" aria-checked={f.type === t} onClick={() => changeType(t)} className={segmentClass(f.type === t)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <Field
          label={f.type === "FIXED_PRICE" ? "Prezzo promo (€)" : "Sconto (%)"}
          error={errors.value}
          hint={
            f.type === "FIXED_PRICE"
              ? "Lo stesso prezzo in ogni listino in cui la promo vale."
              : "Sul prezzo del listino in corso, arrotondato all'euro (15% su € 35 → € 30)."
          }
        >
          <div className="relative w-40">
            <Input
              inputMode={f.type === "FIXED_PRICE" ? "decimal" : "numeric"}
              value={f.value}
              onChange={(e) => set("value", f.type === "PERCENT_OFF" ? e.target.value.replace(/\D/g, "").slice(0, 2) : e.target.value)}
              placeholder={f.type === "FIXED_PRICE" ? "es. 30" : "es. 15"}
              className={cn("text-lg font-semibold tabular-nums", f.type === "FIXED_PRICE" ? "pl-8" : "pr-9")}
            />
            <span className="pointer-events-none absolute inset-y-0 flex items-center text-stone-500" style={f.type === "FIXED_PRICE" ? { left: 12 } : { right: 12 }}>
              {f.type === "FIXED_PRICE" ? "€" : "%"}
            </span>
          </div>
        </Field>
        <div>
          <span className="text-sm font-medium text-stone-800">Vale per</span>
          <div className="mt-1 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Listino in cui vale la promo">
            {SCOPES.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={f.scope === s} onClick={() => set("scope", s)} className={cn(segmentClass(f.scope === s), "text-sm leading-tight")}>
                {PROMO_SCOPE_LABEL[s]}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <Card title={`Vini · ${selected.length === 1 ? "1 scelto" : `${selected.length} scelti`}`} description="Anteprima: prezzo di listino barrato e prezzo promo, per ogni listino in cui vale.">
        {errors.wineIds && selected.length === 0 && <p className="text-sm text-red-800">{errors.wineIds}</p>}
        {selected.length > 0 && (
          <ul className="-mx-4 divide-y divide-stone-100 border-y border-stone-100">
            {selected.map((w) => (
              <SelectedWine
                key={w.id}
                wine={w}
                preview={previewPromo(w, options.rules, { type: f.type, value, scope: f.scope })}
                onRemove={() => set("wineIds", f.wineIds.filter((id) => id !== w.id))}
              />
            ))}
          </ul>
        )}
        <Button variant="outline" className="w-full" onClick={() => setPicking(true)}>
          {selected.length === 0 ? "Scegli i vini" : "Aggiungi o togli vini"}
        </Button>
      </Card>

      <Card title="Quando">
        <div className="space-y-4">
          <Field label="Inizio" error={errors.startsAt} hint="Vuoto = da subito">
            <Input type="datetime-local" step={60} value={f.startsAt} onChange={(e) => set("startsAt", e.target.value)} className="tabular-nums" />
          </Field>
          <Field label="Fine" error={errors.endsAt} hint="Vuoto = finché non la spegni">
            <Input type="datetime-local" step={60} value={f.endsAt} onChange={(e) => set("endsAt", e.target.value)} className="tabular-nums" />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Fine rapida">
          {END_CHIPS.map((d) => (
            <button key={d} type="button" onClick={() => endIn(d)} className="inline-flex h-11 items-center rounded-full border border-stone-300 bg-white px-3.5 text-sm font-medium text-stone-800">
              Fine fra {d === 1 ? "1 giorno" : `${d} giorni`}
            </button>
          ))}
          {(f.startsAt || f.endsAt) && (
            <button
              type="button"
              onClick={() => setF((s) => ({ ...s, startsAt: "", endsAt: "" }))}
              className="inline-flex h-11 items-center rounded-full px-3 text-sm font-medium text-stone-700 underline"
            >
              Togli le date
            </button>
          )}
        </div>
        <p className={cn("rounded-lg px-3 py-2 text-sm", status === "EXPIRED" ? "bg-amber-50 text-amber-950" : "bg-stone-100 text-stone-800")}>
          {statusLine(status, f.scope, startDate, tz, now)}
          <span className="mt-0.5 block text-stone-600">{formatPromoWhen({ startsAt: startDate, endsAt: endDate }, tz, now)}.</span>
        </p>
        <Switch
          checked={f.isActive}
          onChange={(v) => set("isActive", v)}
          label="Attiva"
          description="Spenta = non compare in carta, anche dentro le date."
        />
      </Card>

      {promo && (
        <Card title="Elimina">
          <p className="text-sm text-stone-600">Per fermarla basta spegnerla. Le vendite già fatte tengono il prezzo pagato.</p>
          <Button variant="ghost" className="w-full text-red-800" disabled={pending} onClick={() => setConfirmDelete(true)}>
            Elimina promo
          </Button>
        </Card>
      )}

      <div className="sticky bottom-0 z-10 -mx-3 mt-4 border-t border-stone-200 bg-stone-50/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur">
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? "Salvataggio…" : promo ? "Salva modifiche" : "Crea promo"}
        </Button>
      </div>

      <WinePicker
        open={picking}
        onClose={() => setPicking(false)}
        options={options}
        selected={f.wineIds}
        onChange={(ids) => {
          set("wineIds", ids);
          if (ids.length > 0) setErrors((e) => ({ ...e, wineIds: undefined }));
        }}
      />

      <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Eliminare questa promo?" description="Non si può annullare.">
        <div className="space-y-2">
          <Button variant="destructive" size="lg" className="w-full" disabled={pending} onClick={remove}>
            Elimina promo
          </Button>
          <Button variant="outline" size="lg" className="w-full" onClick={() => setConfirmDelete(false)}>
            Annulla
          </Button>
        </div>
      </Sheet>
    </form>
  );
}

const SCOPE_WHEN: Record<PromoScope, string> = { BOTH: "", DINNER: ", solo durante la cena", LATE: ", solo durante il dopocena" };

function statusLine(status: PromoStatus, scope: PromoScope, startDate: Date | null, tz: string, now: Date): string {
  switch (status) {
    case "RUNNING":
      return `In corso: in carta appena salvi${SCOPE_WHEN[scope]}.`;
    case "SCHEDULED":
      return `Programmata: compare da sola ${startDate ? formatPromoDate(startDate, tz, now) : ""}${SCOPE_WHEN[scope]}.`;
    case "EXPIRED":
      return "La fine è già passata: in carta non comparirebbe. Sposta la data di fine.";
    case "OFF":
      return "Spenta: non compare in carta finché non la riattivi.";
  }
}

function savedMessage(status: PromoStatus, startDate: Date | null, tz: string, now: Date): string {
  if (status === "RUNNING") return "Promo salvata: già in carta.";
  if (status === "SCHEDULED" && startDate) return `Promo programmata: compare da sola ${formatPromoDate(startDate, tz, now)}.`;
  return "Promo salvata.";
}

function SelectedWine({
  wine,
  preview,
  onRemove,
}: {
  wine: PromoWineOption;
  preview: ReturnType<typeof previewPromo>;
  onRemove: () => void;
}) {
  const ignored = preview.some((p) => p.promoCents != null && !p.lowers);
  return (
    <li className="flex items-start gap-2 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs tracking-wide text-stone-600 uppercase">{wine.producer}</p>
        <p className="text-[15px] leading-snug font-medium text-stone-900">{wine.label}</p>
        <dl className="mt-1 space-y-0.5 text-sm">
          {preview.map((p) => (
            <div key={p.mode} className="flex items-baseline gap-2">
              <dt className="w-20 shrink-0 text-stone-600">{MODE_LABEL[p.mode]}</dt>
              <dd className="tabular-nums">
                {p.promoCents == null ? (
                  <span className="text-stone-800">{formatEuro(p.listCents)}</span>
                ) : p.lowers ? (
                  <>
                    <s className="text-stone-500">{formatEuro(p.listCents)}</s> <strong className="font-semibold text-emerald-800">{formatEuro(p.promoCents)}</strong>
                  </>
                ) : (
                  <span className="text-amber-900">
                    {formatEuro(p.listCents)} · la promo ({formatEuro(p.promoCents)}) non abbassa il prezzo
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
        {ignored && <p className="mt-1 text-xs text-amber-900">Dove non abbassa il prezzo, in carta resta il listino.</p>}
        {!wine.inCarta && <p className="mt-1 text-xs text-stone-600">Ora non è in carta (archiviato o esaurito): la promo si vedrà quando torna.</p>}
        {wine.otherPromos.length > 0 && (
          <p className="mt-1 text-xs text-stone-600">
            Anche in {wine.otherPromos.map((p) => `«${p.title}»`).join(", ")}: in carta vale il prezzo più basso.
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Togli ${wine.producer} ${wine.label}`}
        className="-mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </li>
  );
}

/** Scelta dei vini: ricerca e caselle, raggruppati per sezione. */
function WinePicker({
  open,
  onClose,
  options,
  selected,
  onChange,
}: {
  open: boolean;
  onClose: () => void;
  options: PromoFormOptions;
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const index = useMemo(() => new Map(options.wines.map((w) => [w.id, normalize(`${w.producer} ${w.label}`)])), [options.wines]);
  const chosen = new Set(selected);
  const visible = options.wines.filter((w) => !query.trim() || matches(index.get(w.id) ?? "", query));

  function toggle(id: string) {
    onChange(chosen.has(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  }

  return (
    <Sheet open={open} onClose={onClose} title="Scegli i vini" description={selected.length === 1 ? "1 scelto" : `${selected.length} scelti`}>
      <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cerca produttore o vino" enterKeyHint="search" aria-label="Cerca un vino" />
      <div className="-mx-4 mt-2 max-h-[55vh] overflow-y-auto overscroll-contain px-4">
        {options.sections.map((s) => {
          const wines = visible.filter((w) => w.sectionId === s.id);
          if (wines.length === 0) return null;
          return (
            <section key={s.id} aria-label={s.name}>
              <h3 className="sticky top-0 z-[1] bg-white pt-3 pb-1 text-xs font-semibold tracking-wide text-stone-600 uppercase">{s.name}</h3>
              <ul>
                {wines.map((w) => (
                  <li key={w.id}>
                    <label className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-stone-100 py-2">
                      <input type="checkbox" checked={chosen.has(w.id)} onChange={() => toggle(w.id)} className="h-5 w-5 shrink-0 accent-stone-900" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs text-stone-600">{w.producer}</span>
                        <span className={cn("block text-[15px] leading-snug", w.inCarta ? "text-stone-900" : "text-stone-500")}>
                          {w.label}
                          {!w.inCarta && <span className="ml-1.5 text-xs">· non in carta</span>}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm text-stone-700 tabular-nums">{formatEuro(w.priceCents)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        {visible.length === 0 && <p className="py-6 text-center text-stone-600">Nessun vino trovato.</p>}
      </div>
      <Button size="lg" className="mt-3 w-full" onClick={onClose}>
        Fatto · {selected.length === 1 ? "1 vino" : `${selected.length} vini`}
      </Button>
    </Sheet>
  );
}
