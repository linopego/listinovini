import "server-only";
import bcrypt from "bcryptjs";
import type { AuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { z } from "zod";
import type { Role } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { clearFailures, isLimited, recordFailure } from "@/lib/rate-limit";

// Fuori da Vercel NextAuth ha bisogno dell'indirizzo pubblico: lo ricaviamo da SITE_URL.
if (!process.env.VERCEL && !process.env.NEXTAUTH_URL && process.env.SITE_URL) {
  process.env.NEXTAUTH_URL = process.env.SITE_URL;
}

const MAX_PER_ACCOUNT = 5; // tentativi falliti per email+IP ogni 15 minuti
const MAX_PER_IP = 20; // tentativi falliti per IP ogni 15 minuti

const CredentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(1).max(200),
});

// Hash fittizio: confrontiamo comunque una password anche se l'utente non esiste,
// così i tempi di risposta non rivelano quali email sono registrate.
const DUMMY_HASH = "$2b$12$dFpwv9UOhYVv7dVsTz34FeGOe/jxa1.8/9.LxW8LBQIziF9wbFpH2";

function clientIp(headers: Record<string, unknown> | undefined): string {
  const fwd = headers?.["x-forwarded-for"];
  const first = typeof fwd === "string" ? fwd.split(",")[0]?.trim() : undefined;
  const real = headers?.["x-real-ip"];
  return first || (typeof real === "string" ? real : "") || "sconosciuto";
}

export const authOptions: AuthOptions = {
  secret: process.env.AUTH_SECRET,
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: "/admin/login", error: "/admin/login" },
  providers: [
    CredentialsProvider({
      name: "Email e password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(raw, req) {
        const parsed = CredentialsSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;

        const ip = clientIp(req?.headers as Record<string, unknown> | undefined);
        const accountKey = `login:${email}:${ip}`;
        const ipKey = `login-ip:${ip}`;
        if (isLimited(accountKey, MAX_PER_ACCOUNT) || isLimited(ipKey, MAX_PER_IP)) {
          throw new Error("TroppiTentativi");
        }

        const user = await db.user.findUnique({ where: { email } });
        const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
        if (!user || !ok || !user.active) {
          recordFailure(accountKey);
          recordFailure(ipKey);
          return null;
        }

        clearFailures(accountKey);
        return { id: user.id, name: user.name, email: user.email, role: user.role };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub!;
        session.user.role = token.role as Role;
      }
      return session;
    },
  },
};
