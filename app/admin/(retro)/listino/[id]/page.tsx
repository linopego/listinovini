import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/admin/list-skeleton";
import { WineForm } from "@/components/admin/wine-form";
import { getRetroVenue, getWineDetail, getWineFormOptions } from "@/lib/retro";
import { requireAdminPage } from "@/lib/session";

export const metadata: Metadata = { title: "Scheda vino" };

export default function WinePage({ params }: PageProps<"/admin/listino/[id]">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <WineData params={params} />
    </Suspense>
  );
}

async function WineData({ params }: { params: PageProps<"/admin/listino/[id]">["params"] }) {
  const user = await requireAdminPage();
  const { id } = await params;
  const venue = await getRetroVenue(user);
  const [wine, options] = await Promise.all([getWineDetail(venue, id), getWineFormOptions(venue)]);
  if (!wine) notFound();
  return <WineForm key={wine.id} wine={wine} options={options} defaultSectionId={wine.sectionId} />;
}
