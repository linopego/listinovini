import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/admin/login-form";

export const metadata: Metadata = { title: "Accesso" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6 py-12">
      <h1 className="text-2xl font-semibold tracking-tight">Carta Vini</h1>
      <p className="mt-1 text-sm text-stone-600">Accesso al retro</p>
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
