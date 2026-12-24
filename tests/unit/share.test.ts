import { describe, expect, it } from "vitest";
import { decodeWorkspace, encodeWorkspace, workspaceShareUrl } from "@/engines/bench/share";
import type { LabWorkspace } from "@/domain/types";

const bench: LabWorkspace = {
  version: 1,
  items: [
    {
      instanceId: "beaker-a",
      equipmentId: "beaker",
      x: 20,
      y: 40,
      contents: [
        { compoundId: "hcl", amount: { value: 0.005, unit: "mol" }, phase: "aqueous", volumeMl: 50 },
      ],
      temperatureC: 25,
    },
  ],
  log: [],
};

describe("bench share links", () => {
  it("round-trips a workspace through the hash", () => {
    const decoded = decodeWorkspace(`#${encodeWorkspace(bench)}`);
    expect(decoded?.items).toHaveLength(1);
    expect(decoded?.items[0].contents[0].compoundId).toBe("hcl");
  });

  it("rejects junk", () => {
    expect(decodeWorkspace("#w=%%%")).toBeNull();
    expect(decodeWorkspace("#other")).toBeNull();
  });

  it("builds a lab URL", () => {
    const url = workspaceShareUrl("https://example.test", "/lab", bench);
    expect(url).toMatch(/^https:\/\/example.test\/lab#w=/);
    expect(decodeWorkspace(url!.slice(url!.indexOf("#")))?.items[0].instanceId).toBe("beaker-a");
  });
});
