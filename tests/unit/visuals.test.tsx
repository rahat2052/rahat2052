import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import {
  deriveVisuals,
  bubbleCount,
  precipitateHeightPx,
  PRECIPITATE_HEX,
} from "@/components/lab/visuals";
import { VesselGlyph } from "@/components/lab/VesselGlyph";
import { PhStrip } from "@/components/lab/PhStrip";
import { executeExperiment } from "@/engines/chemistry/execute";
import { runSimulation, MODEL_VERSION } from "@/engines/chemistry/simulate";
import { containerView } from "@/state/container-view";
import type {
  LabItem,
  LabContent,
  SimulationResult,
  SubstancePhase,
} from "@/domain/types";

/* ------------------------------------------------------------------ */
/* helpers — one engine result feeds BOTH the analysis panel and the   */
/* bench visuals (Phase-3 acceptance: same SimulationResult)           */
/* ------------------------------------------------------------------ */

function sim(
  parts: Array<{ id: string; mol?: number; phase?: SubstancePhase }>,
  totalVolumeMl = 100,
  temperatureC = 25,
): SimulationResult {
  return runSimulation({
    substances: parts.map((p) => ({
      compoundId: p.id,
      amount: { value: p.mol ?? 0.005, unit: "mol" as const },
      phase: p.phase ?? ("aqueous" as SubstancePhase),
    })),
    temperatureC,
    totalVolumeMl,
    modelVersion: MODEL_VERSION,
  });
}

function itemWith(
  contents: LabContent[],
  temperatureC = 25,
): LabItem {
  return {
    instanceId: "v1",
    equipmentId: "beaker",
    x: 20,
    y: 20,
    contents,
    temperatureC,
  };
}

function content(
  id: string,
  mol: number,
  phase: SubstancePhase,
  volumeMl = 0,
): LabContent {
  return {
    compoundId: id,
    amount: { value: mol, unit: "mol" },
    phase,
    ...(volumeMl > 0 ? { volumeMl } : {}),
  };
}

function visualsFor(
  contents: LabContent[],
  res: SimulationResult | null,
  temperatureC = 25,
) {
  return deriveVisuals([itemWith(contents, temperatureC)], {
    v1: res,
  }).v1;
}

/* ------------------------------------------------------------------ */
/* pure formulas (pinned)                                              */
/* ------------------------------------------------------------------ */

describe("visual formulas (engine number → pixels)", () => {
  it("bubble count ∝ gas moles", () => {
    expect(bubbleCount(0)).toBe(0);
    expect(bubbleCount(-1)).toBe(0);
    expect(bubbleCount(0.001)).toBe(3);
    expect(bubbleCount(0.005)).toBe(5);
    expect(bubbleCount(0.01)).toBe(7);
    expect(bubbleCount(0.0153)).toBe(9);
    expect(bubbleCount(1)).toBe(14); // saturates
  });

  it("precipitate layer height ∝ √grams", () => {
    expect(precipitateHeightPx(0)).toBe(0);
    expect(precipitateHeightPx(0.1433)).toBe(7.4);
    expect(precipitateHeightPx(2.3051)).toBe(17.7);
    expect(precipitateHeightPx(100)).toBe(24); // saturates
  });
});

/* ------------------------------------------------------------------ */
/* same SimulationResult feeds analysis numbers and visuals            */
/* ------------------------------------------------------------------ */

describe("visuals ← engine parity (Phase-3 acceptance)", () => {
  const res = sim([{ id: "agno3", mol: 0.001 }, { id: "nacl", mol: 0.001 }], 20);
  const contents = [
    content("agno3", 0.001, "aqueous", 10),
    content("nacl", 0.001, "aqueous", 10),
  ];
  const v = visualsFor(contents, res);

  it("precipitate grams on the glyph equal the analysis-panel mass", () => {
    const calc = res.calculated.find((c) =>
      c.label.includes("precipitate mass"),
    )!;
    const obs = res.observations.find((o) =>
      o.key.startsWith("precipitate-"),
    )!;
    expect(v.precipitateG).toBe(Number(obs.params?.massG)); // identical field
    expect(v.precipitateG).toBeCloseTo(calc.quantity.value, 3); // 0.143 vs 0.1433 g
    expect(v.precipitateColor).toBe(PRECIPITATE_HEX["precipitate-white"]);
  });

  it("gas moles on the glyph equal the analysis-panel gas quantity", () => {
    const g = sim([{ id: "na2co3" }, { id: "hno3", mol: 0.01 }]);
    const gv = visualsFor(
      [content("na2co3", 0.005, "aqueous", 10), content("hno3", 0.01, "aqueous", 10)],
      g,
    );
    const calc = g.calculated.find((c) => c.label.includes("gas produced"))!;
    expect(gv.bubbling).toBe(true);
    expect(gv.gasMoles).toBeCloseTo(calc.quantity.value, 6); // 0.005 mol CO2
    expect(gv.gasMoles).toBeCloseTo(0.005, 6);
  });

  it("temperature rise in the analysis ⇒ exothermic visual", () => {
    const r = sim([{ id: "hcl" }, { id: "naoh" }]);
    const v2 = visualsFor(
      [content("hcl", 0.005, "aqueous", 50), content("naoh", 0.005, "aqueous", 50)],
      r,
    );
    expect(v2.exothermic).toBe(true);
    expect(r.calculated.some((c) => c.label === "Temperature rise ΔT")).toBe(
      true,
    );
  });

  it("no-reaction stays visually quiet", () => {
    const r = sim([{ id: "nacl" }, { id: "h2o", phase: "liquid" }]);
    const v2 = visualsFor(
      [content("nacl", 0.005, "aqueous", 100), content("h2o", 0.5, "liquid", 100)],
      r,
    );
    expect(r.validationStatus).toBe("no-reaction");
    expect(v2.bubbling).toBe(false);
    expect(v2.gasMoles).toBe(0);
    expect(v2.precipitateColor).toBeNull();
    expect(v2.precipitateG).toBe(0);
    expect(v2.exothermic).toBe(false);
  });

  it("solid-dissolved observation clears the pieces on the bench", () => {
    // Zn + 2HCl: 0.005 mol Zn needs 0.01 mol HCl to disappear completely.
    const r = sim([{ id: "zn", phase: "solid" }, { id: "hcl", mol: 0.01 }]);
    expect(r.observations.some((o) => o.key === "solid-dissolved")).toBe(true);
    const contents = [
      content("zn", 0.002, "solid"),
      content("hcl", 0.005, "aqueous", 50),
    ];
    expect(visualsFor(contents, r).solidG).toBe(0);
    // …while an unreacted solid still shows its real mass (0.002 mol × 65.38 g/mol)
    expect(visualsFor(contents, null).solidG).toBeCloseTo(0.13076, 4);
  });

  it("indicator colour comes from the engine's solutionColor", () => {
    const r = sim([{ id: "naoh" }, { id: "phenolphthalein", mol: 0.001 }], 100);
    expect(r.solutionColor).toBeTruthy();
    const v2 = visualsFor(
      [content("naoh", 0.005, "aqueous", 50), content("phenolphthalein", 0.001, "aqueous", 50)],
      r,
    );
    expect(v2.color).toBe(r.solutionColor!.hex);
  });
});

/* ------------------------------------------------------------------ */
/* every observation key has a visual                                  */
/* ------------------------------------------------------------------ */

describe("visuals of a reaction that was carried out", () => {
  const outcomeOf = (contents: LabContent[]) => executeExperiment(contents, 25);
  const drawn = (contents: LabContent[], closed = false) => {
    const o = outcomeOf(contents);
    const vessel: LabItem = {
      ...itemWith(o.contents),
      run: { input: contents, startTemperatureC: 25, closed },
    };
    return deriveVisuals([vessel], { [vessel.instanceId]: o.result })[vessel.instanceId];
  };

  it("gas of every step counts: Ca + 2HCl, then Ca + 2H2O", () => {
    const v = drawn([content("ca", 0.01, "solid"), content("hcl", 0.01, "aqueous", 100)]);
    expect(v.gasMoles).toBeCloseTo(0.01, 6); // 0.005 + 0.005 mol H2
    expect(v.solidG).toBe(0);
  });

  it("pH strip and colour follow the contents once the vessel was changed", () => {
    // The report still says pH 7, colourless; copper sulfate went in afterwards.
    const input = [content("hcl", 0.005, "aqueous", 50), content("naoh", 0.005, "aqueous", 50)];
    const o = outcomeOf(input);
    const vessel: LabItem = {
      ...itemWith([...o.contents, content("cuso4", 0.005, "aqueous", 50)]),
      run: { input, startTemperatureC: 25, closed: true },
    };
    const { result, live } = containerView(vessel)!;
    const v = deriveVisuals([vessel], { v1: result }, { v1: live }).v1;
    expect(result.ph!.value).toBe(7);
    expect(v.phValue).toBeCloseTo(live.ph!.value, 10);
    expect(v.phValue).toBeLessThan(6);
    expect(v.color).toBe(live.solutionColor!.hex);
    expect(v.reactionGlow).toBe(0); // that reaction is over
  });

  it("a filtered precipitate stays visible in the dry vessel", () => {
    const agcl: LabContent = { ...content("formed:AgCl", 0.001, "solid"), precipitate: true };
    const vessel = itemWith([agcl]);
    const v = deriveVisuals([vessel], {})[vessel.instanceId];
    expect(v.solidG).toBeCloseTo(0.1433, 4);
    expect(v.precipitateG).toBe(0);
  });

  it("the precipitate layer weighs what is in the vessel, in its own colour", () => {
    const v = drawn([content("agno3", 0.002, "aqueous", 20), content("nabr", 0.002, "aqueous", 20)]);
    expect(v.precipitateG).toBeCloseTo(0.002 * 187.77, 3);
    expect(v.precipitateColor).toBe(PRECIPITATE_HEX["precipitate-yellow"]);
    expect(v.solidG).toBe(0);
  });

  it("zinc that is left over stays visible", () => {
    const v = drawn([content("zn", 0.01, "solid"), content("hcl", 0.01, "aqueous", 100)]);
    expect(v.solidG).toBeCloseTo(0.005 * 65.38, 3);
  });

  it("stops fizzing once the vessel has been changed", () => {
    const mixture = [content("nahco3", 0.005, "solid"), content("hcl", 0.01, "aqueous", 100)];
    expect(drawn(mixture).bubbling).toBe(true);
    expect(drawn(mixture, true)).toMatchObject({ bubbling: false, exothermic: false });
  });
});

describe("observation key → visual coverage", () => {
  const cases: Array<{
    key: string;
    res: SimulationResult;
    assert: (v: ReturnType<typeof visualsFor>) => void;
  }> = [
    {
      key: "gas-evolved",
      res: sim([{ id: "caco3", phase: "solid" }, { id: "hcl", mol: 0.01 }]),
      assert: (v) => expect(v.bubbling && v.gasMoles > 0).toBe(true),
    },
    {
      key: "precipitate-white",
      res: sim([{ id: "agno3", mol: 0.001 }, { id: "nacl", mol: 0.001 }], 20),
      assert: (v) =>
        expect([v.precipitateColor, v.precipitateG > 0]).toEqual([
          PRECIPITATE_HEX["precipitate-white"],
          true,
        ]),
    },
    {
      key: "precipitate-blue",
      res: sim([{ id: "cuso4", mol: 0.001 }, { id: "naoh", mol: 0.002 }], 20),
      assert: (v) =>
        expect([v.precipitateColor, v.precipitateG > 0]).toEqual([
          PRECIPITATE_HEX["precipitate-blue"],
          true,
        ]),
    },
    {
      key: "precipitate-brown",
      res: sim([{ id: "fecl3", mol: 0.001 }, { id: "naoh", mol: 0.003 }], 20),
      assert: (v) =>
        expect([v.precipitateColor, v.precipitateG > 0]).toEqual([
          PRECIPITATE_HEX["precipitate-brown"],
          true,
        ]),
    },
    {
      key: "precipitate-yellow",
      res: sim([{ id: "ki", mol: 0.001 }, { id: "pbno32", mol: 0.001 }], 20),
      assert: (v) =>
        expect([v.precipitateColor, v.precipitateG > 0]).toEqual([
          PRECIPITATE_HEX["precipitate-yellow"],
          true,
        ]),
    },
    {
      key: "precipitate-green",
      res: sim([{ id: "fecl2", mol: 0.001 }, { id: "naoh", mol: 0.002 }], 20),
      assert: (v) =>
        expect([v.precipitateColor, v.precipitateG > 0]).toEqual([
          PRECIPITATE_HEX["precipitate-green"],
          true,
        ]),
    },
    {
      key: "temperature-rise",
      res: sim([{ id: "hcl" }, { id: "naoh" }]),
      assert: (v) => expect(v.exothermic).toBe(true),
    },
    {
      key: "solution-warm",
      res: sim([{ id: "zn", phase: "solid" }, { id: "hcl" }]),
      assert: (v) => expect(v.exothermic).toBe(true), // −ΔH badge + warm halo
    },
    {
      key: "solid-dissolved",
      res: sim([{ id: "zn", phase: "solid" }, { id: "hcl", mol: 0.01 }]),
      assert: (v) => expect(v.solidG).toBe(0),
    },
    {
      key: "color-change",
      res: sim([{ id: "naoh" }, { id: "phenolphthalein", mol: 0.001 }], 100),
      assert: (v) => expect(v.color).toMatch(/^#/), // engine indicator hex
    },
    {
      key: "color-unchanged",
      res: sim([{ id: "hcl" }, { id: "naoh" }]),
      assert: (v) => expect(v.color.length > 0).toBe(true), // liquid still visible
    },
  ];

  for (const c of cases) {
    it(`${c.key} → visual`, () => {
      expect(
        c.res.observations.some((o) => o.key === c.key),
        `engine must emit ${c.key}`,
      ).toBe(true);
      const contents = c.res.observations.length
        ? [content("h2o", 0.5, "liquid", 100)]
        : [];
      c.assert(visualsFor(contents, c.res));
    });
  }
});

/* ------------------------------------------------------------------ */
/* glyph + strip rendering (jsdom)                                     */
/* ------------------------------------------------------------------ */

describe("VesselGlyph renders engine numbers", () => {
  it("bubbles: count and rate from gas moles", () => {
    const { getByTestId, unmount } = render(
      <VesselGlyph
        equipmentId="beaker"
        capacityMl={250}
        volumeMl={50}
        label="Beaker"
        gasMoles={0.005}
      />,
    );
    const g = getByTestId("vessel-bubbles");
    expect(g.getAttribute("data-bubble-count")).toBe("5");
    expect(g.getAttribute("data-gas-moles")).toBe("0.005");
    expect(g.querySelectorAll("circle")).toHaveLength(5);
    // rate ∝ moles: intensity 0.25 → 1.75 s per cycle
    const first = g.querySelector("circle") as SVGElement;
    expect(first.style.animationDuration).toBe("1.75s");
    unmount();

    const none = render(
      <VesselGlyph equipmentId="beaker" capacityMl={250} volumeMl={50} label="B" gasMoles={0} />,
    );
    expect(none.queryByTestId("vessel-bubbles")).toBeNull();
  });

  it("precipitate layer height from grams", () => {
    const { getByTestId } = render(
      <VesselGlyph
        equipmentId="beaker"
        capacityMl={250}
        volumeMl={50}
        label="Beaker"
        precipitateColor="#e6c453"
        precipitateG={2.3051}
      />,
    );
    const layer = getByTestId("precipitate-layer");
    expect(layer.getAttribute("data-mass-g")).toBe("2.3051");
    expect(layer.getAttribute("height")).toBe("17.7"); // px in viewBox units
  });

  it("exothermic −ΔH badge only when the engine heated the vessel", () => {
    const hot = render(
      <VesselGlyph equipmentId="beaker" capacityMl={250} volumeMl={50} label="B" exothermic />,
    );
    expect(hot.getByTestId("vessel-exothermic")).toBeTruthy();
    hot.unmount();
    const calm = render(
      <VesselGlyph equipmentId="beaker" capacityMl={250} volumeMl={50} label="B" exothermic={false} />,
    );
    expect(calm.queryByTestId("vessel-exothermic")).toBeNull();
  });

  it("temperature badge from the reading", () => {
    const { container } = render(
      <VesselGlyph
        equipmentId="beaker"
        capacityMl={250}
        volumeMl={50}
        label="B"
        temperatureC={36.3}
      />,
    );
    expect(container.textContent).toContain("36.3°C");
  });
});

describe("scale marks", () => {
  it.each([
    ["beaker", 250],
    ["conical-flask", 250],
    ["measuring-cylinder", 100],
    ["burette", 50],
    ["pipette", 10],
  ] as const)("%s: every mark is exactly where the liquid stands at that volume", (equipmentId, capacityMl) => {
    const glyph = (volumeMl: number) =>
      render(<VesselGlyph equipmentId={equipmentId} capacityMl={capacityMl} volumeMl={volumeMl} label="v" />);
    const empty = glyph(0);
    const marks = empty.getAllByTestId("scale-mark").map((m) => ({
      ml: Number(m.getAttribute("data-ml")),
      y: Number(m.getAttribute("data-y")),
    }));
    empty.unmount();
    expect(marks.length).toBeGreaterThanOrEqual(4);
    for (const { ml, y } of marks) {
      // A burette's scale counts what has been delivered, from 0 at the top.
      const { getByTestId, unmount } = glyph(equipmentId === "burette" ? capacityMl - ml : ml);
      expect(Number(getByTestId("liquid-surface").getAttribute("y1")), `${equipmentId} ${ml} mL`).toBeCloseTo(y, 1);
      unmount();
    }
  });

  it("vessels without a scale show none", () => {
    for (const equipmentId of ["test-tube", "watch-glass", "evaporating-dish", "dropper"]) {
      const { queryAllByTestId, unmount } = render(
        <VesselGlyph equipmentId={equipmentId} capacityMl={50} volumeMl={10} label="v" />,
      );
      expect(queryAllByTestId("scale-mark"), equipmentId).toHaveLength(0);
      unmount();
    }
  });
});

describe("PhStrip marker = engine pH", () => {
  it("neutral pH sits at the centre of the scale", () => {
    const { getByTestId } = render(<PhStrip ph={7} />);
    expect(getByTestId("ph-strip").getAttribute("data-ph")).toBe("7");
    expect(getByTestId("ph-strip-marker").style.left).toBe("calc(50% - 1px)");
  });

  it("acidic and basic pH map to their scale positions", () => {
    const acid = render(<PhStrip ph={1} />);
    expect(acid.getByTestId("ph-strip-marker").style.left).toContain("7.14");
    acid.unmount();
    const base = render(<PhStrip ph={13} />);
    expect(base.getByTestId("ph-strip-marker").style.left).toContain("92.8");
  });

  it("comes from the same engine result as the pH chip", () => {
    const r = sim([{ id: "hcl" }, { id: "naoh" }]);
    const { getByTestId } = render(<PhStrip ph={r.ph!.value} />);
    expect(getByTestId("ph-strip").getAttribute("data-ph")).toBe(
      r.ph!.value.toFixed(0),
    );
  });
});
