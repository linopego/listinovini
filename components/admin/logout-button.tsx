"use client";

import { signOut } from "next-auth/react";

export function LogoutButton() {
  return (
    <button
      type="button"
      onClick={() => signOut({ callbackUrl: "/admin/login" })}
      className="min-h-11 rounded-lg px-3 text-sm text-stone-600 hover:bg-stone-100"
    >
      Esci
    </button>
  );
}
