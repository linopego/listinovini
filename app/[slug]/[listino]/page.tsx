import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { renderVetrina, vetrinaMetadata } from "@/components/vetrina/vetrina-page";
import { fixedFromPath } from "@/lib/listino";

// Come /gelsi: resa a ogni richiesta, dati dalla cache del locale.
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[slug]/[listino]">): Promise<Metadata> {
  const { slug, listino } = await params;
  const fixed = fixedFromPath(listino);
  return fixed ? vetrinaMetadata(slug, fixed) : { title: "Carta Vini" };
}

/** /gelsi/cena, /gelsi/dopocena, /gelsi/natale: il QR al tavolo decide il listino, a qualunque ora. */
export default async function VetrinaFissaPage({ params }: PageProps<"/[slug]/[listino]">) {
  const { slug, listino } = await params;
  const fixed = fixedFromPath(listino);
  if (!fixed) notFound();
  return renderVetrina(slug, fixed);
}
