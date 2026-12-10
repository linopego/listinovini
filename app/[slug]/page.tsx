import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Vetrina } from "@/components/vetrina/vetrina";
import { resolveListino } from "@/lib/listino";
import { getVenueSnapshot } from "@/lib/venue-data";

// La pagina si rende per intero a ogni richiesta: modalità, promo e visibilità dipendono
// dall'ora, e il tema giusto deve esserci dal primo byte (niente lampo chiaro di notte).
// I dati del locale arrivano dalla cache (getVenueSnapshot), il calcolo è immediato.
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const snapshot = await getVenueSnapshot(slug);
  if (!snapshot) return { title: "Carta Vini" };
  return {
    title: `Carta Vini · ${snapshot.venue.name}`,
    description: `La carta dei vini de ${snapshot.venue.name}, sempre aggiornata.`,
  };
}

export default async function VetrinaPage({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  await connection();
  const snapshot = await getVenueSnapshot(slug);
  if (!snapshot) notFound();

  const now = new Date();
  const listino = resolveListino({ ...snapshot, now });
  const { name, address, website, footerNote } = snapshot.venue;

  return <Vetrina listino={listino} venue={{ name, address, website, footerNote }} serverNow={now.toISOString()} />;
}
