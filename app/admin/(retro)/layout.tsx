import { Suspense } from "react";
import { LogoutButton } from "@/components/admin/logout-button";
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
  return (
    <>
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-stone-200 bg-white/95 px-4 py-2 backdrop-blur">
        <div className="text-sm">
          <span className="font-semibold">Carta Vini</span>
          <span className="ml-2 text-stone-500">
            {user.name} · {user.role === "ADMIN" ? "Admin" : "Sala"}
          </span>
        </div>
        <LogoutButton />
      </header>
      <main className="mx-auto max-w-3xl p-4">{children}</main>
    </>
  );
}
