import "server-only";
import QRCode from "qrcode";
import { siteUrl } from "@/lib/env";

/** Indirizzo pubblico della carta, quello che va nel QR: SITE_URL + "/" + slug. */
export function publicUrl(slug: string): string {
  return `${siteUrl()}/${slug}`;
}

/** true se SITE_URL è impostata (altrimenti il QR punta all'indirizzo provvisorio di Vercel). */
export function hasSiteUrl(): boolean {
  return !!process.env.SITE_URL?.trim();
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
