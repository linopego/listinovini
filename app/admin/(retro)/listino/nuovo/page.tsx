import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/admin/list-skeleton";
import { WineForm } from "@/components/admin/wine-form";
import { getRetroVenue, getWineDetail, getWineFormOptions } from "@/lib/retro";
import { requireAdminPage } from "@/lib/session";

export const metadata: Metadata = { title: "Nuovo vino" };

/** Nuovo vino; con ?da=<id> parte da una copia (Duplica), con ?sezione=<id> dalla sezione scelta. */
export default function NewWinePage({ searchParams }: PageProps<"/admin/listino/nuovo">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <NewWineData searchParams={searchParams} />
    </Suspense>
  );
}

async function NewWineData({ searchParams }: { searchParams: PageProps<"/admin/listino/nuovo">["searchParams"] }) {
  const user = await requireAdminPage();
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const venue = await getRetroVenue(user);
  const fromId = one(params.da);
  const [options, copyOf] = await Promise.all([getWineFormOptions(venue), fromId ? getWineDetail(venue, fromId) : null]);
  const wanted = one(params.sezione);
  const sectionId = copyOf?.sectionId ?? options.sections.find((s) => s.id === wanted)?.id ?? options.sections[0]?.id ?? "";
  return <WineForm key={`${fromId ?? ""}:${sectionId}`} wine={null} copyOf={copyOf} options={options} defaultSectionId={sectionId} />;
}
