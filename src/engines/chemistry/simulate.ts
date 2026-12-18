/**
 * Chemistry simulation engine.
 *
 * Contract (see engines/core/registry.ts): the engine is deterministic —
 * the same versioned input yields the same output. It returns scientific
 * results only; rendering components never decide outcomes.
 *
 * Scope: curated reactions from src/data/reactions.ts. Unmatched input
 * sets return `validationStatus: "not-modeled"` with explicit warnings —
 * the engine never invents a reaction.
 */
import type {
  CalculatedQuantity,
  ExperimentInput,
  GraphSeries,
  ReactionObservation,
  SimulationResult,
  Warning,
} from "@/domain/types";
import { REACTION_BY_ID } from "@/data/reactions";
import type { ReactionRecord } from "@/domain/types";
import { COMPOUND_BY_ID } from "@/data/compounds";
import { balanceEquation } from "./equation";
import { limitingReagent, molesToMass } from "./stoichiometry";
import { phNeutralization } from "./ph";
import { solveIdealGasLaw } from "./gas-laws";

export const MODEL_VERSION = "chem-sim/1.0.0";

export interface EngineValidation {
  ok: boolean;
  errors: string[];
}

/** Validate an experiment input before running. */
export function validateInput(input: ExperimentInput): EngineValidation {
  const errors: string[] = [];
  if (input.substances.length === 0) {
    errors.push("At least one substance is required");
  }
  for (const s of input.substances) {
    if (!COMPOUND_BY_ID[s.compoundId]) {
      errors.push(`Unknown compound: ${s.compoundId}`);
    }
    if (!Number.isFinite(s.amount.value) || s.amount.value < 0) {
      errors.push(`Invalid amount for ${s.compoundId}: must be a finite non-negative number`);
    }
    if (s.amount.value === 0) {
      errors.push(`Amount for ${s.compoundId} is zero — it cannot participate`);
    }
  }
  if (!Number.isFinite(input.temperatureC) || input.temperatureC < -273.15) {
    errors.push("Temperature must be above absolute zero");
  }
  if (input.temperatureC > 100 && input.substances.some((s) => s.phase === "aqueous")) {
    errors.push("Aqueous experiments are limited to ≤ 100 °C in this model");
  }
  if (input.modelVersion !== MODEL_VERSION) {
    errors.push(
      `Input produced with model ${input.modelVersion}, engine runs ${MODEL_VERSION} — revalidate before running`,
    );
  }
  return { ok: errors.length === 0, errors };
}

/** Molar amount of a substance, resolved from the quantity unit. */
function substanceMoles(sub: ExperimentInput["substances"][number]): number {
  const { value, unit } = sub.amount;
  switch (unit) {
    case "mol":
      return value;
    case "mmol":
      return value / 1000;
    case "g": {
      const c = COMPOUND_BY_ID[sub.compoundId];
      if (!c || !c.molarMassGmol) {
        throw new Error(`Cannot convert mass to moles: molar mass unknown for ${sub.compoundId}`);
      }
      return value / c.molarMassGmol;
    }
    case "mg": {
      const c = COMPOUND_BY_ID[sub.compoundId];
      if (!c || !c.molarMassGmol) {
        throw new Error(`Cannot convert mass to moles: molar mass unknown for ${sub.compoundId}`);
      }
      return value / 1000 / c.molarMassGmol;
    }
    case "M": {
      if (!sub.concentration || sub.concentration.unit !== "mL" && sub.concentration.unit !== "L") {
        throw new Error(`Molarity amount for ${sub.compoundId} requires concentration in mL or L`);
      }
      const volL =
        sub.concentration.unit === "mL" ? sub.concentration.value / 1000 : sub.concentration.value;
      return value * volL;
    }
    default:
      throw new Error(`Unsupported amount unit ${unit} for ${sub.compoundId}`);
  }
}

/** Compound ids that participate as reactants (order-independent match key). */
function reactantKey(ids: string[]): string {
  return [...ids].sort().join("|");
}

interface ReactionMatch {
  reaction: ReactionRecord;
}

/**
 * Match input compounds to a registered reaction.
 * Only exact set-matching against the curated registry is accepted.
 */
function matchReaction(input: ExperimentInput): ReactionMatch | null {
  const ids = input.substances.map((s) => s.compoundId);
  const key = reactantKey(ids);
  for (const r of Object.values(REACTION_BY_ID)) {
    const rxnIds = r.reactantCompoundIds;
    if (!rxnIds) continue;
    if (reactantKey(rxnIds) === key) return { reaction: r };
  }
  return null;
}

/**
 * Run the simulation. Deterministic: same input + MODEL_VERSION → same result.
 */
export function runSimulation(input: ExperimentInput): SimulationResult {
  const validation = validateInput(input);
  const warnings: Warning[] = [];
  const limitations: string[] = [];
  const computedAt = new Date().toISOString();

  const base: SimulationResult = {
    input,
    products: [],
    unreacted: [],
    calculated: [],
    observations: [],
    graphSeries: [],
    warnings: [],
    limitations: [],
    modelProvenance: { engine: "chemistry", modelVersion: MODEL_VERSION, computedAt },
    validationStatus: "not-modeled",
  };

  if (!validation.ok) {
    return {
      ...base,
      warnings: validation.errors.map((message) => ({
        severity: "danger" as const,
        message: `Input rejected: ${message}`,
      })),
      limitations: ["Simulation did not run because the input failed validation."],
    };
  }

  const match = matchReaction(input);
  if (!match) {
    return {
      ...base,
      warnings: [
        {
          severity: "info",
          message:
            "No supported reaction matches this combination of chemicals. This engine only simulates its curated reaction list — it never guesses outcomes.",
          messageBn:
            "এই রাসায়নিক সমন্বয়ের জন্য কোনো সমর্থিত প্রতিক্রিয়া নেই। ইঞ্জিন শুধু তার তালিকাভুক্ত প্রতিক্রিয়া সিমুলেট করে — ফলাফল কখনো অনুমান করে না।",
        },
      ],
      limitations: [
        "Reaction not in the curated registry (see Experiment Library for supported reactions).",
      ],
    };
  }

  const { reaction } = match;

  // Temperature guard
  if (reaction.validTemperatureC) {
    const { min, max } = reaction.validTemperatureC;
    if (input.temperatureC < min || input.temperatureC > max) {
      warnings.push({
        severity: "caution",
        message: `Model validity range for this reaction is ${min}–${max} °C; current ${input.temperatureC} °C is outside it.`,
      });
    }
  }

  /* ---------------- balance & stoichiometry ---------------- */
  const balanced = balanceEquation(reaction.equation);

  const molesByFormula: Record<string, number> = {};
  for (const s of input.substances) {
    const c = COMPOUND_BY_ID[s.compoundId];
    if (!c) continue;
    molesByFormula[c.formula] = (molesByFormula[c.formula] ?? 0) + substanceMoles(s);
  }

  const stoich = {
    parsed: balanced.parsed,
    reactantCoefficients: balanced.reactantCoefficients,
    productCoefficients: balanced.productCoefficients,
  };

  let lr;
  try {
    lr = limitingReagent(stoich, molesByFormula);
  } catch (e) {
    return {
      ...base,
      warnings: [
        {
          severity: "danger",
          message: `Stoichiometry failed: ${e instanceof Error ? e.message : String(e)}`,
        },
      ],
      limitations: ["Simulation aborted."],
    };
  }

  const calculated: CalculatedQuantity[] = [];
  const totalVolumeL = (input.totalVolumeMl ?? 100) / 1000;

  // Initial moles per reactant
  balanced.parsed.reactants.forEach((s, i) => {
    const moles = molesByFormula[s.formula] ?? 0;
    calculated.push({
      label: `Initial ${s.formula}`,
      quantity: { value: moles, unit: "mol" },
      derivation: "from input amounts (mass/volume × concentration)",
    });
    void i;
  });

  calculated.push({
    label: "Limiting reagent",
    quantity: { value: lr.limitingMoles, unit: "mol" },
    derivation: `min(nᵢ/νᵢ) over reactants → ${lr.limitingFormula}`,
  });
  calculated.push({
    label: "Extent of reaction ξ",
    quantity: { value: lr.extentOfReaction, unit: "mol" },
    derivation: "ξ = n_limiting / ν_limiting",
  });

  const products = lr.productMoles.map((p) => {
    const species = balanced.parsed.products.find((sp) => sp.formula === p.formula)!;
    calculated.push({
      label: `Formed ${p.formula}`,
      quantity: { value: p.moles, unit: "mol" },
      derivation: `ν(${p.formula}) × ξ`,
    });
    return {
      formula: p.formula,
      coefficient: species.coefficient,
      phase: species.phase,
      moles: p.moles,
    };
  });

  const unreacted = lr.unreacted
    .filter((u) => u.moles > 1e-12)
    .map((u) => {
      const species = balanced.parsed.reactants.find((sp) => sp.formula === u.formula)!;
      return { formula: u.formula, moles: u.moles, phase: species.phase };
    });

  /* ---------------- reaction-specific physics ---------------- */

  // Moles of water formed (for neutralization enthalpy & pH)
  const waterProduced =
    products.find((p) => p.formula === "H2O")?.moles ?? 0;

  let ph: SimulationResult["ph"];
  let temperatureC: SimulationResult["temperatureC"];

  // pH: compute from final composition for aqueous systems
  const acidIds = new Set(["hcl", "h2so4"]);
  const baseIds = new Set(["naoh"]);
  const initialAcidProtons = input.substances.reduce((acc, s) => {
    if (acidIds.has(s.compoundId)) {
      const moles = substanceMoles(s);
      return acc + moles * (s.compoundId === "h2so4" ? 2 : 1);
    }
    return acc;
  }, 0);
  const initialBaseOH = input.substances.reduce((acc, s) => {
    if (baseIds.has(s.compoundId)) return acc + substanceMoles(s);
    return acc;
  }, 0);

  if (reaction.type === "acid-base-neutralization") {
    const result = phNeutralization(initialAcidProtons, initialBaseOH, totalVolumeL);
    ph = { value: result.ph, method: result.method };
    limitations.push(...result.assumptions.map((a) => `pH model: ${a}`));

    // Temperature rise from neutralization enthalpy (adiabatic mixing).
    // Enthalpy is per mole of reaction as written, which equals ξ.
    if (reaction.enthalpyKJmol !== undefined && reaction.enthalpyKJmol !== null) {
      const molesRxn = lr.extentOfReaction;
      const heatReleasedJ = -reaction.enthalpyKJmol * 1000 * molesRxn;
      // Assume dilute aqueous: mass ≈ totalVolumeMl grams, c_p = 4.18 J/g·K
      const massG = input.totalVolumeMl ?? 100;
      const deltaT = heatReleasedJ / (massG * 4.18);
      const finalT = input.temperatureC + deltaT;
      temperatureC = {
        value: Math.round(finalT * 100) / 100,
        method: `Adiabatic mixing: ΔT = −ΔH·ξ / (m·c_p), m = ${massG} g, c_p = 4.18 J/g·K`,
      };
      limitations.push(
        "Temperature assumes adiabatic conditions (no heat loss to vessel or surroundings).",
      );
      calculated.push({
        label: "Heat released",
        quantity: { value: Math.round((heatReleasedJ / 1000) * 1000) / 1000, unit: "kJ" },
        derivation: "q = −ΔH × ξ (per mole of reaction as written)",
      });
      calculated.push({
        label: "Temperature rise ΔT",
        quantity: { value: Math.round(deltaT * 100) / 100, unit: "C" },
        derivation: "ΔT = q / (m × c_p)",
      });
    }
  } else if (reaction.type === "precipitation") {
    // Precipitate mass from limiting reagent
    const agcl = products.find((p) => p.formula === "AgCl");
    if (agcl && agcl.moles > 0) {
      const massG = molesToMass(agcl.moles, "AgCl");
      calculated.push({
        label: "AgCl precipitate mass",
        quantity: { value: Math.round(massG * 10000) / 10000, unit: "g" },
        derivation: "m = n(AgCl) × M(AgCl), M = 143.32 g/mol",
      });
    }
    // Remaining solution assumed neutral-ish (NaNO3/NaCl strong acid/base salts)
    ph = {
      value: 7,
      method: "Neutral salt solution (NaNO3/NaCl from strong acid + strong base) → pH 7 at 25 °C",
    };
    limitations.push(
      "pH assumes neutral products only; trace hydrolysis of Ag⁺ ignored.",
      "Residual AgCl solubility (Ksp ≈ 1.8×10⁻¹⁰) not solved — precipitate mass is stoichiometric.",
    );
    temperatureC = {
      value: input.temperatureC,
      method: "No temperature change modeled for precipitation in this release.",
    };
  } else if (reaction.type === "metal-acid") {
    // Temperature rise from reaction enthalpy (computed first so the gas
    // volume below can use the final temperature).
    if (reaction.enthalpyKJmol !== undefined && reaction.enthalpyKJmol !== null) {
      const molesRxn = lr.extentOfReaction;
      const heatReleasedJ = -reaction.enthalpyKJmol * 1000 * molesRxn;
      const massG = input.totalVolumeMl ?? 50;
      const deltaT = heatReleasedJ / (massG * 4.18);
      const finalT = input.temperatureC + deltaT;
      temperatureC = {
        value: Math.round(finalT * 100) / 100,
        method: `Adiabatic: ΔT = −ΔH·ξ / (m·c_p), m = ${massG} g solution`,
      };
      limitations.push(
        "Temperature assumes adiabatic conditions; real vessels lose heat.",
        "Reaction kinetics (surface area, passivation) are NOT modeled — completion quantities only.",
      );
      calculated.push({
        label: "Temperature rise ΔT",
        quantity: { value: Math.round(deltaT * 100) / 100, unit: "C" },
        derivation: "ΔT = (−ΔH × ξ) / (m × c_p)",
      });
    }

    // H2 volume via ideal gas law at the final temperature & 1 atm
    const h2 = products.find((p) => p.formula === "H2");
    if (h2 && h2.moles > 0) {
      const tempForGas = temperatureC?.value ?? input.temperatureC;
      const gas = solveIdealGasLaw({
        pressure: { value: 1, unit: "atm" },
        moles: h2.moles,
        temperature: { value: tempForGas, unit: "C" },
      });
      calculated.push({
        label: "H₂ gas produced",
        quantity: { value: h2.moles, unit: "mol" },
        derivation: "ν(H₂) × ξ",
      });
      calculated.push({
        label: "H₂ volume at final T, 1 atm",
        quantity: { value: Math.round(gas.volumeL * 1000) / 1000, unit: "L" },
        derivation: `Ideal gas law V = nRT/P at ${tempForGas} °C`,
      });
    }

    // pH from excess strong acid
    const remainingHClMoles = unreacted.find((u) => u.formula === "HCl")?.moles ?? 0;
    if (remainingHClMoles > 0) {
      const result = phNeutralization(remainingHClMoles, 0, totalVolumeL);
      ph = { value: result.ph, method: `${result.method} (excess HCl after reaction)` };
    } else {
      ph = {
        value: 7,
        method: "No excess strong acid remains; ZnCl2 solution treated as neutral (approximate)",
      };
      limitations.push(
        "ZnCl2 is slightly acidic in reality (Zn²⁺ hydrolysis); the model treats the neutralized solution as pH 7.",
      );
    }
  }

  /* ---------------- observations ---------------- */
  const observations: ReactionObservation[] = reaction.expectedObservations.map((o: ReactionObservation) => ({
    key: o.key,
    params: observationParams(o.key, lr, products, temperatureC?.value),
  }));

  /* ---------------- graph series ---------------- */
  const graphSeries: GraphSeries[] = buildGraphSeries(
    balanced.parsed.reactants.map((s, i) => ({
      formula: s.formula,
      initial: molesByFormula[s.formula] ?? 0,
      consumed: balanced.reactantCoefficients[i] * lr.extentOfReaction,
    })),
    products.map((p) => ({ formula: p.formula, moles: p.moles })),
  );

  /* ---------------- assemble ---------------- */
  limitations.push(...reaction.limitations);
  warnings.push(
    ...reaction.safety.hazardStatements.map((message: string): Warning => ({
      severity: "caution",
      message,
    })),
  );

  return {
    ...base,
    balancedEquation: balanced.equation,
    reactionId: reaction.id,
    reactionType: reaction.type,
    products,
    unreacted,
    limitingReagent: { formula: lr.limitingFormula, moles: lr.limitingMoles },
    calculated,
    ph,
    temperatureC,
    observations,
    graphSeries,
    warnings,
    limitations: [...new Set(limitations)],
    validationStatus: reaction.validated ? "validated" : "educational-approximation",
  };
}

function observationParams(
  key: ReactionObservation["key"],
  lr: ReturnType<typeof limitingReagent>,
  products: Array<{ formula: string; moles: number }>,
  temperatureC?: number,
): Record<string, number | string> {
  const params: Record<string, number | string> = {};
  if (key === "temperature-rise" && temperatureC !== undefined) {
    params.temperatureC = temperatureC;
  }
  if (key === "precipitate-white") {
    const agcl = products.find((p) => p.formula === "AgCl");
    if (agcl) {
      params.moles = Math.round(agcl.moles * 1e6) / 1e6;
      params.massG = Math.round(molesToMass(agcl.moles, "AgCl") * 1000) / 1000;
    }
  }
  if (key === "gas-evolved") {
    const h2 = products.find((p) => p.formula === "H2");
    if (h2) params.moles = Math.round(h2.moles * 1e6) / 1e6;
  }
  if (key === "solid-dissolved") {
    params.limiting = lr.limitingFormula;
  }
  return params;
}

function buildGraphSeries(
  reactants: Array<{ formula: string; initial: number; consumed: number }>,
  products: Array<{ formula: string; moles: number }>,
): GraphSeries[] {
  const species = [
    ...reactants.map((r) => ({
      label: `${r.formula} (initial ${r.initial.toFixed(4)} mol)`,
      y: Math.max(0, r.initial - r.consumed),
    })),
    ...products.map((p) => ({ label: p.formula, y: p.moles })),
  ];
  return [
    {
      id: "moles-after-reaction",
      label: "Moles of each species after reaction",
      points: species.map((s, i) => ({ x: i + 1, y: s.y })),
      xLabel: "Species (see Analysis list)",
      yLabel: "Moles",
      xUnit: "#",
      yUnit: "mol",
    },
  ];
}
