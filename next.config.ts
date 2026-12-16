import type { NextConfig } from "next";

// Intestazioni di sicurezza: il browser non indovina i tipi dei file, non passa ad altri siti
// l'indirizzo completo delle pagine e non concede fotocamera, microfono o posizione.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

// Il retro non si può incorniciare in altri siti (niente clic "rubati" sui pulsanti).
// La carta invece sì: il sito del locale potrebbe mostrarla in una pagina.
const noFraming = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // I cartoncini dei QR leggono font e logo dal disco: vanno inclusi nella funzione su Vercel.
  outputFileTracingIncludes: {
    "/admin/impostazioni/qr/cartoncini": ["./assets/fonts/*.ttf", "./public/logo-gelsi.svg"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/admin", headers: noFraming },
      { source: "/admin/:path*", headers: noFraming },
      { source: "/api/:path*", headers: noFraming },
    ];
  },
};

export default nextConfig;
