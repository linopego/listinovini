import { connection } from "next/server";
import { cartonciniPdf } from "@/lib/cartoncini";
import { publicUrl } from "@/lib/qr";
import { getRetroVenue } from "@/lib/retro";
import { getSessionUser } from "@/lib/session";

/**
 * Cartoncini da tavolo con i QR Cena e Dopocena, in PDF. Solo ADMIN.
 * ?per=tipografia (predefinito): una pagina A6 per cartoncino, con abbondanza · ?per=casa: A4 con segni di taglio.
 * I QR usano l'indirizzo pubblico di adesso, come quelli della scheda.
 */
export async function GET(request: Request) {
  await connection();
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") return new Response("Non autorizzato", { status: 403 });
  const venue = await getRetroVenue(user);
  const impaginazione = new URL(request.url).searchParams.get("per") === "casa" ? "casa" : "tipografia";
  const cards = (["DINNER", "LATE"] as const).map((mode) => ({ mode, url: publicUrl(venue.slug, mode) }));
  const pdf = await cartonciniPdf(cards, impaginazione, venue.name);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      // inline: sul telefono si apre l'anteprima, da lì si salva o si condivide con la tipografia
      "Content-Disposition": `inline; filename="qr-da-tavolo-${venue.slug}-${impaginazione}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
