import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/admin/list-skeleton";
import { PromoList } from "@/components/admin/promo-list";
import { getPromoList, getRetroVenue } from "@/lib/retro";
import { requireAdminPage } from "@/lib/session";

export const metadata: Metadata = { title: "Promo" };

/** Promo (punto 7.5), solo ADMIN: elenco con stato. */
export default function PromoPage() {
  return (
    <>
      <h1 className="sr-only">Promo</h1>
      <Suspense fallback={<ListSkeleton />}>
        <PromoData />
      </Suspense>
    </>
  );
}

async function PromoData() {
  const user = await requireAdminPage();
  const venue = await getRetroVenue(user);
  await connection();
  const promos = await getPromoList(venue, new Date());
  return <PromoList promos={promos} />;
}
