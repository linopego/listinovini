import "server-only";
import QRCode from "qrcode";
import { siteUrl } from "@/lib/env";
import type { FixedKey } from "@/lib/listino";

/**
 * Indirizzo pubblico della carta, quello che va nel QR:
 * - senza `list`: /gelsi, che segue l'orario;
 * - con `list`: /gelsi/cena, /gelsi/dopocena o /gelsi/natale, sempre quel listino.
 */
export function publicUrl(slug: string, list?: FixedKey): string {
  return `${siteUrl()}/${slug}${list ? `/${list}` : ""}`;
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
