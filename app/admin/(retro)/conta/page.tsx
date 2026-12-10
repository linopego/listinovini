import type { Metadata } from "next";
import { Suspense } from "react";
import { Conta } from "@/components/admin/conta";
import { ListSkeleton } from "@/components/admin/list-skeleton";
import { getRetroVenue, getStockList } from "@/lib/retro";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Conta" };

/** Conta inventario (punto 7.3). */
export default function ContaPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <ContaData />
    </Suspense>
  );
}

async function ContaData() {
  const user = await requireUser();
  const venue = await getRetroVenue(user);
  const { sections, wines } = await getStockList(venue);
  return <Conta sections={sections} wines={wines} />;
}
