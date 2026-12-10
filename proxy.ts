import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { authSecret, ensureAuthUrl } from "@/lib/env";

ensureAuthUrl();

/**
 * Primo filtro per il retro: senza sessione si va al login.
 * È solo una comodità di navigazione: i permessi veri sono controllati
 * nelle pagine e dentro ogni Server Action (lib/session.ts).
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isLogin = pathname === "/admin/login";

  let response: NextResponse;
  if (isLogin) {
    response = NextResponse.next();
  } else {
    const token = await getToken({ req: request, secret: authSecret() });
    if (token) {
      response = NextResponse.next();
    } else {
      const url = new URL("/admin/login", request.url);
      if (pathname !== "/admin") url.searchParams.set("callbackUrl", pathname + search);
      response = NextResponse.redirect(url);
    }
  }

  // Il retro non deve finire sui motori di ricerca.
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
