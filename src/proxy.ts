import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { EXPERIMENT_BY_ID } from "@/data/experiments";

/**
 * Report ids are created by newId("ws" | "exp") — `prefix-<uuid>` (or the
 * legacy `prefix-<ts>-<random>` fallback). The report DATA lives in the
 * visitor's browser, so a well-formed-but-unknown id can only be answered
 * by the honest in-page missing state — but malformed junk (scanners,
 * typos, path probes) never reaches the page: it gets a REAL HTTP 404
 * from the proxy, before any response starts.
 */
export function isWellFormedReportId(id: string): boolean {
  return /^(ws|exp)-[A-Za-z0-9][A-Za-z0-9-]{5,}$/.test(id);
}

/**
 * Phase-7 audit: unknown experiment ids must return a REAL HTTP 404.
 *
 * With Cache Components + streaming, a request-time notFound() inside the
 * page runs after the shell is sent, so the status stays 200 (documented
 * "soft 404"). Running the check in Proxy — before any response starts —
 * lets us rewrite to the built-in not-found route, which responds 404 with
 * the friendly UI. Well-formed report ids keep the honest in-page missing
 * state (client-local data); malformed report ids are rejected here too.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const experimentMatch = pathname.match(/^\/experiments\/([^/]+)$/);
  if (experimentMatch) {
    const id = decodeURIComponent(experimentMatch[1]);
    if (!EXPERIMENT_BY_ID[id]) {
      return NextResponse.rewrite(new URL("/_not-found", request.url));
    }
  }
  const reportMatch = pathname.match(/^\/report\/([^/]+)$/);
  if (reportMatch) {
    const id = decodeURIComponent(reportMatch[1]);
    if (!isWellFormedReportId(id)) {
      return NextResponse.rewrite(new URL("/_not-found", request.url));
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/experiments/:path*", "/report/:path*"],
};
