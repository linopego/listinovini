import "server-only";
import QRCode from "qrcode";
import { siteUrl } from "@/lib/env";
import { MODE_PATH, type Mode } from "@/lib/listino";

/**
 * Indirizzo pubblico della carta, quello che va nel QR:
 * - senza `mode`: /gelsi, che segue l'orario;
 * - con `mode`: /gelsi/cena o /gelsi/dopocena, sempre quel listino.
 */
export function publicUrl(slug: string, mode?: Mode): string {
  return `${siteUrl()}/${slug}${mode ? `/${MODE_PATH[mode]}` : ""}`;
}


const OPTIONS = {
  errorCorrectionLevel: "M" as const,
  margin: 2,
  color: { dark: "#1A1610", light: "#FFFFFF" },
};

export function qrSvg(url: string): Promise<string> {
  return QRCode.toString(url, { ...OPTIONS, type: "svg" });
}

/** PNG 1200×1200 circa: abbastanza per la stampa su un segnaposto o un adesivo. */
export function qrPng(url: string): Promise<Buffer> {
  return QRCode.toBuffer(url, { ...OPTIONS, type: "png", width: 1200 });
}
