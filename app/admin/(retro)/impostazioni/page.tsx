import type { Metadata } from "next";
import { Suspense } from "react";
import { Impostazioni } from "@/components/admin/impostazioni";
import { ListSkeleton } from "@/components/admin/list-skeleton";
import { hasSiteUrl, publicUrl, qrSvg } from "@/lib/qr";
import { getRetroVenue, getSettings } from "@/lib/retro";
import { requireAdminPage } from "@/lib/session";

export const metadata: Metadata = { title: "Impostazioni" };

/** Impostazioni (punto 7.7), solo ADMIN. */
export default function ImpostazioniPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <ImpostazioniData />
    </Suspense>
  );
}

async function ImpostazioniData() {
  const user = await requireAdminPage();
  const venue = await getRetroVenue(user);
  const url = publicUrl(venue.slug);
  const [data, svg] = await Promise.all([getSettings(venue, user.id), qrSvg(url)]);
  return <Impostazioni data={data} qr={{ svg, url, hasSiteUrl: hasSiteUrl() }} />;
}
