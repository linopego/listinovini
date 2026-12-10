"use server";

import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { isSetupCode } from "@/lib/env";
import { isLimited, recordFailure } from "@/lib/rate-limit";

export type SetupResult = { ok: true } | { ok: false; error: string };

const SetupSchema = z.object({
  name: z.string().trim().min(2, "Scrivi il tuo nome.").max(80),
  email: z.string().trim().toLowerCase().email("Email non valida.").max(200),
  password: z.string().min(10, "La password deve avere almeno 10 caratteri.").max(200),
  code: z.string().trim().min(1, "Inserisci il codice di primo accesso.").max(40),
});

const MAX_PER_IP = 5; // codici sbagliati per IP ogni 15 minuti
const MAX_TOTAL = 30; // codici sbagliati in tutto ogni 15 minuti

class SetupClosedError extends Error {}

/**
 * Crea il primo amministratore. È l'unica azione senza sessione, quindi è chiusa in tre modi:
 * funziona solo finché il database non ha nessun utente, richiede il codice stampato
 * nel log della build e ha un limite ai tentativi.
 */
export async function createFirstAdmin(formData: FormData): Promise<SetupResult> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "sconosciuto";
  const ipKey = `setup:${ip}`;
  const totalKey = "setup:tutti";
  if (isLimited(ipKey, MAX_PER_IP) || isLimited(totalKey, MAX_TOTAL)) {
    return { ok: false, error: "Troppi tentativi falliti. Riprova tra 15 minuti." };
  }

  const field = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : "";
  };
  const parsed = SetupSchema.safeParse({
    name: field("name"),
    email: field("email"),
    password: field("password"),
    code: field("code"),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dati non validi." };
  }
  const { name, email, password, code } = parsed.data;

  if (!isSetupCode(code)) {
    recordFailure(ipKey);
    recordFailure(totalKey);
    return { ok: false, error: "Codice di primo accesso non corretto." };
  }

  const passwordHash = await bcrypt.hash(password, 12);
  try {
    await db.$transaction(async (tx) => {
      // Un solo "primo amministratore", anche con due richieste nello stesso istante.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(74610001)`;
      if ((await tx.user.count()) > 0) throw new SetupClosedError();
      await tx.user.create({ data: { name, email, passwordHash, role: "ADMIN", venueId: null } });
    });
  } catch (err) {
    if (err instanceof SetupClosedError) {
      return { ok: false, error: "Esiste già un utente: accedi con email e password." };
    }
    throw err;
  }
  return { ok: true };
}
