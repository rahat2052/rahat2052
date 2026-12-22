import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { EXPERIMENT_BY_ID } from "@/data/experiments";

/**
 * Phase-7 audit: unknown experiment ids must return a REAL HTTP 404.
 *
 * With Cache Components + streaming, a request-time notFound() inside the
 * page runs after the shell is sent, so the status stays 200 (documented
 * "soft 404"). Running the check in Proxy — before any response starts —
 * lets us rewrite to the built-in not-found route, which responds 404 with
 * the friendly UI. Report ids are browser-local (IndexedDB) and cannot be
 * validated server-side; they keep the honest in-page missing state.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const match = pathname.match(/^\/experiments\/([^/]+)$/);
  if (match) {
    const id = decodeURIComponent(match[1]);
    if (!EXPERIMENT_BY_ID[id]) {
      return NextResponse.rewrite(new URL("/_not-found", request.url));
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: "/experiments/:path*",
};
