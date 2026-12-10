import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/admin/list-skeleton";
import { Magazzino } from "@/components/admin/magazzino";
import { getRetroVenue, getStockList } from "@/lib/retro";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Magazzino" };

/** Schermata iniziale del retro: il magazzino (punto 7.2). Giacenze lette a ogni richiesta. */
export default function MagazzinoPage() {
  return (
    <>
      <h1 className="sr-only">Magazzino</h1>
      <Suspense fallback={<ListSkeleton />}>
        <MagazzinoData />
      </Suspense>
    </>
  );
}

async function MagazzinoData() {
  const user = await requireUser();
  const venue = await getRetroVenue(user);
  const { sections, wines } = await getStockList(venue);
  return <Magazzino sections={sections} wines={wines} />;
}
