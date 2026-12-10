"use client";

import Link from "next/link";
import { useState, useTransition, type FormEvent } from "react";
import { createSection, deleteSection, moveSection, updateSection } from "@/app/admin/(retro)/listino/actions";
import { Button } from "@/components/ui/button";
import { Card, Field } from "@/components/ui/field";
import { ArrowIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { showToast } from "@/components/ui/toast";
import type { ListinoSectionAdmin } from "@/lib/retro";

type Result = { ok: true } | { ok: false; error: string };

/** Sezioni della carta: crea, rinomina, riordina, elimina se vuota (punto 7.4). */
export function Sezioni({ sections }: { sections: ListinoSectionAdmin[] }) {
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState<string | null>(null);
  const titles = [...new Set(sections.map((s) => s.title))];

  function act(call: () => Promise<Result>, success?: string, after?: () => void) {
    startTransition(async () => {
      const r = await call();
      if (!r.ok) {
        showToast({ message: r.error, tone: "error" });
        return;
      }
      if (success) showToast({ message: success, tone: "success" });
      after?.();
    });
  }

  return (
    <div className="pb-6">
      <Link href="/admin/listino" className="mt-3 inline-flex h-11 items-center rounded-lg pr-2 text-[15px] font-medium text-stone-700">
        ← Listino
      </Link>
      <h1 className="mt-1 text-xl font-semibold">Sezioni</h1>
      <p className="mt-1 text-[15px] leading-relaxed text-stone-700">
        Il titolo è la scheda in carta (Bollicine, Bianchi, Rossi). Sezioni una dopo l&apos;altra con lo stesso titolo stanno sotto la stessa scheda;
        il sottotitolo le distingue.
      </p>

      <ul className="mt-4 divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
        {sections.map((s, i) => (
          <li key={s.id} className="px-3 py-2">
            {editing === s.id ? (
              <SectionForm
                titles={titles}
                initial={s}
                submitLabel="Salva"
                pending={pending}
                onCancel={() => setEditing(null)}
                onSubmit={(data) => act(() => updateSection(s.id, data), "Sezione rinominata.", () => setEditing(null))}
              />
            ) : (
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-stone-900">{s.title}</p>
                  <p className="text-sm text-stone-600">
                    {s.subtitle ?? "senza sottotitolo"} · {s.wineCount === 1 ? "1 vino" : `${s.wineCount} vini`}
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setEditing(s.id)}>
                  Rinomina
                </Button>
                <Button variant="outline" size="icon" disabled={pending || i === 0} onClick={() => act(() => moveSection(s.id, "up"))} aria-label={`Sposta su: ${s.title} ${s.subtitle ?? ""}`}>
                  <ArrowIcon dir="up" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  disabled={pending || i === sections.length - 1}
                  onClick={() => act(() => moveSection(s.id, "down"))}
                  aria-label={`Sposta giù: ${s.title} ${s.subtitle ?? ""}`}
                >
                  <ArrowIcon dir="down" />
                </Button>
              </div>
            )}
            {editing === s.id && s.wineCount === 0 && (
              <Button variant="ghost" size="sm" className="mt-1 text-red-800" disabled={pending} onClick={() => act(() => deleteSection(s.id), "Sezione eliminata.", () => setEditing(null))}>
                Elimina sezione (è vuota)
              </Button>
            )}
          </li>
        ))}
      </ul>

      <Card title="Nuova sezione" description="Si aggiunge in fondo; poi spostala dove serve.">
        <SectionForm titles={titles} submitLabel="Crea sezione" pending={pending} onSubmit={(data, reset) => act(() => createSection(data), "Sezione creata.", reset)} />
      </Card>
    </div>
  );
}

function SectionForm({
  titles,
  initial,
  submitLabel,
  pending,
  onSubmit,
  onCancel,
}: {
  titles: string[];
  initial?: { title: string; subtitle: string | null };
  submitLabel: string;
  pending: boolean;
  onSubmit: (data: { title: string; subtitle: string | null }, reset: () => void) => void;
  onCancel?: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [subtitle, setSubtitle] = useState(initial?.subtitle ?? "");
  const listId = initial ? `titoli-${initial.title}` : "titoli-nuova";

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      showToast({ message: "Scrivi il titolo della sezione.", tone: "error" });
      return;
    }
    onSubmit({ title, subtitle: subtitle.trim() || null }, () => {
      setTitle("");
      setSubtitle("");
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Titolo (scheda)">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} list={listId} placeholder="es. Rossi" maxLength={60} />
          <datalist id={listId}>
            {titles.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </Field>
        <Field label="Sottotitolo">
          <Input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="facoltativo" maxLength={80} />
        </Field>
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending} className="flex-1">
          {submitLabel}
        </Button>
        {onCancel && (
          <Button variant="outline" onClick={onCancel}>
            Annulla
          </Button>
        )}
      </div>
    </form>
  );
}
