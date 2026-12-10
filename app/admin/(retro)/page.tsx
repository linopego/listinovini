import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

// Provvisoria: dalla fase 4 qui c'è il Magazzino.
export default async function AdminHome() {
  const user = await requireUser();
  const venues = await db.venue.findMany({
    where: user.venueId ? { id: user.venueId } : undefined,
    select: { name: true, slug: true, listMode: true, _count: { select: { wines: true, sections: true } } },
  });
  return (
    <section className="space-y-3">
      <h1 className="text-xl font-semibold">Accesso riuscito</h1>
      {venues.map((v) => (
        <p key={v.slug} className="text-stone-700">
          {v.name}: {v._count.sections} sezioni, {v._count.wines} vini · listino {v.listMode}
        </p>
      ))}
      <p className="text-sm text-stone-500">Magazzino, conta e listino arrivano nelle prossime fasi.</p>
    </section>
  );
}
