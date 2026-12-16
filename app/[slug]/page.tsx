import type { Metadata } from "next";
import { renderVetrina, vetrinaMetadata } from "@/components/vetrina/vetrina-page";

// La pagina si rende per intero a ogni richiesta: modalità, promo e visibilità dipendono
// dall'ora, e il tema giusto deve esserci dal primo byte (niente lampo chiaro di notte).
// I dati del locale arrivano dalla cache (getVenueSnapshot), il calcolo è immediato.
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  return vetrinaMetadata(slug);
}

/** /gelsi: listino secondo l'orario (o quello scelto nel retro). */
export default async function VetrinaPage({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  return renderVetrina(slug);
}
