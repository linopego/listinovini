import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/admin/list-skeleton";
import { PromoForm } from "@/components/admin/promo-form";
import { WEEK_TITLE, weekPreset } from "@/lib/promo";
import { getPromoFormOptions, getRetroVenue } from "@/lib/retro";
import { requireAdminPage } from "@/lib/session";

export const metadata: Metadata = { title: "Nuova promo" };

/** Nuova promo; con ?preset=settimana parte da «Vino della settimana» (7 giorni da oggi), con ?vino=<id> da quel vino. */
export default function NewPromoPage({ searchParams }: PageProps<"/admin/promo/nuova">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <NewPromoData searchParams={searchParams} />
    </Suspense>
  );
}

async function NewPromoData({ searchParams }: { searchParams: PageProps<"/admin/promo/nuova">["searchParams"] }) {
  const user = await requireAdminPage();
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const venue = await getRetroVenue(user);
  await connection();
  const now = new Date();
  const options = await getPromoFormOptions(venue, now, null);
  const week = one(params.preset) === "settimana";
  const wine = options.wines.find((w) => w.id === one(params.vino));
  const preset = week ? weekPreset(now, venue.timezone) : null;
  return (
    <PromoForm
      key={`${week}:${wine?.id ?? ""}`}
      promo={null}
      initial={{
        title: week ? WEEK_TITLE : "",
        startsAt: preset?.startsAt ?? null,
        endsAt: preset?.endsAt ?? null,
        wineIds: wine ? [wine.id] : [],
      }}
      options={options}
      nowIso={now.toISOString()}
    />
  );
}
