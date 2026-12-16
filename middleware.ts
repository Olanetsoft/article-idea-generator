import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Short URL domain & primary canonical site domain
const SHORT_URL_DOMAIN = "aigl.ink";
const PRIMARY_SITE_ORIGIN = "https://www.articleideagenerator.com";

export function middleware(request: NextRequest) {
  const host = (request.headers.get("host") || "").toLowerCase();
  const pathname = request.nextUrl.pathname;

  // Check if request is from the short URL domain (aigl.ink)
  if (host === SHORT_URL_DOMAIN || host === `www.${SHORT_URL_DOMAIN}`) {
    // Root path on aigl.ink -> redirect to main site URL shortener
    if (pathname === "/") {
      return NextResponse.redirect(
        new URL("/tools/url-shortener", PRIMARY_SITE_ORIGIN),
      );
    }

    // Allow canonical /r/[code] redirect routes on the short domain
    if (/^\/r\/[^/]+$/.test(pathname)) {
      return NextResponse.next();
    }

    // Single-segment path on aigl.ink -> treat as short code and rewrite to /r/[code]
    const code = pathname.slice(1);
    if (code && !code.includes("/")) {
      return NextResponse.rewrite(new URL(`/r/${code}`, request.url));
    }

    // Multi-segment app paths (/dashboard/*, /tools/*, etc.) should live on the main domain
    return NextResponse.redirect(
      new URL(`${pathname}${request.nextUrl.search}`, PRIMARY_SITE_ORIGIN),
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder files
     * - API routes (handled separately)
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\..*|api).*)",
  ],
};
