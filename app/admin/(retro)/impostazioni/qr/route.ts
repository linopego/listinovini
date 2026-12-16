import { connection } from "next/server";
import { MODE_PATH, modeFromPath } from "@/lib/listino";
import { publicUrl, qrPng, qrSvg } from "@/lib/qr";
import { getRetroVenue } from "@/lib/retro";
import { getSessionUser } from "@/lib/session";

/**
 * Download del QR della carta. Solo ADMIN.
 * ?listino=cena | dopocena (senza: /gelsi, che segue l'orario) · ?formato=svg (predefinito) | png
 */
export async function GET(request: Request) {
  await connection();
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") return new Response("Non autorizzato", { status: 403 });
  const venue = await getRetroVenue(user);
  const params = new URL(request.url).searchParams;
  const mode = modeFromPath(params.get("listino") ?? "") ?? undefined;
  const url = publicUrl(venue.slug, mode);
  const format = params.get("formato") === "png" ? "png" : "svg";
  const filename = `qr-carta-vini-${venue.slug}${mode ? `-${MODE_PATH[mode]}` : ""}.${format}`;
  const headers = {
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex",
  };
  if (format === "png") {
    const png = await qrPng(url);
    return new Response(new Uint8Array(png), { headers: { ...headers, "Content-Type": "image/png" } });
  }
  return new Response(await qrSvg(url), { headers: { ...headers, "Content-Type": "image/svg+xml; charset=utf-8" } });
}
