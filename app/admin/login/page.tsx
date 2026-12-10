import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { LoginForm } from "@/components/admin/login-form";
import { SetupForm } from "@/components/admin/setup-form";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Accesso" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6 py-12">
      <h1 className="text-2xl font-semibold tracking-tight">Carta Vini</h1>
      <p className="mt-1 text-sm text-stone-600">Accesso al retro</p>
      <Suspense fallback={<p className="mt-8 text-sm text-stone-500">Caricamento…</p>}>
        <Access />
      </Suspense>
    </main>
  );
}

/** Finché non esiste nessun utente si propone la creazione del primo amministratore. */
async function Access() {
  await connection();
  const firstRun = (await db.user.count()) === 0;
  return firstRun ? <SetupForm /> : <LoginForm />;
}
