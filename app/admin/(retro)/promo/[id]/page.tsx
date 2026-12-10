import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/admin/list-skeleton";
import { PromoForm } from "@/components/admin/promo-form";
import { getPromoDetail, getPromoFormOptions, getRetroVenue } from "@/lib/retro";
import { requireAdminPage } from "@/lib/session";

export const metadata: Metadata = { title: "Promo" };

export default function PromoDetailPage({ params }: PageProps<"/admin/promo/[id]">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <PromoDetailData params={params} />
    </Suspense>
  );
}

async function PromoDetailData({ params }: { params: PageProps<"/admin/promo/[id]">["params"] }) {
  const user = await requireAdminPage();
  const { id } = await params;
  const venue = await getRetroVenue(user);
  await connection();
  const now = new Date();
  const [promo, options] = await Promise.all([getPromoDetail(venue, id, now), getPromoFormOptions(venue, now, id)]);
  if (!promo) notFound();
  return <PromoForm key={promo.id} promo={promo} initial={promo} options={options} nowIso={now.toISOString()} />;
}
