import type { Metadata } from "next";
import { Suspense } from "react";
import { Impostazioni } from "@/components/admin/impostazioni";
import { ListSkeleton } from "@/components/admin/list-skeleton";
import { siteAddress } from "@/lib/env";
import { FIXED_LISTS } from "@/lib/listino";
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
  const lists = Object.values(FIXED_LISTS);
  const [data, ...svgs] = await Promise.all([getSettings(venue, user.id), ...lists.map((l) => qrSvg(publicUrl(venue.slug, l.key)))]);
  const codes = lists.map((l, i) => ({ list: l.key, label: l.label, url: publicUrl(venue.slug, l.key), svg: svgs[i] }));
  const { source, projectDomain, mismatch } = siteAddress();
  return <Impostazioni data={data} qr={{ codes, autoUrl: publicUrl(venue.slug), source, projectDomain, mismatch }} />;
}
