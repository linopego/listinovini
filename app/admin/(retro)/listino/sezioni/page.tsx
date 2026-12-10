import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/admin/list-skeleton";
import { Sezioni } from "@/components/admin/sezioni";
import { getListinoAdmin, getRetroVenue } from "@/lib/retro";
import { requireAdminPage } from "@/lib/session";

export const metadata: Metadata = { title: "Sezioni" };

export default function SezioniPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <SezioniData />
    </Suspense>
  );
}

async function SezioniData() {
  const user = await requireAdminPage();
  const venue = await getRetroVenue(user);
  const { sections } = await getListinoAdmin(venue);
  return <Sezioni sections={sections} />;
}
