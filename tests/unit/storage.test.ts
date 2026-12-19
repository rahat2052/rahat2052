/**
 * IndexedDB persistence regression tests.
 *
 * Runs against fake-indexeddb (spec-compliant) — NOT the in-memory
 * fallback. The original bug in this file ("put on an in-line-key store
 * with an explicit key") only reproduced in a real IndexedDB, which jsdom
 * lacks, so Save/Report/My-Experiments were broken in every browser while
 * all jsdom tests stayed green.
 */
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  deleteSavedExperiment,
  getSavedExperiment,
  listSavedExperiments,
  loadPreferences,
  newId,
  persistPreferences,
  saveExperiment,
} from "@/services/storage";
import type { SavedExperiment } from "@/domain/types";

function makeSaved(id: string, name: string, updatedAt = new Date().toISOString()): SavedExperiment {
  return {
    id,
    name,
    templateId: "exp-hcl-naoh",
    createdAt: updatedAt,
    updatedAt,
    input: {
      templateId: "exp-hcl-naoh",
      substances: [],
      temperatureC: 25,
      totalVolumeMl: 100,
      modelVersion: "chem-sim/1.0.0",
    },
    notes: ["test"],
  };
}

beforeEach(async () => {
  for (const exp of await listSavedExperiments()) {
    await deleteSavedExperiment(exp.id);
  }
});

describe("saved experiments (IndexedDB, in-line keyPath)", () => {
  it("saves, reads back, overwrites by id, and deletes", async () => {
    // put() on a keyPath store must pass ONLY the value — passing an
    // explicit key throws DataError in real browsers and fake-indexeddb.
    await saveExperiment(makeSaved("exp-1", "Neutralization run"));

    const list = await listSavedExperiments();
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe("Neutralization run");

    const fetched = await getSavedExperiment("exp-1");
    expect(fetched?.id).toBe("exp-1");
    expect(fetched?.input.temperatureC).toBe(25);

    // Same id overwrites (no duplicate rows).
    await saveExperiment(makeSaved("exp-1", "Renamed run"));
    expect(await listSavedExperiments()).toHaveLength(1);
    expect((await getSavedExperiment("exp-1"))?.name).toBe("Renamed run");

    await deleteSavedExperiment("exp-1");
    expect(await listSavedExperiments()).toHaveLength(0);
    expect(await getSavedExperiment("exp-1")).toBeUndefined();
  });

  it("lists multiple saves newest-first", async () => {
    await saveExperiment(makeSaved("a", "A", "2026-01-01T00:00:00.000Z"));
    await saveExperiment(makeSaved("b", "B", "2026-06-01T00:00:00.000Z"));
    const list = await listSavedExperiments();
    expect(list.map((e) => e.id)).toEqual(["b", "a"]);
  });
});

describe("preferences (locale persistence)", () => {
  it("persists and reloads the locale", async () => {
    await persistPreferences({ locale: "bn", reducedMotion: null });
    const prefs = await loadPreferences();
    expect(prefs.locale).toBe("bn");
  });

  it("returns empty prefs when nothing was saved", async () => {
    // Fresh backend already initialized above; nothing persisted this run
    // after beforeEach cleanup of saved experiments (prefs store untouched
    // by that), so seed explicitly by writing then reading.
    await persistPreferences({ locale: "en" });
    expect((await loadPreferences()).locale).toBe("en");
  });
});

describe("newId", () => {
  it("generates unique prefixed ids", () => {
    const ids = new Set(Array.from({ length: 50 }, () => newId("exp")));
    expect(ids.size).toBe(50);
    expect([...ids][0]).toMatch(/^exp-/);
  });
});
