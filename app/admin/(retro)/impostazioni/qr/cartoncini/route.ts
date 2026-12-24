import { connection } from "next/server";
import { cartonciniPdf } from "@/lib/cartoncini";
import type { FixedKey } from "@/lib/listino";
import { publicUrl } from "@/lib/qr";
import { getRetroVenue } from "@/lib/retro";
import { getSessionUser } from "@/lib/session";

/**
 * Cartoncini da tavolo con i QR Cena e Dopocena, in PDF. Solo ADMIN.
 * ?per=tipografia (predefinito): una pagina A6 per cartoncino, con abbondanza · ?per=casa: A4 con segni di taglio.
 * Senza altro: Cena e Dopocena. ?listino=natale: solo «Aperitivo di Natale» (sull'A4 due copie).
 * I QR usano l'indirizzo pubblico di adesso, come quelli della scheda.
 */
export async function GET(request: Request) {
  await connection();
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") return new Response("Non autorizzato", { status: 403 });
  const venue = await getRetroVenue(user);
  const params = new URL(request.url).searchParams;
  const impaginazione = params.get("per") === "casa" ? "casa" : "tipografia";
  const natale = params.get("listino") === "natale";
  const lists: FixedKey[] = !natale ? ["cena", "dopocena"] : impaginazione === "casa" ? ["natale", "natale"] : ["natale"];
  const cards = lists.map((list) => ({ list, url: publicUrl(venue.slug, list) }));
  const pdf = await cartonciniPdf(cards, impaginazione, venue.name);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      // inline: sul telefono si apre l'anteprima, da lì si salva o si condivide con la tipografia
      "Content-Disposition": `inline; filename="qr-da-tavolo-${venue.slug}${natale ? "-natale" : ""}-${impaginazione}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
