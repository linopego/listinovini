import "server-only";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  venueId: string | null;
};

/**
 * Utente della sessione, riletto dal database a ogni richiesta:
 * un utente disattivato o declassato perde subito i permessi, anche con un JWT ancora valido.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id) return null;
  const user = await db.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, role: true, venueId: true, active: true },
  });
  if (!user || !user.active) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role, venueId: user.venueId };
}

/** Per le pagine del retro: senza sessione rimanda al login. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/admin/login");
  return user;
}

/** Per le pagine solo ADMIN: lo STAFF torna al magazzino. */
export async function requireAdminPage(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/admin");
  return user;
}

export class ForbiddenError extends Error {
  constructor(message = "Non hai i permessi per questa operazione.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

/**
 * Da chiamare in testa a OGNI Server Action, prima di leggere l'input.
 * Il middleware/proxy non basta: un'azione si può invocare direttamente con una POST.
 */
export async function authorize(...roles: Role[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new ForbiddenError("Sessione scaduta: accedi di nuovo.");
  if (roles.length > 0 && !roles.includes(user.role)) throw new ForbiddenError();
  return user;
}
