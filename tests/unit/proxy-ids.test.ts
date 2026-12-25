/**
 * Proxy report-id validation: well-formed ids (newId "ws"/"exp" — uuid or
 * legacy timestamp fallback) pass through to the honest in-page missing
 * state; malformed junk gets a REAL HTTP 404 before the shell starts.
 */
import { describe, it, expect } from "vitest";
import { isWellFormedReportId } from "@/proxy";

describe("report id proxy validation", () => {
  it("accepts every id shape newId can produce", () => {
    expect(isWellFormedReportId("ws-a2e65e2d-ce95-46ca-99dc-a249a5ffec16")).toBe(true);
    expect(isWellFormedReportId("exp-1766580000000-k3j9x2a")).toBe(true); // legacy fallback
    expect(isWellFormedReportId("ws-legacy-no-result")).toBe(true); // fixture style
  });

  it("rejects malformed junk and path probes", () => {
    const bad = [
      "no-such-report",
      "x",
      "123",
      "ws-",
      "EXP-123456",
      "../../etc/passwd",
      "ws_123456",
      "<script>alert(1)</script>",
      "",
    ];
    for (const id of bad) {
      expect(isWellFormedReportId(id), `should reject ${JSON.stringify(id)}`).toBe(false);
    }
  });
});
