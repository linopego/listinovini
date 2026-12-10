"use client";

import { useOptimistic, useState, useTransition } from "react";
import { setListMode } from "@/app/admin/(retro)/actions";
import { Sheet } from "@/components/ui/sheet";
import { showToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import type { ListStatus } from "@/lib/retro";

const LABEL = { DINNER: "Cena", LATE: "Dopocena" } as const;

/**
 * Listino attivo in testa a ogni pagina del retro ("Cena · auto", "Dopocena · forzato").
 * Per gli admin è anche il comando rapido per forzarlo.
 */
export function ListModeSwitch({
  status,
  isAdmin,
  lateStartsAt,
  lateEndsAt,
}: {
  status: ListStatus;
  isAdmin: boolean;
  lateStartsAt: string;
  lateEndsAt: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(status);

  const late = optimistic.mode === "LATE";
  const text = (
    <>
      <span className={cn("h-2 w-2 shrink-0 rounded-full", late ? "bg-amber-300" : "bg-amber-700")} aria-hidden />
      <span className="flex flex-col items-start leading-none">
        <span className="text-[15px] font-semibold">{LABEL[optimistic.mode]}</span>
        <span className={cn("mt-0.5 text-xs", late ? "text-stone-300" : "text-stone-600")}>
          {optimistic.forced ? "forzato" : "auto"}
        </span>
      </span>
    </>
  );
  const pill = cn(
    "inline-flex h-11 items-center gap-2 rounded-full pr-2.5 pl-3 whitespace-nowrap",
    late ? "bg-stone-900 text-amber-100" : "bg-amber-50 text-stone-900 ring-1 ring-amber-200",
    pending && "opacity-70",
  );

  if (!isAdmin) {
    return (
      <p className={pill} aria-label={`Listino attivo: ${LABEL[status.mode]}, ${status.forced ? "forzato" : "automatico"}`}>
        {text}
      </p>
    );
  }

  function choose(listMode: ListStatus["listMode"]) {
    setOpen(false);
    if (listMode === optimistic.listMode) return;
    startTransition(async () => {
      setOptimistic({
        listMode,
        mode: listMode === "AUTO" ? optimistic.mode : listMode,
        forced: listMode !== "AUTO",
      });
      const result = await setListMode(listMode);
      showToast(
        result.ok ? { message: `Listino: ${result.label}` } : { message: result.error, tone: "error" },
      );
    });
  }

  const options = [
    { value: "AUTO", title: "Automatico", detail: `Cena, poi Dopocena dalle ${lateStartsAt} alle ${lateEndsAt}` },
    { value: "DINNER", title: "Cena", detail: "Forzato: tema chiaro, prezzi cena" },
    { value: "LATE", title: "Dopocena", detail: "Forzato: tema scuro, prezzi dopocena" },
  ] as const;

  return (
    <>
      <button
        type="button"
        className={pill}
        onClick={() => setOpen(true)}
        aria-label={`Listino attivo: ${LABEL[optimistic.mode]}, ${optimistic.forced ? "forzato" : "automatico"}. Cambia`}
      >
        {text}
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Listino della vetrina" description="Vale subito per chi apre la carta.">
        <div className="space-y-2" role="radiogroup" aria-label="Listino">
          {options.map((o) => {
            const selected = optimistic.listMode === o.value;
            return (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => choose(o.value)}
                className={cn(
                  "flex min-h-16 w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left",
                  selected ? "border-stone-900 bg-stone-900 text-white" : "border-stone-200 bg-white hover:bg-stone-50",
                )}
              >
                <span>
                  <span className="block text-base font-semibold">{o.title}</span>
                  <span className={cn("block text-sm", selected ? "text-stone-300" : "text-stone-600")}>{o.detail}</span>
                </span>
                {selected && (
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
                    <path d="M5 12l5 5 9-11" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      </Sheet>
    </>
  );
}
