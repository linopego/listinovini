import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/admin/list-skeleton";
import { Listino } from "@/components/admin/listino";
import { getListinoAdmin, getRetroVenue } from "@/lib/retro";
import { requireAdminPage } from "@/lib/session";

export const metadata: Metadata = { title: "Listino" };

/** Listino (punto 7.4), solo ADMIN. */
export default function ListinoPage() {
  return (
    <>
      <h1 className="sr-only">Listino</h1>
      <Suspense fallback={<ListSkeleton />}>
        <ListinoData />
      </Suspense>
    </>
  );
}

async function ListinoData() {
  const user = await requireAdminPage();
  const venue = await getRetroVenue(user);
  const data = await getListinoAdmin(venue);
  return <Listino {...data} />;
}
