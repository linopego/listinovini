"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { deleteWine, saveWine, setWineFlag, type WineInput } from "@/app/admin/(retro)/listino/actions";
import { Button } from "@/components/ui/button";
import { Card, Field, selectClass, textareaClass } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { showToast } from "@/components/ui/toast";
import { displayName, formatEuro, formatLabel, lateRulePrice } from "@/lib/listino";
import { euroInput, margin, parseEuro } from "@/lib/prezzi";
import type { WineDetail, WineFormOptions } from "@/lib/retro";

const SIZES = [375, 500, 750, 1500, 3000, 6000];

type FormState = {
  sectionId: string;
  producer: string;
  name: string;
  origin: string;
  region: string;
  country: string;
  vintage: string;
  sizeMl: string;
  grapes: string;
  description: string;
  price: string;
  latePrice: string;
  natalePrice: string;
  cost: string;
  lowStockAt: string;
  isActive: boolean;
  featured: boolean;
};

function initialState(wine: Partial<WineDetail> | null, sectionId: string): FormState {
  return {
    sectionId: wine?.sectionId ?? sectionId,
    producer: wine?.producer ?? "",
    name: wine?.name ?? "",
    origin: wine?.origin ?? "",
    region: wine?.region ?? "",
    country: wine?.country ?? "IT",
    vintage: wine?.vintage != null ? String(wine.vintage) : "",
    sizeMl: String(wine?.sizeMl ?? 750),
    grapes: wine?.grapes?.join(", ") ?? "",
    description: wine?.description ?? "",
    price: euroInput(wine?.priceCents),
    latePrice: euroInput(wine?.latePriceCents),
    natalePrice: euroInput(wine?.natalePriceCents),
    cost: euroInput(wine?.costCents),
    lowStockAt: wine?.lowStockAt != null ? String(wine.lowStockAt) : "",
    isActive: wine?.isActive ?? true,
    featured: wine?.featured ?? false,
  };
}

const optionalCents = (text: string) => (text.trim() === "" ? null : parseEuro(text));
const optionalInt = (text: string) => (text.trim() === "" ? null : /^\d+$/.test(text.trim()) ? Number(text.trim()) : NaN);

/**
 * Scheda completa del vino (punto 7.4): tutti i campi dello schema, prezzo dopocena forzato,
 * costo d'acquisto con margine, soglia specifica. Usata per nuovo, modifica e duplica.
 */
export function WineForm({
  wine,
  copyOf,
  options,
  defaultSectionId,
}: {
  /** Vino da modificare; null per un vino nuovo. */
  wine: WineDetail | null;
  /** Per "Duplica": il vino da cui partire. */
  copyOf?: WineDetail | null;
  options: WineFormOptions;
  defaultSectionId: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const start = wine ?? (copyOf ? { ...copyOf, featured: false } : null);
  const [initial] = useState(() => initialState(start, defaultSectionId));
  const [f, setF] = useState<FormState>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setF((s) => ({ ...s, [key]: value }));

  const dirty = JSON.stringify(f) !== JSON.stringify(initial);
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const price = parseEuro(f.price);
  const late = optionalCents(f.latePrice);
  const natale = optionalCents(f.natalePrice);
  const cost = optionalCents(f.cost);
  const vintage = optionalInt(f.vintage);
  const sizeMl = Number(f.sizeMl);
  const rulePrice = price != null ? lateRulePrice(price, options.rules) : null;
  const effectiveLate = late ?? rulePrice;
  const marginDinner = price != null ? margin(price, cost) : null;
  const marginLate = effectiveLate != null ? margin(effectiveLate, cost) : null;
  const preview = f.name.trim() ? displayName({ name: f.name.trim(), vintage: Number.isFinite(vintage) ? vintage : null, sizeMl }) : null;

  function validate(): WineInput | null {
    const e: Partial<Record<keyof FormState, string>> = {};
    if (!f.producer.trim()) e.producer = "Scrivi il produttore.";
    if (!f.name.trim()) e.name = "Scrivi il nome del vino.";
    if (!f.origin.trim()) e.origin = "Scrivi il luogo come compare in carta.";
    if (!f.region.trim()) e.region = "Scrivi la regione.";
    if (!/^[A-Za-z]{2}$/.test(f.country.trim())) e.country = "Due lettere, es. IT.";
    if (vintage !== null && (!Number.isInteger(vintage) || vintage < 1900 || vintage > 2100)) e.vintage = "Annata non valida.";
    if (price == null || price < 100) e.price = "Scrivi il prezzo cena, es. 55 o 55,50.";
    if (f.latePrice.trim() && late == null) e.latePrice = "Importo non valido.";
    if (f.natalePrice.trim() && natale == null) e.natalePrice = "Importo non valido.";
    if (f.cost.trim() && cost == null) e.cost = "Importo non valido.";
    const low = optionalInt(f.lowStockAt);
    if (low !== null && (!Number.isInteger(low) || low > 999)) e.lowStockAt = "Numero di bottiglie non valido.";
    setErrors(e);
    if (Object.keys(e).length > 0) return null;
    return {
      sectionId: f.sectionId,
      producer: f.producer,
      name: f.name,
      origin: f.origin,
      region: f.region,
      country: f.country,
      vintage,
      sizeMl,
      grapes: f.grapes
        .split(/[,;\n]/)
        .map((g) => g.trim())
        .filter(Boolean),
      description: f.description,
      priceCents: price as number,
      latePriceCents: late,
      natalePriceCents: natale,
      costCents: cost,
      lowStockAt: low,
      isActive: f.isActive,
      featured: f.featured,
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
      const r = await saveWine(wine?.id ?? null, input);
      if (!r.ok) {
        showToast({ message: r.error, tone: "error" });
        return;
      }
      showToast({ message: wine ? "Modifiche salvate: già in carta." : "Vino creato.", tone: "success" });
      if (!wine) router.replace(`/admin/listino/${r.id}`);
      else router.push(`/admin/listino#w-${r.id}`);
    });
  }

  function archive(value: boolean) {
    if (!wine) return;
    startTransition(async () => {
      const r = await setWineFlag(wine.id, "isActive", value);
      if (!r.ok) {
        showToast({ message: r.error, tone: "error" });
        return;
      }
      set("isActive", value);
      showToast({ message: value ? "Di nuovo visibile in carta." : "Archiviato: non compare più in carta." });
    });
  }

  function remove() {
    if (!wine) return;
    startTransition(async () => {
      const r = await deleteWine(wine.id);
      setConfirmDelete(false);
      if (!r.ok) {
        showToast({ message: r.error, tone: "error" });
        return;
      }
      showToast({ message: "Vino eliminato." });
      router.replace("/admin/listino");
    });
  }

  const sizes = SIZES.includes(sizeMl) || !Number.isFinite(sizeMl) ? SIZES : [...SIZES, sizeMl].sort((a, b) => a - b);

  return (
    <form onSubmit={submit} noValidate className="pb-6">
      <div className="mt-3 flex items-center justify-between gap-2">
        <Link href="/admin/listino" className="inline-flex h-11 items-center rounded-lg pr-2 text-[15px] font-medium text-stone-700">
          ← Listino
        </Link>
        {wine && (
          <div className="flex gap-2">
            <Link
              href={`/admin/promo/nuova?vino=${wine.id}`}
              className="inline-flex h-11 items-center rounded-lg border border-stone-300 bg-white px-3 text-sm font-medium text-stone-900"
            >
              Crea promo
            </Link>
            <Link
              href={`/admin/listino/nuovo?da=${wine.id}`}
              className="inline-flex h-11 items-center rounded-lg border border-stone-300 bg-white px-3 text-sm font-medium text-stone-900"
            >
              Duplica
            </Link>
          </div>
        )}
      </div>
      <h1 className="mt-2 text-xl leading-tight font-semibold">
        {wine ? `${wine.producer} ${displayName(wine)}` : copyOf ? "Nuovo vino (copia)" : "Nuovo vino"}
      </h1>
      {copyOf && <p className="mt-1 text-sm text-stone-600">Parte da «{copyOf.producer} {displayName(copyOf)}»: cambia annata o formato e salva.</p>}

      <Card title="Vino">
        <Field label="Sezione">
          <select value={f.sectionId} onChange={(e) => set("sectionId", e.target.value)} className={selectClass}>
            {options.sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Produttore" error={errors.producer}>
          <Input value={f.producer} onChange={(e) => set("producer", e.target.value)} placeholder="es. Maison Lallier" maxLength={120} />
        </Field>
        <Field
          label="Nome"
          error={errors.name}
          hint="Senza annata e senza formato: si aggiungono da soli. Le parti tra “virgolette” vanno in corsivo in carta."
        >
          <Input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="es. Champagne Brut Prestige" maxLength={200} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Annata" error={errors.vintage} hint="Vuoto = senza annata">
            <Input inputMode="numeric" value={f.vintage} onChange={(e) => set("vintage", e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="es. 2019" />
          </Field>
          <Field label="Formato">
            <select value={f.sizeMl} onChange={(e) => set("sizeMl", e.target.value)} className={selectClass}>
              {sizes.map((s) => (
                <option key={s} value={s}>
                  {s === 750 ? "Bottiglia 75 cl" : formatLabel(s)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {preview && (
          <p className="rounded-lg bg-stone-100 px-3 py-2 text-sm text-stone-700">
            In carta: <strong className="font-semibold text-stone-900">{preview}</strong>
          </p>
        )}
        <Field label="Luogo, come in carta" error={errors.origin}>
          <Input value={f.origin} onChange={(e) => set("origin", e.target.value)} placeholder="es. Aÿ, Champagne" maxLength={120} />
        </Field>
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <Field label="Regione (per i filtri)" error={errors.region}>
            <Input value={f.region} onChange={(e) => set("region", e.target.value)} list="regioni" placeholder="es. Champagne" maxLength={80} />
          </Field>
          <Field label="Paese" error={errors.country}>
            <Input
              value={f.country}
              onChange={(e) => set("country", e.target.value.toUpperCase().slice(0, 2))}
              list="paesi"
              placeholder="IT"
              autoCapitalize="characters"
            />
          </Field>
        </div>
        <datalist id="regioni">
          {options.regions.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
        <datalist id="paesi">
          {options.countries.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <Field label="Vitigni" hint="Separati da virgola">
          <Input value={f.grapes} onChange={(e) => set("grapes", e.target.value)} placeholder="es. Chardonnay, Pinot Nero" />
        </Field>
        <Field label="Descrizione" hint="Note di degustazione e abbinamenti: in carta si aprono toccando il vino.">
          <textarea value={f.description} onChange={(e) => set("description", e.target.value)} rows={4} maxLength={1000} className={textareaClass} />
        </Field>
      </Card>

      <Card title="Prezzi">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Prezzo cena (€)" error={errors.price}>
            <Input inputMode="decimal" value={f.price} onChange={(e) => set("price", e.target.value)} placeholder="es. 55" className="text-lg font-semibold tabular-nums" />
          </Field>
          <Field
            label="Dopocena forzato (€)"
            error={errors.latePrice}
            hint={rulePrice != null ? `Vuoto = regola: ${formatEuro(rulePrice)}` : "Vuoto = regola del locale"}
          >
            <Input
              inputMode="decimal"
              value={f.latePrice}
              onChange={(e) => set("latePrice", e.target.value)}
              placeholder={rulePrice != null ? euroInput(rulePrice) : ""}
              className="tabular-nums"
            />
          </Field>
        </div>
        <Field label="Prezzo Natale (€)" error={errors.natalePrice} hint="Per l'aperitivo di Natale. Vuoto = dopocena + 10 € (+ 20 € le magnum al doppio della bottiglia).">
          <Input
            inputMode="decimal"
            value={f.natalePrice}
            onChange={(e) => set("natalePrice", e.target.value)}
            className="tabular-nums"
          />
        </Field>
        <Field label="Costo d'acquisto (€)" error={errors.cost} hint="Privato: non compare mai in carta.">
          <Input inputMode="decimal" value={f.cost} onChange={(e) => set("cost", e.target.value)} placeholder="es. 22" className="tabular-nums" />
        </Field>
        {(marginDinner || marginLate) && (
          <dl className="grid grid-cols-2 gap-3 rounded-lg bg-stone-100 px-3 py-2 text-sm">
            {marginDinner && (
              <div>
                <dt className="text-stone-600">Margine cena</dt>
                <dd className="font-semibold text-stone-900 tabular-nums">
                  {formatEuro(marginDinner.cents)} · {marginDinner.percent}%
                </dd>
              </div>
            )}
            {marginLate && (
              <div>
                <dt className="text-stone-600">Margine dopocena</dt>
                <dd className="font-semibold text-stone-900 tabular-nums">
                  {formatEuro(marginLate.cents)} · {marginLate.percent}%
                </dd>
              </div>
            )}
          </dl>
        )}
      </Card>

      <Card title="Carta e magazzino">
        <Switch checked={f.isActive} onChange={(v) => set("isActive", v)} label="Visibile in carta" description="Spento = archiviato, non compare in vetrina." />
        <Switch checked={f.featured} onChange={(v) => set("featured", v)} label="In evidenza" description="In testa alla carta, sotto «In evidenza»." />
        <Field label="Soglia «ultime bottiglie»" error={errors.lowStockAt} hint={`Vuoto = quella del locale (${options.venueLowStockAt}).`}>
          <Input
            inputMode="numeric"
            value={f.lowStockAt}
            onChange={(e) => set("lowStockAt", e.target.value.replace(/\D/g, "").slice(0, 3))}
            placeholder={String(options.venueLowStockAt)}
            className="w-28"
          />
        </Field>
        {wine && (
          <p className="text-sm text-stone-700">
            Giacenza:{" "}
            {wine.trackStock ? <strong className="tabular-nums">{wine.stock}</strong> : <span className="rounded border border-dashed border-stone-400 px-1.5">da contare</span>} · si
            cambia dal <Link href="/admin" className="font-medium underline">Magazzino</Link> o dalla <Link href="/admin/conta" className="font-medium underline">Conta</Link>.
          </p>
        )}
      </Card>

      {wine && (
        <Card title="Archivio">
          {wine.isActive && f.isActive ? (
            <Button variant="outline" className="w-full" disabled={pending} onClick={() => archive(false)}>
              Archivia (nascondi dalla carta)
            </Button>
          ) : (
            <Button variant="outline" className="w-full" disabled={pending} onClick={() => archive(true)}>
              Ripristina in carta
            </Button>
          )}
          {wine.movements === 0 ? (
            <Button variant="ghost" className="w-full text-red-800" disabled={pending} onClick={() => setConfirmDelete(true)}>
              Elimina definitivamente
            </Button>
          ) : (
            <p className="text-sm text-stone-600">
              Ha {wine.movements === 1 ? "1 movimento" : `${wine.movements} movimenti`} di magazzino: si può archiviare ma non eliminare, così lo storico resta.
            </p>
          )}
        </Card>
      )}

      <div className="sticky bottom-0 z-10 -mx-3 mt-4 border-t border-stone-200 bg-stone-50/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur">
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? "Salvataggio…" : wine ? "Salva modifiche" : "Crea vino"}
        </Button>
      </div>

      <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Eliminare questo vino?" description="Non si può annullare.">
        <div className="space-y-2">
          <Button variant="destructive" size="lg" className="w-full" disabled={pending} onClick={remove}>
            Elimina definitivamente
          </Button>
          <Button variant="outline" size="lg" className="w-full" onClick={() => setConfirmDelete(false)}>
            Annulla
          </Button>
        </div>
      </Sheet>
    </form>
  );
}
