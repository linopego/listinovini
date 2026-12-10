import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getDefaultVenueSlug } from "@/lib/venue-data";

export const instant = false;

/** La home porta alla vetrina del locale. */
export default async function Home() {
  await connection();
  const slug = await getDefaultVenueSlug();
  if (slug) redirect(`/${slug}`);
  return (
    <main className="flex min-h-screen items-center justify-center p-8 text-center text-stone-700">
      <p>Carta vini in preparazione.</p>
    </main>
  );
}
