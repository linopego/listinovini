import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/admin/list-skeleton";
import { Movimenti, type MovimentiView } from "@/components/admin/movimenti";
import { formatNumericDate, parseReason, resolvePeriod, serviceDay } from "@/lib/movimenti";
import { getMovementLog, getReorder, getSoldReport, getWineOptions, venueBoundary } from "@/lib/movimenti-data";
import { getRetroVenue } from "@/lib/retro";
import { requireAdminPage } from "@/lib/session";

export const metadata: Metadata = { title: "Movimenti" };

const PAGE = 100;
const MAX_ROWS = 1000;

/**
 * Movimenti e riordino (punto 7.6), solo ADMIN. Vista e filtri stanno nell'indirizzo:
 * ?vista=registro|venduto|riordino&periodo=7g&dal=…&al=…&motivo=SALE&vino=<id>&limite=200
 */
export default function MovimentiPage({ searchParams }: PageProps<"/admin/movimenti">) {
  return (
    <>
      <h1 className="sr-only">Movimenti e riordino</h1>
      <Suspense fallback={<ListSkeleton />}>
        <MovimentiData searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function MovimentiData({ searchParams }: { searchParams: PageProps<"/admin/movimenti">["searchParams"] }) {
  const user = await requireAdminPage();
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;
  const venue = await getRetroVenue(user);
  await connection();
  const now = new Date();

  const boundary = venueBoundary(venue);
  const period = resolvePeriod({ periodo: one(params.periodo), dal: one(params.dal), al: one(params.al) }, now, venue.timezone, boundary);
  const reason = parseReason(one(params.motivo));
  const limit = Math.min(Math.max(Math.round(Number(one(params.limite)) / PAGE) * PAGE || PAGE, PAGE), MAX_ROWS);
  const wines = await getWineOptions(venue);
  const wineId = wines.some((w) => w.id === one(params.vino)) ? one(params.vino) : null;
  const vista = one(params.vista);

  let view: MovimentiView;
  if (vista === "riordino") {
    view = { kind: "riordino", data: await getReorder(venue, now), venueName: venue.name, date: formatNumericDate(now, venue.timezone) };
  } else if (vista === "venduto") {
    view = { kind: "venduto", data: await getSoldReport(venue, period, wineId) };
  } else {
    view = { kind: "registro", data: await getMovementLog(venue, period, { reason, wineId }, limit), limit };
  }

  return (
    <Movimenti
      view={view}
      period={{ key: period.key, fromDay: period.fromDay, toDay: period.toDay, label: period.label }}
      filters={{ reason, wineId }}
      wines={wines}
      today={serviceDay(now, venue.timezone, boundary)}
      boundary={boundary}
    />
  );
}
