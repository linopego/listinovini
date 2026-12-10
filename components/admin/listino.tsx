"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useOptimistic, useState, useTransition } from "react";
import { applyBulkPrice, moveWine, setWineFlag, setWinePrice } from "@/app/admin/(retro)/listino/actions";
import { Button } from "@/components/ui/button";
import { ArrowIcon, EyeIcon, StarIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { showToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatEuro, latePrice } from "@/lib/listino";
import { BULK_MIN_CENTS, bulkPrice, euroInput, parseEuro, type BulkChange } from "@/lib/prezzi";
import type { ListinoSectionAdmin, ListinoWineAdmin, PriceRulesView } from "@/lib/retro";
import { haystack, matches } from "@/lib/search";

type Patch = { id: string } & Partial<Pick<ListinoWineAdmin, "priceCents" | "isActive" | "featured">>;
type Mode = "normal" | "select" | "reorder";

const fullName = (w: ListinoWineAdmin) => `${w.producer} ${w.label}`;
const sectionName = (s: ListinoSectionAdmin) => [s.title, s.subtitle].filter(Boolean).join(" · ");

/** Listino (punto 7.4): prezzi e interruttori in riga, riordino, modifica prezzi in blocco. */
export function Listino({
  sections,
  wines,
  rules,
}: {
  sections: ListinoSectionAdmin[];
  wines: ListinoWineAdmin[];
  rules: PriceRulesView;
}) {
  const [pending, startTransition] = useTransition();
  const [items, patch] = useOptimistic(wines, (state: ListinoWineAdmin[], p: Patch) =>
    state.map((w) => (w.id === p.id ? { ...w, ...p } : w)),
  );
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [tab, setTab] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("normal");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);

  const tabs = useMemo(() => [...new Set(sections.map((s) => s.title))], [sections]);
  const sectionById = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections]);
  const index = useMemo(() => new Map(wines.map((w) => [w.id, haystack({ ...w, name: w.label })])), [wines]);

  const visible = items.filter(
    (w) =>
      (!tab || sectionById.get(w.sectionId)?.title === tab) &&
      (!deferredQuery.trim() || matches(index.get(w.id) ?? "", deferredQuery)),
  );
  const groups = sections
    .filter((s) => !tab || s.title === tab)
    .map((s) => ({ section: s, wines: visible.filter((w) => w.sectionId === s.id), all: items.filter((w) => w.sectionId === s.id) }))
    .filter((g) => g.wines.length > 0 || (!deferredQuery.trim() && mode === "normal"));

  function savePrice(wine: ListinoWineAdmin, priceCents: number) {
    startTransition(async () => {
      patch({ id: wine.id, priceCents });
      const r = await setWinePrice(wine.id, priceCents);
      showToast(
        r.ok
          ? { message: `${fullName(wine)}: ${formatEuro(wine.priceCents)} → ${formatEuro(r.priceCents)}` }
          : { message: r.error, tone: "error" },
      );
    });
  }

  function toggle(wine: ListinoWineAdmin, flag: "isActive" | "featured") {
    const value = !wine[flag];
    startTransition(async () => {
      patch({ id: wine.id, [flag]: value });
      const r = await setWineFlag(wine.id, flag, value);
      if (!r.ok) {
        showToast({ message: r.error, tone: "error" });
        return;
      }
      const what =
        flag === "isActive" ? (value ? "di nuovo visibile in carta" : "nascosto dalla carta") : value ? "in evidenza" : "tolto dall'evidenza";
      showToast({ message: `${fullName(wine)}: ${what}` });
    });
  }

  function move(wine: ListinoWineAdmin, dir: "up" | "down") {
    startTransition(async () => {
      const r = await moveWine(wine.id, dir);
      if (!r.ok) showToast({ message: r.error, tone: "error" });
    });
  }

  function toggleSelected(ids: string[], on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  function changeMode(next: Mode) {
    setMode((m) => (m === next ? "normal" : next));
    setSelected(new Set());
  }

  return (
    <div>
      <div className="sticky top-14 z-10 -mx-3 border-b border-stone-200 bg-stone-50/95 px-3 pt-3 pb-2 backdrop-blur">
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor="cerca-listino" className="sr-only">
              Cerca un vino
            </label>
            <Input
              id="cerca-listino"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cerca un vino"
              autoComplete="off"
              enterKeyHint="search"
              className="h-12"
            />
          </div>
          <Link
            href="/admin/listino/nuovo"
            className="inline-flex h-12 shrink-0 items-center rounded-lg bg-stone-900 px-4 text-[15px] font-medium text-white"
          >
            Nuovo vino
          </Link>
        </div>
        <div className="-mx-3 mt-2 flex gap-1.5 overflow-x-auto px-3 [scrollbar-width:none]" role="toolbar" aria-label="Sezioni">
          {[null, ...tabs].map((t) => (
            <Chip key={t ?? "tutti"} active={tab === t} onClick={() => setTab(t)}>
              {t ?? "Tutti"}
            </Chip>
          ))}
        </div>
      </div>

      <div className="-mx-3 mt-3 flex gap-1.5 overflow-x-auto px-3 [scrollbar-width:none]" role="toolbar" aria-label="Strumenti">
        <Button variant="outline" size="sm" onClick={() => setBulkOpen(true)}>
          Prezzi in blocco
        </Button>
        <Button variant={mode === "select" ? "default" : "outline"} size="sm" aria-pressed={mode === "select"} onClick={() => changeMode("select")}>
          Seleziona
        </Button>
        <Button variant={mode === "reorder" ? "default" : "outline"} size="sm" aria-pressed={mode === "reorder"} onClick={() => changeMode("reorder")}>
          Riordina
        </Button>
        <Link
          href="/admin/listino/sezioni"
          className="inline-flex h-11 shrink-0 items-center rounded-lg border border-stone-300 bg-white px-3 text-sm font-medium text-stone-900"
        >
          Sezioni
        </Link>
      </div>
      <p className="mt-2 px-1 text-xs text-stone-600">
        Prezzo cena modificabile in riga; sotto, il prezzo dopocena che ne risulta (con * se è forzato nella scheda).
      </p>

      {groups.length === 0 ? (
        <p className="py-16 text-center text-stone-600">Nessun vino corrisponde alla ricerca.</p>
      ) : (
        groups.map(({ section, wines: list, all }) => {
          const allSelected = list.length > 0 && list.every((w) => selected.has(w.id));
          return (
            <section key={section.id} aria-labelledby={`l-${section.id}`} className="mt-5">
              <div className="flex min-h-11 items-end justify-between gap-2 px-1">
                <h2 id={`l-${section.id}`} className="text-xs font-semibold tracking-wider text-stone-600 uppercase">
                  {section.title}
                  {section.subtitle && <span className="font-normal normal-case"> · {section.subtitle}</span>}
                  <span className="font-normal normal-case"> · {all.length}</span>
                </h2>
                {mode === "select" && list.length > 0 && (
                  <Button size="sm" variant="ghost" onClick={() => toggleSelected(list.map((w) => w.id), !allSelected)}>
                    {allSelected ? "Deseleziona" : "Seleziona tutti"}
                  </Button>
                )}
                {mode === "normal" && (
                  <Link
                    href={`/admin/listino/nuovo?sezione=${section.id}`}
                    className="inline-flex h-11 items-center rounded-lg px-2 text-sm font-medium text-stone-700 hover:bg-stone-100"
                  >
                    + Aggiungi
                  </Link>
                )}
              </div>
              {list.length === 0 ? (
                <p className="mt-1.5 rounded-xl border border-dashed border-stone-300 px-4 py-4 text-sm text-stone-600">Nessun vino in questa sezione.</p>
              ) : (
                <ul className="mt-1.5 divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
                  {list.map((w) => {
                    const pos = all.findIndex((x) => x.id === w.id);
                    return (
                      <li key={w.id} id={`w-${w.id}`} className={cn("flex items-center gap-2 py-2 pr-2 pl-3", !w.isActive && "bg-stone-100")}>
                        {mode === "select" && (
                          <label className="-ml-1 flex h-11 w-9 shrink-0 cursor-pointer items-center justify-center">
                            <input
                              type="checkbox"
                              checked={selected.has(w.id)}
                              onChange={(e) => toggleSelected([w.id], e.target.checked)}
                              className="h-5 w-5 accent-stone-900"
                              aria-label={`Seleziona ${fullName(w)}`}
                            />
                          </label>
                        )}
                        <Link href={`/admin/listino/${w.id}`} className="min-h-11 min-w-0 flex-1">
                          <span className="block truncate text-xs tracking-wide text-stone-600 uppercase">{w.producer}</span>
                          <span className={cn("line-clamp-2 block text-[15px] leading-snug font-medium", w.isActive ? "text-stone-900" : "text-stone-600")}>
                            {w.label}
                          </span>
                          {!w.isActive && <span className="mt-0.5 inline-block rounded bg-stone-200 px-1.5 py-0.5 text-xs font-medium text-stone-700">Nascosto</span>}
                        </Link>
                        {mode === "reorder" ? (
                          <div className="flex shrink-0 gap-1">
                            <Button variant="outline" size="icon" disabled={pending || pos <= 0} onClick={() => move(w, "up")} aria-label={`Sposta su: ${fullName(w)}`}>
                              <ArrowIcon dir="up" />
                            </Button>
                            <Button
                              variant="outline"
                              size="icon"
                              disabled={pending || pos >= all.length - 1}
                              onClick={() => move(w, "down")}
                              aria-label={`Sposta giù: ${fullName(w)}`}
                            >
                              <ArrowIcon dir="down" />
                            </Button>
                          </div>
                        ) : (
                          <>
                            <PriceField key={`${w.id}:${w.priceCents}`} wine={w} rules={rules} onSave={(c) => savePrice(w, c)} />
                            <div className="flex shrink-0">
                              <button
                                type="button"
                                aria-pressed={w.isActive}
                                aria-label={`Visibile in carta: ${fullName(w)}`}
                                onClick={() => toggle(w, "isActive")}
                                className={cn(
                                  "inline-flex h-11 w-11 items-center justify-center rounded-lg",
                                  w.isActive ? "text-stone-900 hover:bg-stone-100" : "text-stone-400 hover:bg-stone-200",
                                )}
                              >
                                <EyeIcon off={!w.isActive} />
                              </button>
                              <button
                                type="button"
                                aria-pressed={w.featured}
                                aria-label={`In evidenza: ${fullName(w)}`}
                                onClick={() => toggle(w, "featured")}
                                className={cn(
                                  "inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-stone-100",
                                  w.featured ? "text-amber-600" : "text-stone-400",
                                )}
                              >
                                <StarIcon filled={w.featured} />
                              </button>
                            </div>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })
      )}

      {mode === "select" && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center gap-2">
            <p className="min-w-0 flex-1 text-sm text-stone-700">
              {selected.size === 0 ? "Tocca i vini da modificare" : selected.size === 1 ? "1 vino selezionato" : `${selected.size} vini selezionati`}
            </p>
            <Button variant="ghost" onClick={() => changeMode("select")}>
              Fine
            </Button>
            <Button disabled={selected.size === 0} onClick={() => setBulkOpen(true)}>
              Prezzi
            </Button>
          </div>
        </div>
      )}

      <Sheet open={bulkOpen} onClose={() => setBulkOpen(false)} title="Modifica prezzi in blocco" description="Arrotondati ai 5 €. Anteprima prima di confermare.">
        {bulkOpen && (
          <BulkForm
            sections={sections}
            wines={items}
            selectedIds={[...selected]}
            defaultSectionId={groups[0]?.section.id ?? sections[0]?.id}
            onDone={(changed) => {
              setBulkOpen(false);
              if (changed > 0) {
                setSelected(new Set());
                setMode("normal");
              }
            }}
          />
        )}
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

/** Prezzo cena modificabile in riga; sotto, il dopocena che ne risulta. Si salva uscendo dal campo o con Invio. */
function PriceField({ wine, rules, onSave }: { wine: ListinoWineAdmin; rules: PriceRulesView; onSave: (cents: number) => void }) {
  const [text, setText] = useState(euroInput(wine.priceCents));
  const parsed = parseEuro(text);
  const late = latePrice({ priceCents: parsed ?? wine.priceCents, latePriceCents: wine.latePriceCents }, rules);

  function commit() {
    if (parsed === wine.priceCents) return setText(euroInput(wine.priceCents));
    if (parsed === null || parsed < 100) {
      setText(euroInput(wine.priceCents));
      showToast({ message: "Prezzo non valido: scrivi un importo come 55 o 55,50.", tone: "error" });
      return;
    }
    onSave(parsed);
  }

  return (
    <div className="w-[88px] shrink-0">
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-stone-500" aria-hidden>
          €
        </span>
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          aria-label={`Prezzo cena: ${wine.producer} ${wine.label}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              setText(euroInput(wine.priceCents));
              requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
            }
          }}
          className={cn(
            "h-11 w-full rounded-lg border bg-white pr-2 pl-6 text-right text-[17px] font-semibold text-stone-900 tabular-nums outline-none",
            "focus:border-stone-900 focus:ring-2 focus:ring-stone-900/10",
            parsed === null && text.trim() ? "border-red-500" : "border-stone-300",
          )}
        />
      </div>
      <p className="mt-0.5 text-right text-[11px] leading-tight text-stone-600 tabular-nums">
        dopo {formatEuro(late)}
        {wine.latePriceCents != null && "*"}
      </p>
    </div>
  );
}

function BulkForm({
  sections,
  wines,
  selectedIds,
  defaultSectionId,
  onDone,
}: {
  sections: ListinoSectionAdmin[];
  wines: ListinoWineAdmin[];
  selectedIds: string[];
  defaultSectionId: string | undefined;
  onDone: (changed: number) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [scope, setScope] = useState<string>(selectedIds.length > 0 ? "selection" : (defaultSectionId ?? ""));
  const [sign, setSign] = useState<1 | -1>(1);
  const [unit, setUnit] = useState<"amount" | "percent">("percent");
  const [valueText, setValueText] = useState("");

  const affected = scope === "selection" ? wines.filter((w) => selectedIds.includes(w.id)) : wines.filter((w) => w.sectionId === scope);
  const value = unit === "amount" ? parseEuro(valueText) : Number(valueText.replace(",", "."));
  const valid = value != null && Number.isFinite(value) && value > 0 && (unit === "amount" || value <= (sign < 0 ? 90 : 300));
  const change: BulkChange | null = valid ? { kind: unit, delta: sign * (value as number) } : null;

  const preview = change
    ? affected.map((w) => {
        const price = bulkPrice(w.priceCents, change);
        const late = w.latePriceCents == null ? null : bulkPrice(w.latePriceCents, change);
        return { wine: w, price, late, error: price < BULK_MIN_CENTS || (late != null && late < BULK_MIN_CENTS) };
      })
    : [];
  const changed = preview.filter((p) => p.price !== p.wine.priceCents || p.late !== p.wine.latePriceCents);
  const errors = preview.filter((p) => p.error);

  function apply() {
    if (!change) return;
    const body =
      scope === "selection"
        ? { scope: { kind: "selection" as const, wineIds: selectedIds }, change }
        : { scope: { kind: "section" as const, sectionId: scope }, change };
    startTransition(async () => {
      const r = await applyBulkPrice(body);
      if (!r.ok) {
        showToast({ message: r.error, tone: "error" });
        return;
      }
      showToast({ message: r.changed === 1 ? "Prezzo aggiornato su 1 vino" : `Prezzi aggiornati su ${r.changed} vini`, tone: "success" });
      onDone(r.changed);
    });
  }

  const segment = (active: boolean) =>
    cn("h-12 flex-1 rounded-lg border text-base font-medium", active ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 bg-white text-stone-800");

  return (
    <div className="space-y-4">
      <label className="block">
        <span className="text-sm font-medium text-stone-700">Su quali vini</span>
        <select
          value={scope}
          onChange={(e) => setScope(e.target.value)}
          className="mt-1 block h-12 w-full rounded-lg border border-stone-300 bg-white px-3 text-base"
        >
          {selectedIds.length > 0 && <option value="selection">Vini selezionati ({selectedIds.length})</option>}
          {sections.map((s) => (
            <option key={s.id} value={s.id}>
              {sectionName(s)} ({wines.filter((w) => w.sectionId === s.id).length})
            </option>
          ))}
        </select>
      </label>
      <div className="flex gap-2" role="radiogroup" aria-label="Aumenta o diminuisci">
        <button type="button" role="radio" aria-checked={sign > 0} className={segment(sign > 0)} onClick={() => setSign(1)}>
          Aumenta
        </button>
        <button type="button" role="radio" aria-checked={sign < 0} className={segment(sign < 0)} onClick={() => setSign(-1)}>
          Diminuisci
        </button>
      </div>
      <div className="flex gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Valore</span>
          <Input
            inputMode="decimal"
            value={valueText}
            onChange={(e) => setValueText(e.target.value)}
            placeholder={unit === "amount" ? "es. 5" : "es. 10"}
            className="h-12 text-lg tabular-nums"
          />
        </label>
        <div className="flex w-36 gap-2" role="radiogroup" aria-label="Unità">
          <button type="button" role="radio" aria-checked={unit === "percent"} className={segment(unit === "percent")} onClick={() => setUnit("percent")}>
            %
          </button>
          <button type="button" role="radio" aria-checked={unit === "amount"} className={segment(unit === "amount")} onClick={() => setUnit("amount")}>
            €
          </button>
        </div>
      </div>

      {change && (
        <div>
          <p className="text-sm font-medium text-stone-800">
            Anteprima: {changed.length === 1 ? "cambia 1 prezzo" : `cambiano ${changed.length} prezzi`} su {affected.length}
          </p>
          <ul className="mt-2 max-h-56 divide-y divide-stone-100 overflow-y-auto rounded-lg border border-stone-200 text-sm">
            {preview.map(({ wine, price, late, error }) => (
              <li key={wine.id} className={cn("flex items-baseline justify-between gap-3 px-3 py-2", error && "bg-red-50")}>
                <span className="min-w-0 truncate text-stone-800">{fullName(wine)}</span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="text-stone-500">{formatEuro(wine.priceCents)}</span> →{" "}
                  <strong className={error ? "text-red-800" : "text-stone-900"}>{formatEuro(price)}</strong>
                  {late != null && (
                    <span className="block text-xs text-stone-500">
                      dopo* {formatEuro(wine.latePriceCents ?? 0)} → {formatEuro(late)}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {errors.length > 0 && <p className="mt-2 text-sm text-red-800">Alcuni prezzi scenderebbero sotto € 5: riduci la modifica.</p>}
          <p className="mt-2 text-xs text-stone-600">I prezzi dopocena calcolati con la regola seguono da soli; quelli forzati (*) cambiano allo stesso modo.</p>
        </div>
      )}

      <Button size="lg" className="w-full" disabled={!change || pending || changed.length === 0 || errors.length > 0} onClick={apply}>
        {pending ? "Salvataggio…" : changed.length > 0 ? `Applica a ${changed.length} ${changed.length === 1 ? "vino" : "vini"}` : "Applica"}
      </Button>
    </div>
  );
}
