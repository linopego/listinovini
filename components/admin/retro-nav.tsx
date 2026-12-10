"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { signOut } from "next-auth/react";
import { LogoutIcon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";

const TABS = [
  { href: "/admin", label: "Magazzino" },
  { href: "/admin/conta", label: "Conta" },
] as const;

/** Pagine solo ADMIN, nel menu "Altro". */
const ADMIN_PAGES = [
  { href: "/admin/listino", label: "Listino", detail: "Prezzi, vini, sezioni" },
  { href: "/admin/promo", label: "Promo", detail: "Vino della settimana, sconti, prezzi speciali" },
  { href: "/admin/movimenti", label: "Movimenti", detail: "Registro, venduto, da riordinare" },
  { href: "/admin/impostazioni", label: "Impostazioni", detail: "Orari, maggiorazione, QR, utenti" },
] as const;

export function RetroNav({ isAdmin, userLabel }: { isAdmin: boolean; userLabel: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const inAdminPage = ADMIN_PAGES.some((p) => pathname.startsWith(p.href));

  return (
    <nav aria-label="Sezioni del retro" className="flex min-w-0 gap-1">
      {TABS.map((l) => {
        const active = l.href === "/admin" ? pathname === "/admin" : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex h-11 items-center rounded-lg px-2.5 text-[15px] font-medium",
              active ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100",
            )}
          >
            {l.label}
          </Link>
        );
      })}
      {isAdmin && (
        <>
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Altro: listino, promo, movimenti, impostazioni, esci"
            aria-haspopup="dialog"
            className={cn(
              "inline-flex h-11 w-11 items-center justify-center rounded-lg",
              inAdminPage ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100",
            )}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden>
              <circle cx="5" cy="12" r="2" />
              <circle cx="12" cy="12" r="2" />
              <circle cx="19" cy="12" r="2" />
            </svg>
          </button>
          <Sheet open={open} onClose={() => setOpen(false)} title="Altro" description={userLabel}>
            <ul className="space-y-2">
              {ADMIN_PAGES.map((p) => {
                const active = pathname.startsWith(p.href);
                return (
                  <li key={p.href}>
                    <Link
                      href={p.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-16 flex-col justify-center rounded-xl border px-4 py-2",
                        active ? "border-stone-900 bg-stone-900 text-white" : "border-stone-200 bg-white hover:bg-stone-50",
                      )}
                    >
                      <span className="text-base font-semibold">{p.label}</span>
                      <span className={cn("text-sm", active ? "text-stone-300" : "text-stone-600")}>{p.detail}</span>
                    </Link>
                  </li>
                );
              })}
              <li>
                <button
                  type="button"
                  onClick={() => signOut({ callbackUrl: "/admin/login" })}
                  className="flex min-h-14 w-full items-center gap-3 rounded-xl px-4 text-left text-base font-medium text-stone-700 hover:bg-stone-100"
                >
                  <LogoutIcon />
                  Esci
                </button>
              </li>
            </ul>
          </Sheet>
        </>
      )}
    </nav>
  );
}
