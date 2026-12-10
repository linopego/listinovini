"use client";

import { useEffect, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";

/*
 * Avvisi brevi in basso. Lo stato vive fuori da React (store esterno): così un avviso
 * compare subito anche quando nasce dentro una transizione ancora in corso.
 */
export type ToastAction = { label: string; onClick: () => void; disabled?: boolean };
export type ToastData = {
  id: number;
  message: string;
  tone?: "default" | "error" | "success";
  action?: ToastAction;
  /** Durata in ms; dopo questo tempo l'avviso sparisce. */
  duration?: number;
};

let toasts: ToastData[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function showToast(data: Omit<ToastData, "id">): number {
  const id = nextId++;
  // Un avviso alla volta: quello nuovo sostituisce il precedente (come in un telefono).
  toasts = [{ id, duration: 5000, ...data }];
  emit();
  return id;
}

export function updateToast(id: number, data: Partial<Omit<ToastData, "id">>) {
  if (!toasts.some((t) => t.id === id)) return;
  toasts = toasts.map((t) => (t.id === id ? { ...t, ...data } : t));
  emit();
}

export function dismissToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const getSnapshot = () => toasts;
const NO_TOASTS: ToastData[] = [];
const getServerSnapshot = () => NO_TOASTS;

export function Toaster() {
  const items = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      role="status"
      aria-live="polite"
      data-toaster=""
    >
      {items.map((t) => (
        <ToastItem key={t.id} toast={t} />
      ))}
    </div>
  );
}

function ToastItem({ toast }: { toast: ToastData }) {
  const { id, duration, message } = toast;
  useEffect(() => {
    if (!duration) return;
    const timer = setTimeout(() => dismissToast(id), duration);
    return () => clearTimeout(timer);
  }, [id, duration, message]);

  return (
    <div
      className={cn(
        "pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-xl py-1.5 pr-1.5 pl-4 text-base shadow-lg",
        toast.tone === "error" ? "bg-red-800 text-white" : "bg-stone-900 text-white",
      )}
    >
      <p className="min-w-0 flex-1 py-2 leading-snug">{message}</p>
      {toast.action && (
        <button
          type="button"
          disabled={toast.action.disabled}
          onClick={() => {
            toast.action?.onClick();
          }}
          className="h-11 shrink-0 rounded-lg px-4 font-semibold text-amber-200 hover:bg-white/10 disabled:opacity-50"
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={() => dismissToast(id)}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-white/70 hover:bg-white/10"
        aria-label="Chiudi avviso"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}
