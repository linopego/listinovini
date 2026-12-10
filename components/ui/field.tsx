import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Etichetta, campo e testo d'aiuto in colonna. */
export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="text-sm font-medium text-stone-800">{label}</span>
      <span className="mt-1 block">{children}</span>
      {error ? (
        <span className="mt-1 block text-sm text-red-800">{error}</span>
      ) : (
        hint && <span className="mt-1 block text-xs text-stone-600">{hint}</span>
      )}
    </label>
  );
}

export function Card({ title, description, children, className }: { title: string; description?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("mt-4 rounded-xl border border-stone-200 bg-white p-4", className)}>
      <h2 className="text-base font-semibold text-stone-900">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-stone-600">{description}</p>}
      <div className="mt-3 space-y-4">{children}</div>
    </section>
  );
}

export const textareaClass =
  "block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base text-stone-900 outline-none placeholder:text-stone-500 focus:border-stone-900 focus:ring-2 focus:ring-stone-900/10";

export const selectClass = "block h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-base text-stone-900";

/** Pulsante di una scelta a segmenti (role="radio"): uno solo attivo, tutti larghi uguali. */
export const segmentClass = (active: boolean) =>
  cn(
    "min-h-12 flex-1 rounded-lg border px-2 text-[15px] font-medium",
    active ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 bg-white text-stone-800",
  );
