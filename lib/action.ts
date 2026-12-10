import "server-only";
import { z } from "zod";
import type { Role } from "@/generated/prisma/enums";
import { getRetroVenue } from "@/lib/retro";
import { authorize, ForbiddenError } from "@/lib/session";
import { StockError } from "@/lib/stock";

/** Risposta di ogni Server Action del retro: { ok: true, … } oppure { ok: false, error } in italiano. */
export type ActionResult<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

/** Errore da mostrare così com'è all'utente. */
export class ActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ActionError";
  }
}

/** Esegue il corpo di un'azione e traduce gli errori in un messaggio leggibile. */
export async function run<T extends object>(scope: string, fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, ...(await fn()) };
  } catch (err) {
    if (err instanceof ForbiddenError || err instanceof StockError || err instanceof ActionError) {
      return { ok: false, error: err.message };
    }
    if (err instanceof z.ZodError) {
      const first = err.issues[0];
      return { ok: false, error: first && !first.message.startsWith("Invalid") && !first.message.startsWith("Too") ? first.message : "Dati non validi." };
    }
    if (typeof err === "object" && err !== null && (err as { code?: string }).code === "P2002") {
      return { ok: false, error: "Esiste già un elemento con questi dati." };
    }
    console.error(`[${scope}]`, err);
    return { ok: false, error: "Operazione non riuscita. Riprova." };
  }
}

/** Sessione, ruolo e locale: la prima riga di ogni azione del retro. */
export async function retroContext(...roles: Role[]) {
  const user = await authorize(...roles);
  const venue = await getRetroVenue(user);
  return { user, venue };
}
