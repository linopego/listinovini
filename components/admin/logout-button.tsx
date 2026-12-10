"use client";

import { signOut } from "next-auth/react";
import { LogoutIcon } from "@/components/ui/icons";

export function LogoutButton({ compact = false }: { compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => signOut({ callbackUrl: "/admin/login" })}
      aria-label="Esci"
      title="Esci"
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-2 text-sm text-stone-600 hover:bg-stone-100"
    >
      {compact ? <LogoutIcon /> : "Esci"}
    </button>
  );
}
