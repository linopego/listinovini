import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Vetrina } from "@/components/vetrina/vetrina";
import { MODE_LABEL, resolveListino, type Mode } from "@/lib/listino";
import { getVenueSnapshot } from "@/lib/venue-data";

/**
 * Pagina della carta, condivisa da /gelsi (segue l'orario e il listino scelto nel retro)
 * e da /gelsi/cena e /gelsi/dopocena (`fixed`: sempre quel listino, a qualunque ora).
 */
export async function vetrinaMetadata(slug: string, fixed?: Mode): Promise<Metadata> {
  const snapshot = await getVenueSnapshot(slug);
  if (!snapshot) return { title: "Carta Vini" };
  const name = snapshot.venue.name;
  return {
    title: fixed ? `Carta Vini · ${MODE_LABEL[fixed]} · ${name}` : `Carta Vini · ${name}`,
    description: `La carta dei vini de ${name}, sempre aggiornata.`,
  };
}

export async function renderVetrina(slug: string, fixed?: Mode) {
  await connection();
  const snapshot = await getVenueSnapshot(slug);
  if (!snapshot) notFound();

  const now = new Date();
  // Con un listino fisso la modalità non dipende né dall'ora né dal retro: niente cambio
  // automatico, la pagina si aggiorna solo per prezzi e promo.
  const venue = fixed ? { ...snapshot.venue, listMode: fixed } : snapshot.venue;
  const listino = resolveListino({ ...snapshot, venue, now });
  const { name, address, website, footerNote } = snapshot.venue;

  return <Vetrina listino={listino} venue={{ name, address, website, footerNote }} serverNow={now.toISOString()} />;
}
