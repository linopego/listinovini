import { connection } from "next/server";
import { publicUrl, qrPng, qrSvg } from "@/lib/qr";
import { getRetroVenue } from "@/lib/retro";
import { getSessionUser } from "@/lib/session";

/** Download del QR della carta: ?formato=svg (predefinito) o ?formato=png. Solo ADMIN. */
export async function GET(request: Request) {
  await connection();
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") return new Response("Non autorizzato", { status: 403 });
  const venue = await getRetroVenue(user);
  const url = publicUrl(venue.slug);
  const format = new URL(request.url).searchParams.get("formato") === "png" ? "png" : "svg";
  const filename = `qr-carta-vini-${venue.slug}.${format}`;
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
