"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { setPromoActive } from "@/app/admin/(retro)/promo/actions";
import { showToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { PROMO_SCOPE_LABEL, PROMO_STATUS_LABEL, promoStatus, promoValueLabel, type PromoStatus } from "@/lib/promo";
import type { PromoListItem } from "@/lib/retro";

const GROUPS: { status: PromoStatus; title: string }[] = [
  { status: "RUNNING", title: "In corso" },
  { status: "SCHEDULED", title: "Programmate" },
  { status: "OFF", title: "Disattivate" },
  { status: "EXPIRED", title: "Scadute" },
];

export const STATUS_PILL: Record<PromoStatus, string> = {
  RUNNING: "bg-emerald-100 text-emerald-900",
  SCHEDULED: "bg-sky-100 text-sky-900",
  OFF: "bg-stone-200 text-stone-700",
  EXPIRED: "bg-stone-100 text-stone-500",
};

export function StatusPill({ status }: { status: PromoStatus }) {
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold", STATUS_PILL[status])}>
      {PROMO_STATUS_LABEL[status]}
    </span>
  );
}

/** Elenco delle promo con stato (punto 7.5): in corso, programmate, disattivate, scadute. */
export function PromoList({ promos }: { promos: PromoListItem[] }) {
  const [pending, startTransition] = useTransition();
  // Spegnere o riaccendere cambia subito lo stato; il server poi rimanda l'elenco aggiornato.
  const [items, setOptimistic] = useOptimistic(promos, (list, change: { id: string; isActive: boolean }) =>
    list.map((p) => {
      if (p.id !== change.id) return p;
      const dates = { startsAt: p.startsAt ? new Date(p.startsAt) : null, endsAt: p.endsAt ? new Date(p.endsAt) : null };
      return { ...p, isActive: change.isActive, status: promoStatus({ ...dates, isActive: change.isActive }, new Date()) };
    }),
  );

  function toggle(p: PromoListItem) {
    const next = !p.isActive;
    startTransition(async () => {
      setOptimistic({ id: p.id, isActive: next });
      const r = await setPromoActive(p.id, next);
      if (!r.ok) {
        showToast({ message: r.error, tone: "error" });
        return;
      }
      showToast({ message: next ? `«${p.title}» riattivata.` : `«${p.title}» spenta: non compare più in carta.` });
    });
  }

  return (
    <div className="pb-6">
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Link
          href="/admin/promo/nuova?preset=settimana"
          className="inline-flex min-h-14 flex-col items-start justify-center rounded-xl bg-stone-900 px-3 py-2 text-white"
        >
          <span className="text-[15px] font-semibold">Vino della settimana</span>
          <span className="text-xs text-stone-300">7 giorni da oggi</span>
        </Link>
        <Link
          href="/admin/promo/nuova"
          className="inline-flex min-h-14 flex-col items-start justify-center rounded-xl border border-stone-300 bg-white px-3 py-2 text-stone-900"
        >
          <span className="text-[15px] font-semibold">Nuova promo</span>
          <span className="text-xs text-stone-600">Prezzo fisso o sconto</span>
        </Link>
      </div>
      <p className="mt-2 px-1 text-sm text-stone-600">
        In carta: prezzo di listino barrato, prezzo promo accanto e il titolo come etichetta. Le promo programmate compaiono e spariscono da sole.
      </p>

      {items.length === 0 && (
        <div className="mt-6 rounded-xl border border-dashed border-stone-300 bg-white px-4 py-8 text-center text-stone-600">
          Nessuna promo per ora.
        </div>
      )}

      {GROUPS.map(({ status, title }) => {
        const group = items.filter((p) => p.status === status);
        if (group.length === 0) return null;
        const list = (
          <ul className="mt-2 space-y-2">
            {group.map((p) => (
              <PromoCard key={p.id} promo={p} pending={pending} onToggle={() => toggle(p)} />
            ))}
          </ul>
        );
        if (status === "EXPIRED") {
          return (
            <details key={status} className="mt-5 group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-1 text-xs font-semibold tracking-wide text-stone-600 uppercase">
                <span className="transition-transform group-open:rotate-90" aria-hidden>
                  ›
                </span>
                {title} · {group.length}
              </summary>
              {list}
            </details>
          );
        }
        return (
          <section key={status} className="mt-5" aria-label={title}>
            <h2 className="px-1 text-xs font-semibold tracking-wide text-stone-600 uppercase">
              {title} · {group.length}
            </h2>
            {list}
          </section>
        );
      })}
    </div>
  );
}

function PromoCard({ promo: p, pending, onToggle }: { promo: PromoListItem; pending: boolean; onToggle: () => void }) {
  const shown = p.wines.slice(0, 3);
  const more = p.wines.length - shown.length;
  return (
    <li className={cn("overflow-hidden rounded-xl border border-stone-200 bg-white", p.status === "EXPIRED" && "opacity-75")}>
      <Link href={`/admin/promo/${p.id}`} className="block px-4 pt-3 pb-2 hover:bg-stone-50">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-base leading-snug font-semibold text-stone-900">{p.title}</p>
            <p className="mt-0.5 text-sm text-stone-700">
              <strong className="font-semibold text-stone-900 tabular-nums">{promoValueLabel(p)}</strong> · {PROMO_SCOPE_LABEL[p.scope]}
            </p>
          </div>
          <StatusPill status={p.status} />
        </div>
        <p className="mt-1 text-sm text-stone-600">{p.when}</p>
        <ul className="mt-2 space-y-0.5 text-sm text-stone-800">
          {shown.map((w, i) => (
            <li key={i} className="truncate">
              {w}
            </li>
          ))}
          {more > 0 && <li className="text-stone-600">e altri {more}</li>}
        </ul>
      </Link>
      {p.status !== "EXPIRED" && (
        <button
          type="button"
          role="switch"
          aria-checked={p.isActive}
          aria-label={`Attiva: ${p.title}`}
          disabled={pending}
          onClick={onToggle}
          className="flex min-h-12 w-full items-center justify-between gap-3 border-t border-stone-100 px-4 text-left text-sm font-medium text-stone-800 disabled:opacity-60"
        >
          {p.isActive ? "Attiva" : "Spenta"}
          <span aria-hidden className={cn("relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors", p.isActive ? "bg-stone-900" : "bg-stone-300")}>
            <span className={cn("h-6 w-6 rounded-full bg-white shadow transition-transform", p.isActive ? "translate-x-[22px]" : "translate-x-0.5")} />
          </span>
        </button>
      )}
    </li>
  );
}
