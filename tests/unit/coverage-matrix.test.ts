import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { runSimulation, MODEL_VERSION } from "@/engines/chemistry/simulate";
import { COMPOUNDS } from "@/data/compounds";
import type { ExperimentInput, SubstancePhase } from "@/domain/types";

/**
 * Phase-2 coverage matrix: every pair of inventory chemicals is classified
 * under one canonical input and the full matrix is pinned as a committed
 * snapshot (one line per pair → readable git diffs).
 *
 * Regenerate after intentional data/rule changes:
 *   UPDATE_MATRIX=1 npx vitest run tests/unit/coverage-matrix.test.ts
 *
 * Line format (fields separated by "|", empty = not present):
 *   a+b|status|equation|pH|T|precipG|gasMol|reason
 *   - equation   : balanced equation (reacting pairs only)
 *   - pH / T     : engine values, toFixed(2)
 *   - precipG    : precipitate mass in g, toFixed(4)
 *   - gasMol     : gas produced in mol, toFixed(6)
 *   - reason     : not-modeled trigger (alkali | oxidising | oxide | other)
 */

const SNAPSHOT_PATH = path.resolve("tests/unit/coverage-matrix.snapshot.tsv");

const ALLOWED = new Set([
  "validated",
  "educational-approximation",
  "no-reaction",
  "not-modeled",
]);

/** Canonical input: 0.01 mol of each chemical, 25 °C, 100 mL total. */
function inputFor(aId: string, bId: string): ExperimentInput {
  const byId = new Map(COMPOUNDS.map((c) => [c.id, c]));
  const phaseOf = (id: string): SubstancePhase => {
    const c = byId.get(id)!;
    if (c.metal) return "solid";
    if (c.formula === "H2O") return "liquid";
    return "aqueous";
  };
  return {
    substances: [aId, bId].map((id) => ({
      compoundId: id,
      amount: { value: 0.01, unit: "mol" as const },
      phase: phaseOf(id),
    })),
    temperatureC: 25,
    totalVolumeMl: 100,
    modelVersion: MODEL_VERSION,
  };
}

function lineFor(aId: string, bId: string): string {
  const r = runSimulation(inputFor(aId, bId));
  const reacting =
    r.validationStatus === "validated" ||
    r.validationStatus === "educational-approximation";
  const equation = reacting ? (r.balancedEquation ?? "") : "";
  const ph = r.ph ? r.ph.value.toFixed(2) : "";
  const temp = r.temperatureC ? r.temperatureC.value.toFixed(2) : "";
  const precip = r.calculated.find((c) => c.label.includes("precipitate mass"));
  const gas = r.calculated.find((c) => c.label.includes("gas produced"));
  let reason = "";
  if (r.validationStatus === "not-modeled") {
    const msg = r.warnings[0]?.message ?? "";
    reason = msg.includes("Alkali")
      ? "alkali"
      : msg.includes("Oxidising")
        ? "oxidising"
        : msg.includes("Oxide")
          ? "oxide"
          : "other";
  }
  return [
    `${aId}+${bId}`,
    r.validationStatus,
    equation,
    ph,
    temp,
    precip ? precip.quantity.value.toFixed(4) : "",
    gas ? gas.quantity.value.toFixed(6) : "",
    reason,
  ].join("|");
}

function buildMatrix(): string[] {
  const lines: string[] = [];
  for (let i = 0; i < COMPOUNDS.length; i++) {
    for (let j = i + 1; j < COMPOUNDS.length; j++) {
      lines.push(lineFor(COMPOUNDS[i].id, COMPOUNDS[j].id));
    }
  }
  return lines;
}

function readSnapshot(): string[] {
  const raw = fs.readFileSync(SNAPSHOT_PATH, "utf8");
  return raw
    .split("\n")
    .filter((l) => l.length > 0 && !l.startsWith("#"));
}

describe("coverage matrix (Phase 2)", () => {
  it(
    "classifies all pairs and matches the committed snapshot",
    () => {
      const current = buildMatrix();

      // Structural invariants — hold with or without a snapshot file.
      const allowed = new Set(ALLOWED);
      for (const line of current) {
        const [key, status, equation, , , , , reason] = line.split("|");
        expect(allowed.has(status), `${key} → ${status}`).toBe(true);
        const reacting =
          status === "validated" || status === "educational-approximation";
        if (reacting) {
          expect(equation.length > 0, `${key} reacting without equation`).toBe(
            true,
          );
        }
        if (status === "not-modeled") {
          expect(
            ["alkali", "oxidising", "oxide", "other"].includes(reason),
            `${key} not-modeled without a reason`,
          ).toBe(true);
        }
      }
      expect(current).toHaveLength(
        (COMPOUNDS.length * (COMPOUNDS.length - 1)) / 2,
      );

      if (process.env.UPDATE_MATRIX) {
        const header = [
          "# coverage-matrix v1 — canonical input: 0.01 mol each, 25 °C, 100 mL.",
          "# Regenerate: UPDATE_MATRIX=1 npx vitest run tests/unit/coverage-matrix.test.ts",
        ];
        fs.writeFileSync(SNAPSHOT_PATH, [...header, ...current].join("\n") + "\n");
        return;
      }

      // Snapshot comparison, key-by-key (order-independent, readable diffs).
      expect(
        fs.existsSync(SNAPSHOT_PATH),
        "snapshot missing — run UPDATE_MATRIX=1 once",
      ).toBe(true);
      const committed = new Map(
        readSnapshot().map((l) => [l.split("|")[0], l] as const),
      );
      const mismatches: string[] = [];
      for (const line of current) {
        const key = line.split("|")[0];
        const expected = committed.get(key);
        if (expected === undefined) {
          mismatches.push(`+ ${line}  (not in snapshot)`);
        } else if (expected !== line) {
          mismatches.push(`~ ${key}\n    now: ${line}\n    was: ${expected}`);
        }
        committed.delete(key);
      }
      for (const orphan of committed.keys()) {
        mismatches.push(`- ${orphan}  (removed from inventory)`);
      }
      expect(mismatches.slice(0, 20)).toEqual([]);
      expect(mismatches).toHaveLength(0);
    },
    120000,
  );

  it(
    "is deterministic — two independent builds are identical",
    () => {
      expect(buildMatrix()).toEqual(buildMatrix());
    },
    120000,
  );
});
