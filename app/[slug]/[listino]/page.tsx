import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { renderVetrina, vetrinaMetadata } from "@/components/vetrina/vetrina-page";
import { modeFromPath } from "@/lib/listino";

// Come /gelsi: resa a ogni richiesta, dati dalla cache del locale.
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[slug]/[listino]">): Promise<Metadata> {
  const { slug, listino } = await params;
  const mode = modeFromPath(listino);
  return mode ? vetrinaMetadata(slug, mode) : { title: "Carta Vini" };
}

/** /gelsi/cena e /gelsi/dopocena: il QR al tavolo decide il listino, a qualunque ora. */
export default async function VetrinaFissaPage({ params }: PageProps<"/[slug]/[listino]">) {
  const { slug, listino } = await params;
  const mode = modeFromPath(listino);
  if (!mode) notFound();
  return renderVetrina(slug, mode);
}
