import { connection } from "next/server";
import { Suspense } from "react";
import { ListModeSwitch } from "@/components/admin/list-mode-switch";
import { LogoutButton } from "@/components/admin/logout-button";
import { RetroNav } from "@/components/admin/retro-nav";
import { Toaster } from "@/components/ui/toast";
import { getRetroVenue, listStatus } from "@/lib/retro";
import { requireUser } from "@/lib/session";

export default function RetroLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-stone-500">Caricamento…</p>}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  await connection();
  const venue = await getRetroVenue(user);
  const status = listStatus(venue, new Date());
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-1 px-1.5">
          <RetroNav isAdmin={user.role === "ADMIN"} userLabel={`${user.name} · ${user.role === "ADMIN" ? "Admin" : "Sala"}`} />
          <div className="flex shrink-0 items-center gap-0.5">
            <ListModeSwitch
              key={`${status.listMode}:${status.mode}`}
              status={status}
              isAdmin={user.role === "ADMIN"}
              lateStartsAt={venue.lateStartsAt}
              lateEndsAt={venue.lateEndsAt}
            />
            {user.role !== "ADMIN" && <LogoutButton compact />}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-3 pb-28">{children}</main>
      <footer className="mx-auto max-w-3xl px-4 pb-24 text-center text-xs text-stone-500">
        {venue.name} · {user.name} ({user.role === "ADMIN" ? "Admin" : "Sala"})
      </footer>
      <Toaster />
    </>
  );
}
