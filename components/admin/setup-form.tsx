"use client";

import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createFirstAdmin } from "@/app/admin/login/actions";

const inputClass =
  "mt-1 block h-12 w-full rounded-lg border border-stone-300 bg-white px-3 text-base outline-none focus:border-stone-900 focus:ring-2 focus:ring-stone-900/10";

/** Primo accesso: compare solo finché non esiste nessun utente. */
export function SetupForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      const result = await createFirstAdmin(form);
      if (!result.ok) {
        setError(result.error);
        setPending(false);
        return;
      }
      const login = await signIn("credentials", {
        email: String(form.get("email") ?? ""),
        password: String(form.get("password") ?? ""),
        redirect: false,
      });
      if (!login || login.error) {
        // Utente creato ma accesso non riuscito: si ricarica e compare il login normale.
        router.refresh();
        return;
      }
      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Qualcosa non ha funzionato. Riprova.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4">
      <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
        Primo accesso: crea l&apos;amministratore. Il codice è nelle ultime righe del log della build su Vercel.
      </p>
      <label className="block">
        <span className="text-sm font-medium">Nome</span>
        <input name="name" type="text" autoComplete="name" required minLength={2} className={inputClass} />
      </label>
      <label className="block">
        <span className="text-sm font-medium">Email</span>
        <input name="email" type="email" autoComplete="username" inputMode="email" required className={inputClass} />
      </label>
      <label className="block">
        <span className="text-sm font-medium">Password</span>
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          aria-describedby="password-hint"
          className={inputClass}
        />
        <span id="password-hint" className="mt-1 block text-xs text-stone-500">
          Almeno 10 caratteri.
        </span>
      </label>
      <label className="block">
        <span className="text-sm font-medium">Codice di primo accesso</span>
        <input
          name="code"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          placeholder="XXXX-XXXX"
          className={`${inputClass} font-mono uppercase tracking-widest`}
        />
      </label>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="h-12 w-full rounded-lg bg-stone-900 text-base font-medium text-white disabled:opacity-60"
      >
        {pending ? "Creazione in corso…" : "Crea amministratore ed entra"}
      </button>
    </form>
  );
}
