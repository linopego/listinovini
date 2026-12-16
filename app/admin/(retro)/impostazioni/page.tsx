import type { Metadata } from "next";
import { Suspense } from "react";
import { Impostazioni } from "@/components/admin/impostazioni";
import { ListSkeleton } from "@/components/admin/list-skeleton";
import { siteAddress } from "@/lib/env";
import { MODE_PATH } from "@/lib/listino";
import { publicUrl, qrSvg } from "@/lib/qr";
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
  const modes = ["DINNER", "LATE"] as const;
  const [data, ...svgs] = await Promise.all([getSettings(venue, user.id), ...modes.map((m) => qrSvg(publicUrl(venue.slug, m)))]);
  const codes = modes.map((mode, i) => ({ mode, path: MODE_PATH[mode], url: publicUrl(venue.slug, mode), svg: svgs[i] }));
  const { source, projectDomain, mismatch } = siteAddress();
  return <Impostazioni data={data} qr={{ codes, autoUrl: publicUrl(venue.slug), source, projectDomain, mismatch }} />;
}
