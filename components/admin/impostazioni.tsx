"use client";

import { useState, useTransition, type FormEvent } from "react";
import {
  createUser,
  saveFooterNote,
  saveListinoSettings,
  saveStockSettings,
  saveVenueInfo,
  setUserActive,
  setUserPassword,
  setUserRole,
} from "@/app/admin/(retro)/impostazioni/actions";
import { Button } from "@/components/ui/button";
import { Card, Field, segmentClass, textareaClass } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { showToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatEuro, isValidHHmm, lateRulePrice, type FixedKey } from "@/lib/listino";
import { euroInput, parseEuro } from "@/lib/prezzi";
import type { SiteSource } from "@/lib/env";
import type { SettingsData, SettingsUser } from "@/lib/retro";

type Result = { ok: true } | { ok: false; error: string };

function useSave() {
  const [pending, startTransition] = useTransition();
  function save(call: () => Promise<Result>, success: string, after?: () => void) {
    startTransition(async () => {
      const r = await call();
      if (!r.ok) {
        showToast({ message: r.error, tone: "error" });
        return;
      }
      showToast({ message: success, tone: "success" });
      after?.();
    });
  }
  return { pending, save };
}


/** Impostazioni (punto 7.7). */
export function Impostazioni({ data, qr }: { data: SettingsData; qr: QrProps }) {
  return (
    <div className="pb-6">
      <h1 className="mt-4 text-xl font-semibold">Impostazioni</h1>
      <VenueInfo initial={data.venue} />
      <ListinoSettings initial={data.listino} />
      <StockSettings initial={data.stock} />
      <FooterNote initial={data.footerNote} />
      <QrCard {...qr} />
      <NataleCard code={qr.codes.find((c) => c.list === "natale")} />
      <Users users={data.users} />
    </div>
  );
}

function ListinoSettings({ initial }: { initial: SettingsData["listino"] }) {
  const { pending, save } = useSave();
  const [mode, setMode] = useState(initial.listMode);
  const [start, setStart] = useState(initial.lateStartsAt);
  const [end, setEnd] = useState(initial.lateEndsAt);
  const [threshold, setThreshold] = useState(euroInput(initial.lateThresholdCents));
  const [low, setLow] = useState(euroInput(initial.lateMarkupLowCents));
  const [high, setHigh] = useState(euroInput(initial.lateMarkupHighCents));

  const rules = { lateThresholdCents: parseEuro(threshold), lateMarkupLowCents: parseEuro(low), lateMarkupHighCents: parseEuro(high) };
  const rulesOk = rules.lateThresholdCents != null && rules.lateMarkupLowCents != null && rules.lateMarkupHighCents != null;
  const timesOk = isValidHHmm(start) && isValidHHmm(end) && start !== end;
  const examples =
    rulesOk && rules.lateThresholdCents! >= 500
      ? [rules.lateThresholdCents! - 500, rules.lateThresholdCents!].map((p) => ({
          dinner: p,
          late: lateRulePrice(p, rules as { lateThresholdCents: number; lateMarkupLowCents: number; lateMarkupHighCents: number }),
        }))
      : [];

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!timesOk) return showToast({ message: "Controlla gli orari del dopocena (inizio e fine diversi).", tone: "error" });
    if (!rulesOk) return showToast({ message: "Controlla gli importi della maggiorazione.", tone: "error" });
    save(
      () =>
        saveListinoSettings({
          listMode: mode,
          lateStartsAt: start,
          lateEndsAt: end,
          lateThresholdCents: rules.lateThresholdCents!,
          lateMarkupLowCents: rules.lateMarkupLowCents!,
          lateMarkupHighCents: rules.lateMarkupHighCents!,
        }),
      "Listino salvato: già attivo in carta.",
    );
  }

  return (
    <Card
      title="Listino"
      description="Quale listino mostra la carta senza QR (sito, social) e con quale prezzo si registrano le vendite; come si calcola il prezzo dopocena. I QR Cena e Dopocena aprono sempre il loro listino."
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <span className="text-sm font-medium text-stone-800">Modalità</span>
          <div className="mt-1 flex gap-2" role="radiogroup" aria-label="Modalità del listino">
            {(
              [
                ["AUTO", "Auto"],
                ["DINNER", "Cena"],
                ["LATE", "Dopocena"],
              ] as const
            ).map(([value, label]) => (
              <button key={value} type="button" role="radio" aria-checked={mode === value} onClick={() => setMode(value)} className={segmentClass(mode === value)}>
                {label}
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-stone-600">
            {mode === "AUTO" ? "Cambia da solo agli orari qui sotto, anche sulle carte già aperte." : "Forzato: resta così finché non lo cambi."}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Dopocena dalle">
            <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} required />
          </Field>
          <Field label="alle">
            <Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} required />
          </Field>
        </div>
        <Field label="Soglia (€)" hint="Sotto questa cifra si aggiunge la maggiorazione bassa, da qui in su quella alta.">
          <Input inputMode="decimal" value={threshold} onChange={(e) => setThreshold(e.target.value)} className="w-32 tabular-nums" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Sotto soglia (+ €)">
            <Input inputMode="decimal" value={low} onChange={(e) => setLow(e.target.value)} className="tabular-nums" />
          </Field>
          <Field label="Da soglia in su (+ €)">
            <Input inputMode="decimal" value={high} onChange={(e) => setHigh(e.target.value)} className="tabular-nums" />
          </Field>
        </div>
        {examples.length > 0 && (
          <p className="rounded-lg bg-stone-100 px-3 py-2 text-sm text-stone-700">
            Esempio:{" "}
            {examples.map((x, i) => (
              <span key={i}>
                {i > 0 && " · "}
                {formatEuro(x.dinner)} a cena → <strong>{formatEuro(x.late)}</strong> dopocena
              </span>
            ))}
            . I vini con prezzo dopocena forzato non cambiano.
          </p>
        )}
        <Button type="submit" disabled={pending} className="w-full">
          Salva listino
        </Button>
      </form>
    </Card>
  );
}

function StockSettings({ initial }: { initial: SettingsData["stock"] }) {
  const { pending, save } = useSave();
  const [low, setLow] = useState(String(initial.lowStockAt));
  const [hide, setHide] = useState(initial.hideWhenOut);
  const lowNumber = /^\d{1,3}$/.test(low) ? Number(low) : null;

  return (
    <Card title="Magazzino">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (lowNumber == null) return showToast({ message: "Soglia non valida.", tone: "error" });
          save(() => saveStockSettings({ lowStockAt: lowNumber, hideWhenOut: hide }), "Magazzino salvato.");
        }}
        className="space-y-4"
      >
        <Field label="Soglia «ultime bottiglie»" hint="Con questa giacenza o meno, in carta compare «Ultime bottiglie». Ogni vino può averne una sua nella scheda.">
          <Input inputMode="numeric" value={low} onChange={(e) => setLow(e.target.value.replace(/\D/g, "").slice(0, 3))} className="w-28 tabular-nums" />
        </Field>
        <Switch
          checked={hide}
          onChange={setHide}
          label="Nascondi a giacenza zero"
          description={hide ? "Il vino esaurito sparisce dalla carta e torna al primo carico." : "Il vino esaurito resta in carta con «Esaurito»."}
        />
        <Button type="submit" disabled={pending} className="w-full">
          Salva magazzino
        </Button>
      </form>
    </Card>
  );
}

function VenueInfo({ initial }: { initial: SettingsData["venue"] }) {
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(initial.name);
  const [address, setAddress] = useState(initial.address);
  const [website, setWebsite] = useState(initial.website);
  function submit(e: FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const r = await saveVenueInfo({ name, address, website });
      if (!r.ok) {
        showToast({ message: r.error, tone: "error" });
        return;
      }
      setWebsite(r.website);
      showToast({ message: "Dati del locale salvati: già in carta.", tone: "success" });
    });
  }
  return (
    <Card title="Locale" description="Nome, indirizzo e sito compaiono in fondo alla carta; il nome anche nel titolo della pagina.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nome">
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
        </Field>
        <Field label="Indirizzo" hint="Vuoto = non compare.">
          <Input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={160} placeholder="es. Via Roma 1 · 36027 Rosà (VI)" />
        </Field>
        <Field label="Sito" hint="Senza https://, es. www.lacasadeigelsi.it. Vuoto = non compare.">
          <Input
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            maxLength={140}
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            placeholder="www.lacasadeigelsi.it"
          />
        </Field>
        <Button type="submit" disabled={pending} className="w-full">
          Salva dati del locale
        </Button>
      </form>
    </Card>
  );
}

function FooterNote({ initial }: { initial: string }) {
  const { pending, save } = useSave();
  const [note, setNote] = useState(initial);
  return (
    <Card title="Nota a piè di listino" description="Una riga libera in fondo alla carta (es. coperto, allergeni).">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(() => saveFooterNote(note), "Nota salvata.");
        }}
        className="space-y-3"
      >
        <Field label="Nota" hint={`${note.length}/400`}>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={400} className={textareaClass} />
        </Field>
        <Button type="submit" disabled={pending} className="w-full">
          Salva nota
        </Button>
      </form>
    </Card>
  );
}

type QrCode = { list: FixedKey; label: string; url: string; svg: string };
type QrSource = { source: SiteSource; projectDomain: string | null; mismatch: boolean };
type QrProps = QrSource & { codes: QrCode[]; autoUrl: string };

const noteClass = "rounded-lg bg-stone-100 px-3 py-2 text-sm text-stone-700";
const warnClass = "rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950 ring-1 ring-amber-200";

/** Spiega da dove arriva l'indirizzo del QR e avvisa se probabilmente non si apre. */
function QrSourceNote({ source, projectDomain, mismatch }: QrSource) {
  if (source === "dominio") return <p className={noteClass}>Dominio del progetto su Vercel, preso in automatico.</p>;
  if (source === "provvisorio") {
    return (
      <p className={warnClass}>
        Il progetto non ha ancora un dominio: il QR usa l&apos;indirizzo provvisorio di Vercel. Prima di stamparlo collega il
        dominio (Vercel → Settings → Domains) e rilancia il deploy.
      </p>
    );
  }
  if (source === "locale") return <p className={noteClass}>Indirizzo di prova sul computer.</p>;
  // Indirizzo scritto a mano nella variabile SITE_URL: va bene solo se è un dominio del progetto.
  if (!mismatch) return <p className={noteClass}>Indirizzo fissato dalla variabile SITE_URL su Vercel.</p>;
  return (
    <div className={warnClass}>
      <p>
        Questo indirizzo viene dalla variabile <b>SITE_URL</b> su Vercel,{" "}
        {projectDomain ? (
          <>
            ma il dominio del progetto è <b className="break-all">{projectDomain}</b>.
          </>
        ) : (
          <>ma il progetto non ha questo dominio collegato.</>
        )}{" "}
        Se gli indirizzi dei QR non si aprono:
      </p>
      <ol className="mt-1 list-decimal space-y-0.5 pl-5">
        <li>Vercel → Settings → Environment Variables → elimina SITE_URL;</li>
        <li>Deployments → ultima pubblicazione → Redeploy.</li>
      </ol>
      <p className="mt-1">Da lì il QR usa da solo il dominio del progetto.</p>
    </div>
  );
}

/** Colore del fondo di ogni carta, per riconoscerla a colpo d'occhio. */
const SWATCH: Record<FixedKey, string> = { cena: "bg-[#f5f0e6]", dopocena: "bg-[#111109]", natale: "bg-[#10261b]" };

function QrBlock({ code: c }: { code: QrCode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="flex items-center gap-1.5 font-medium text-stone-900">
        <span
          aria-hidden
          className={cn("size-3 rounded-full ring-1 ring-stone-300", SWATCH[c.list])}
        />
        {c.label}
      </p>
      <div
        className="rounded-lg border border-stone-200 bg-white p-1.5 [&_svg]:h-auto [&_svg]:w-full"
        role="img"
        aria-label={`QR code ${c.label} per ${c.url}`}
      >
        <div dangerouslySetInnerHTML={{ __html: c.svg }} />
      </div>
      <a href={c.url} target="_blank" rel="noopener" className="font-mono text-xs break-all text-stone-700 underline underline-offset-2">
        {c.url.replace(/^https?:\/\//, "")}
      </a>
      <div className="grid grid-cols-2 gap-1.5">
        <a
          href={`/admin/impostazioni/qr?listino=${c.list}&formato=svg`}
          download
          className="inline-flex h-10 items-center justify-center rounded-lg bg-stone-900 text-sm font-medium text-white"
        >
          SVG
        </a>
        <a
          href={`/admin/impostazioni/qr?listino=${c.list}&formato=png`}
          download
          className="inline-flex h-10 items-center justify-center rounded-lg border border-stone-300 bg-white text-sm font-medium text-stone-900"
        >
          PNG
        </a>
      </div>
    </div>
  );
}

function QrCard({ codes, autoUrl, ...source }: QrProps) {
  return (
    <Card
      title="QR della carta"
      description="Uno per listino: ognuno apre sempre il suo, a qualunque ora e qualunque cosa sia scelta in alto. Porta al tavolo quello giusto."
    >
      <QrSourceNote {...source} />
      <div className="grid grid-cols-2 gap-3">
        {codes.filter((c) => c.list !== "natale").map((c) => (
          <QrBlock key={c.list} code={c} />
        ))}
      </div>
      <p className="text-xs text-stone-600">
        Tocca un indirizzo per provarlo. SVG per la tipografia (si ingrandisce senza perdere qualità), PNG per stampe veloci e messaggi.
      </p>
      <div className="rounded-lg border border-stone-200 bg-stone-50 p-3">
        <p className="font-medium text-stone-900">Cartoncini da tavolo</p>
        <p className="mt-0.5 text-sm text-stone-600">
          I due QR già impaginati nello stile della carta, con il logo: Cena chiaro, Dopocena scuro e oro. Formato A6, per i portamenù da tavolo.
        </p>
        <div className="mt-3 grid gap-2">
          <a
            href="/admin/impostazioni/qr/cartoncini?per=tipografia"
            target="_blank"
            rel="noopener"
            className="inline-flex h-11 items-center justify-center rounded-lg bg-stone-900 font-medium text-white"
          >
            PDF per la tipografia
          </a>
          <a
            href="/admin/impostazioni/qr/cartoncini?per=casa"
            target="_blank"
            rel="noopener"
            className="inline-flex h-11 items-center justify-center rounded-lg border border-stone-300 bg-white font-medium text-stone-900"
          >
            PDF da stampare a casa (A4)
          </a>
        </div>
        <p className="mt-2 text-xs text-stone-600">
          Tipografia: una pagina A6 per cartoncino, con 3 mm di abbondanza per il taglio; è vettoriale, si può stampare anche in A5.
          Casa: un A4 con i due cartoncini e i segni di taglio; stampa a grandezza reale (100%, non «adatta alla pagina»), meglio su
          cartoncino.
        </p>
      </div>
      <p className="text-xs text-stone-600">
        L&apos;indirizzo senza listino,{" "}
        <a href={autoUrl} target="_blank" rel="noopener" className="font-mono break-all underline underline-offset-2">
          {autoUrl.replace(/^https?:\/\//, "")}
        </a>
        , segue invece l&apos;orario o il listino scelto in alto: va bene per il sito e i social.
      </p>
    </Card>
  );
}

/** Listino speciale: prezzi del dopocena + 10 €, con indirizzo, QR e cartoncino propri. */
function NataleCard({ code }: { code?: QrCode }) {
  if (!code) return null;
  return (
    <Card
      title="Aperitivo di Natale"
      description="La carta del dopocena con 10 € in più su ogni vino (20 € sulle magnum, che restano il doppio della bottiglia). Dove hai scritto un «Prezzo Natale» nella scheda del vino vale quello. Cena e Dopocena non cambiano."
    >
      <div className="mx-auto w-44">
        <QrBlock code={code} />
      </div>
      <div className="grid gap-2">
        <a
          href="/admin/impostazioni/qr/cartoncini?listino=natale&per=casa"
          target="_blank"
          rel="noopener"
          className="inline-flex h-11 items-center justify-center rounded-lg bg-stone-900 font-medium text-white"
        >
          Cartoncini da stampare a casa (A4)
        </a>
        <a
          href="/admin/impostazioni/qr/cartoncini?listino=natale&per=tipografia"
          target="_blank"
          rel="noopener"
          className="inline-flex h-11 items-center justify-center rounded-lg border border-stone-300 bg-white font-medium text-stone-900"
        >
          Cartoncino per la tipografia (A6)
        </a>
      </div>
      <p className="text-xs text-stone-600">
        Verde e oro, per non confonderlo con il Dopocena. Sull&apos;A4 ci sono due cartoncini uguali: stampa a grandezza reale (100%).
        Le vendite registrano il prezzo del listino scelto in alto, non questo.
      </p>
    </Card>
  );
}

const ROLE_LABEL = { ADMIN: "Admin", STAFF: "Sala" } as const;

/** Password leggibile: niente caratteri che si confondono. */
function generatePassword() {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const chars = [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8)}`;
}

function Users({ users }: { users: SettingsUser[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  const current = users.find((u) => u.id === editing);
  return (
    <Card title="Utenti" description="Admin: tutto. Sala: solo Magazzino e Conta (per la sala basta un account condiviso).">
      <ul className="-mx-1 divide-y divide-stone-200">
        {users.map((u) => (
          <li key={u.id}>
            <button type="button" onClick={() => setEditing(u.id)} className="flex min-h-14 w-full items-center gap-3 rounded-lg px-1 py-2 text-left hover:bg-stone-50">
              <span className="min-w-0 flex-1">
                <span className={cn("block font-medium", u.active ? "text-stone-900" : "text-stone-500 line-through")}>
                  {u.name}
                  {u.isMe && <span className="font-normal text-stone-500"> (tu)</span>}
                </span>
                <span className="block truncate text-sm text-stone-600">{u.email}</span>
              </span>
              {!u.active && <span className="rounded bg-stone-200 px-1.5 py-0.5 text-xs font-medium text-stone-700">Disattivato</span>}
              <span className={cn("rounded px-1.5 py-0.5 text-xs font-medium", u.role === "ADMIN" ? "bg-stone-900 text-white" : "bg-amber-100 text-amber-950")}>
                {ROLE_LABEL[u.role]}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <NewUser />
      <Sheet open={!!current} onClose={() => setEditing(null)} title={current?.name ?? ""} description={current?.email}>
        {current && <EditUser key={current.id} user={current} onDone={() => setEditing(null)} />}
      </Sheet>
    </Card>
  );
}

function NewUser() {
  const { pending, save } = useSave();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"ADMIN" | "STAFF">("STAFF");

  if (!open) {
    return (
      <Button variant="outline" className="w-full" onClick={() => setOpen(true)}>
        + Nuovo utente
      </Button>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(() => createUser({ name, email, password, role }), `Utente creato: ${email}. Comunica la password di persona.`, () => {
          setOpen(false);
          setName("");
          setEmail("");
          setPassword("");
          setRole("STAFF");
        });
      }}
      className="space-y-3 rounded-lg bg-stone-50 p-3"
    >
      <Field label="Nome">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="es. Sala" required maxLength={80} />
      </Field>
      <Field label="Email (per accedere)">
        <Input type="email" inputMode="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </Field>
      <Field label="Password" hint="Almeno 10 caratteri.">
        <div className="flex gap-2">
          <Input value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={10} required className="font-mono" />
          <Button variant="outline" onClick={() => setPassword(generatePassword())}>
            Genera
          </Button>
        </div>
      </Field>
      <div className="flex gap-2" role="radiogroup" aria-label="Ruolo">
        <button type="button" role="radio" aria-checked={role === "STAFF"} onClick={() => setRole("STAFF")} className={segmentClass(role === "STAFF")}>
          Sala
        </button>
        <button type="button" role="radio" aria-checked={role === "ADMIN"} onClick={() => setRole("ADMIN")} className={segmentClass(role === "ADMIN")}>
          Admin
        </button>
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending} className="flex-1">
          Crea utente
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Annulla
        </Button>
      </div>
    </form>
  );
}

function EditUser({ user, onDone }: { user: SettingsUser; onDone: () => void }) {
  const { pending, save } = useSave();
  const [password, setPassword] = useState("");
  return (
    <div className="space-y-4">
      <div>
        <span className="text-sm font-medium text-stone-800">Ruolo</span>
        <div className="mt-1 flex gap-2" role="radiogroup" aria-label="Ruolo">
          {(["STAFF", "ADMIN"] as const).map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={user.role === r}
              disabled={pending}
              onClick={() => user.role !== r && save(() => setUserRole(user.id, r), `Ruolo cambiato: ${ROLE_LABEL[r]}.`)}
              className={segmentClass(user.role === r)}
            >
              {ROLE_LABEL[r]}
            </button>
          ))}
        </div>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(() => setUserPassword(user.id, password), "Password cambiata.", () => setPassword(""));
        }}
        className="space-y-2"
      >
        <Field label="Nuova password" hint="Almeno 10 caratteri.">
          <div className="flex gap-2">
            <Input value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={10} className="font-mono" />
            <Button variant="outline" onClick={() => setPassword(generatePassword())}>
              Genera
            </Button>
          </div>
        </Field>
        <Button type="submit" variant="secondary" className="w-full" disabled={pending || password.length < 10}>
          Cambia password
        </Button>
      </form>
      {!user.isMe &&
        (user.active ? (
          <Button variant="outline" className="w-full text-red-800" disabled={pending} onClick={() => save(() => setUserActive(user.id, false), "Utente disattivato: non può più entrare.", onDone)}>
            Disattiva
          </Button>
        ) : (
          <Button variant="outline" className="w-full" disabled={pending} onClick={() => save(() => setUserActive(user.id, true), "Utente riattivato.", onDone)}>
            Riattiva
          </Button>
        ))}
    </div>
  );
}
