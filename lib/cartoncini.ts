/**
 * Cartoncini da tavolo con i QR della carta, in PDF vettoriale pronto per la stampa.
 *
 * Stesso stile della carta: logo, Cormorant Garamond e Jost, i due temi (chiaro per la cena,
 * scuro e oro per il dopocena, verde e oro per l'aperitivo di Natale). Il QR è disegnato a vettori, nero su chiaro anche nel tema
 * scuro, con il margine bianco che serve alle fotocamere. Le scritte sono convertite in
 * tracciati: il file non dipende dai font installati in tipografia.
 *
 * - "tipografia": una pagina A6 per cartoncino, con 3 mm di abbondanza (TrimBox e BleedBox);
 *   essendo vettoriale si può stampare anche più grande (A5 = A6 × 1,41).
 * - "casa": un A4 orizzontale con i due cartoncini affiancati e i segni di taglio.
 *
 * Solo server: legge font e logo dal disco (inclusi nella funzione da next.config.ts).
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import * as fontkit from "fontkit";
import { PDFDocument, rgb, type PDFPage, type RGB } from "pdf-lib";
import QRCode from "qrcode";
import { FIXED_LISTS, type FixedKey } from "@/lib/listino";

export type Cartoncino = { list: FixedKey; url: string };
export type Impaginazione = "tipografia" | "casa";

const MM = 72 / 25.4; // punti tipografici per millimetro
const W = 105; // A6, mm
const H = 148;
const BLEED = 3;

type Theme = { bg: RGB; ink: RGB; accent: RGB; rule: RGB; panel: RGB; modules: RGB };

function hex(h: string): RGB {
  const n = parseInt(h.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

// Le palette della carta (app/[slug]/vetrina.css).
const THEMES: Record<FixedKey, Theme> = {
  cena: { bg: hex("#F5F0E6"), ink: hex("#1A1610"), accent: hex("#5C3F18"), rule: hex("#A6885D"), panel: hex("#FFFFFF"), modules: hex("#1A1610") },
  dopocena: { bg: hex("#111109"), ink: hex("#F0E8D4"), accent: hex("#C9A96E"), rule: hex("#8C6E41"), panel: hex("#F5F0E6"), modules: hex("#111109") },
  natale: { bg: hex("#10261B"), ink: hex("#F3EBD9"), accent: hex("#D6B878"), rule: hex("#A08250"), panel: hex("#F5F0E6"), modules: hex("#10261B") },
};

type Face = fontkit.Font;
type Logo = { d: string; x: number; y: number; w: number; h: number };
type Assets = { serifItalic: Face; sans: Face; logo: Logo };

let cached: Promise<Assets> | null = null;

/** Font e logo, letti una volta sola per istanza del server. */
function loadAssets(): Promise<Assets> {
  cached ??= (async () => {
    const root = process.cwd();
    const [italic, sans, svg] = await Promise.all([
      readFile(path.join(root, "assets/fonts/CormorantGaramond_300Light_Italic.ttf")),
      readFile(path.join(root, "assets/fonts/Jost_300Light.ttf")),
      readFile(path.join(root, "public/logo-gelsi.svg"), "utf8"),
    ]);
    const d = svg.match(/\sd="([^"]+)"/)?.[1];
    const vb = svg.match(/viewBox="([^"]+)"/)?.[1].split(/\s+/).map(Number);
    if (!d || !vb || vb.length !== 4) throw new Error("Logo non leggibile: public/logo-gelsi.svg");
    return {
      serifItalic: fontkit.create(italic) as Face,
      sans: fontkit.create(sans) as Face,
      logo: { d, x: vb[0], y: vb[1], w: vb[2], h: vb[3] },
    };
  })().catch((e) => {
    cached = null;
    throw e;
  });
  return cached;
}

/**
 * Scritta come tracciato (con crenatura e, se serve, spaziatura tra le lettere in em).
 * Coordinate SVG (y verso il basso), origine sulla linea di base a sinistra.
 */
function textPath(face: Face, text: string, size: number, tracking = 0): { d: string; width: number } {
  const run = face.layout(text);
  const k = size / face.unitsPerEm;
  const parts: string[] = [];
  let pen = 0;
  run.glyphs.forEach((glyph, i) => {
    const pos = run.positions[i];
    const d = glyph.path.scale(k, -k).translate(pen + pos.xOffset * k, -pos.yOffset * k).toSVG();
    if (d) parts.push(d);
    pen += pos.xAdvance * k + (i < run.glyphs.length - 1 ? tracking * size : 0);
  });
  return { d: parts.join(" "), width: pen };
}

/** Scritta centrata su cx, con la linea di base a y (punti PDF). */
function centered(page: PDFPage, text: string, o: { cx: number; y: number; face: Face; size: number; color: RGB; tracking?: number; opacity?: number }) {
  const { d, width } = textPath(o.face, text, o.size, o.tracking);
  page.drawSvgPath(d, { x: o.cx - width / 2, y: o.y, color: o.color, opacity: o.opacity });
}

/** Stellina a quattro punte dell'ornamento della carta (— ✦ —). */
function star(page: PDFPage, cx: number, cy: number, r: number, color: RGB) {
  const k = r * 0.28;
  const d = `M 0 ${-r} C ${k * 0.4} ${-k} ${k} ${-k * 0.4} ${r} 0 C ${k} ${k * 0.4} ${k * 0.4} ${k} 0 ${r} C ${-k * 0.4} ${k} ${-k} ${k * 0.4} ${-r} 0 C ${-k} ${-k * 0.4} ${-k * 0.4} ${-k} 0 ${-r} Z`;
  page.drawSvgPath(d, { x: cx, y: cy, color });
}

/** QR a vettori: una striscia per ogni tratto scuro di riga, leggermente sovrapposte (niente filetti chiari tra le righe). */
function drawQr(page: PDFPage, url: string, o: { x: number; y: number; size: number; color: RGB }) {
  const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const quiet = 4; // margine chiaro richiesto dallo standard, in moduli
  const m = o.size / (n + quiet * 2);
  const top = o.y + o.size - quiet * m;
  const left = o.x + quiet * m;
  for (let row = 0; row < n; row++) {
    let col = 0;
    while (col < n) {
      if (!qr.modules.get(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < n && qr.modules.get(row, col)) col++;
      page.drawRectangle({
        x: left + start * m,
        y: top - (row + 1) * m - 0.02,
        width: (col - start) * m,
        height: m + 0.04,
        color: o.color,
      });
    }
  }
}

/** Un cartoncino A6 con l'angolo in basso a sinistra del formato finito in (ox, oy), in punti. */
function drawCard(page: PDFPage, card: Cartoncino, assets: Assets, ox: number, oy: number, bleed: number) {
  const t = THEMES[card.list];
  const X = (mm: number) => ox + mm * MM; // da sinistra
  const Y = (mm: number) => oy + (H - mm) * MM; // dall'alto
  const cx = X(W / 2);

  // Fondo (con l'abbondanza) e cornice sottile
  page.drawRectangle({ x: ox - bleed * MM, y: oy - bleed * MM, width: (W + 2 * bleed) * MM, height: (H + 2 * bleed) * MM, color: t.bg });
  page.drawRectangle({ x: X(5), y: Y(143), width: 95 * MM, height: 138 * MM, borderColor: t.rule, borderWidth: 0.4, borderOpacity: 0.7 });

  // Logo
  const lw = 30;
  const scale = (lw * MM) / assets.logo.w;
  const lh = assets.logo.h * scale;
  page.drawSvgPath(assets.logo.d, { x: cx - (lw * MM) / 2 - assets.logo.x * scale, y: Y(12) + assets.logo.y * scale, scale, color: t.ink });

  // Filetto, CARTA VINI, nome del listino (rimpicciolito se è lungo)
  const below = 12 + lh / MM;
  page.drawLine({ start: { x: cx - 5 * MM, y: Y(below + 5) }, end: { x: cx + 5 * MM, y: Y(below + 5) }, thickness: 0.6, color: t.rule });
  centered(page, "CARTA VINI", { cx, y: Y(below + 11), face: assets.sans, size: 7.2, tracking: 0.42, color: t.accent });
  const label = FIXED_LISTS[card.list].label;
  const fit = Math.min(1, (76 * MM) / textPath(assets.serifItalic, label, 31).width);
  centered(page, label, { cx, y: Y(below + 23), face: assets.serifItalic, size: 31 * fit, color: t.accent });

  // QR su riquadro chiaro, con doppio filetto
  const qs = 46;
  const qTop = below + 31;
  page.drawRectangle({ x: cx - (qs / 2 + 2) * MM, y: Y(qTop + qs + 2), width: (qs + 4) * MM, height: (qs + 4) * MM, borderColor: t.rule, borderWidth: 0.4 });
  page.drawRectangle({ x: cx - (qs / 2) * MM, y: Y(qTop + qs), width: qs * MM, height: qs * MM, color: t.panel });
  drawQr(page, card.url, { x: cx - (qs / 2) * MM, y: Y(qTop + qs), size: qs * MM, color: t.modules });

  // Invito e ornamento
  centered(page, "Inquadra il codice per sfogliare la carta", { cx, y: Y(qTop + qs + 9), face: assets.serifItalic, size: 10.5, color: t.ink, opacity: 0.85 });
  const oy2 = Y(137.5);
  page.drawLine({ start: { x: cx - 9 * MM, y: oy2 }, end: { x: cx - 3 * MM, y: oy2 }, thickness: 0.5, color: t.rule });
  page.drawLine({ start: { x: cx + 3 * MM, y: oy2 }, end: { x: cx + 9 * MM, y: oy2 }, thickness: 0.5, color: t.rule });
  star(page, cx, oy2, 1.5 * MM, t.rule);
}

/** Segni di taglio agli angoli di un cartoncino, fuori dal formato. */
function cropMarks(page: PDFPage, ox: number, oy: number) {
  const len = 5 * MM;
  const off = 2 * MM;
  const color = rgb(0.45, 0.45, 0.45);
  const corners = [
    [ox, oy, -1, -1],
    [ox + W * MM, oy, 1, -1],
    [ox, oy + H * MM, -1, 1],
    [ox + W * MM, oy + H * MM, 1, 1],
  ] as const;
  for (const [x, y, sx, sy] of corners) {
    page.drawLine({ start: { x: x + sx * off, y }, end: { x: x + sx * (off + len), y }, thickness: 0.3, color });
    page.drawLine({ start: { x, y: y + sy * off }, end: { x, y: y + sy * (off + len) }, thickness: 0.3, color });
  }
}

export async function cartonciniPdf(cards: readonly Cartoncino[], impaginazione: Impaginazione, venueName: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`QR da tavolo · Carta Vini · ${venueName}`);
  pdf.setAuthor(venueName);
  pdf.setCreator("Carta Vini");
  pdf.setProducer("Carta Vini");
  pdf.setLanguage("it-IT");
  const assets = await loadAssets();

  if (impaginazione === "tipografia") {
    for (const card of cards) {
      const page = pdf.addPage([(W + 2 * BLEED) * MM, (H + 2 * BLEED) * MM]);
      page.setBleedBox(0, 0, (W + 2 * BLEED) * MM, (H + 2 * BLEED) * MM);
      page.setTrimBox(BLEED * MM, BLEED * MM, W * MM, H * MM);
      drawCard(page, card, assets, BLEED * MM, BLEED * MM, BLEED);
    }
  } else {
    // A4 orizzontale: i cartoncini affiancati, 12 mm di spazio per i segni di taglio.
    const pw = 297 * MM;
    const ph = 210 * MM;
    const gap = 12;
    const page = pdf.addPage([pw, ph]);
    const total = cards.length * W + (cards.length - 1) * gap;
    cards.forEach((card, i) => {
      const ox = (pw - total * MM) / 2 + i * (W + gap) * MM;
      const oy = (ph - H * MM) / 2;
      drawCard(page, card, assets, ox, oy, 0);
      cropMarks(page, ox, oy);
    });
  }
  return pdf.save();
}
