"use client";

import { cn } from "@/lib/cn";

/** Interruttore sì/no con etichetta e descrizione; tutta la riga è toccabile (≥ 44 px). */
export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-12 w-full items-center justify-between gap-4 rounded-lg py-1 text-left disabled:opacity-50"
    >
      <span className="min-w-0">
        <span className="block text-base font-medium text-stone-900">{label}</span>
        {description && <span className="block text-sm text-stone-600">{description}</span>}
      </span>
      <span
        aria-hidden
        className={cn(
          "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors",
          checked ? "bg-stone-900" : "bg-stone-300",
        )}
      >
        <span className={cn("h-6 w-6 rounded-full bg-white shadow transition-transform", checked ? "translate-x-[22px]" : "translate-x-0.5")} />
      </span>
    </button>
  );
}
