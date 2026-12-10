import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    include: ["**/*.test.ts"],
    exclude: ["node_modules/**", ".next/**", "generated/**"],
    // I test devono dare lo stesso risultato su qualunque macchina: il fuso del
    // processo non deve contare, solo quello del locale passato alle funzioni.
    env: { TZ: "America/New_York" },
  },
});
