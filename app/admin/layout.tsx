import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Retro · Carta Vini", template: "%s · Retro Carta Vini" },
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminRootLayout({ children }: LayoutProps<"/admin">) {
  return <div className="min-h-screen bg-stone-50 text-stone-900">{children}</div>;
}
