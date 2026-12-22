/**
 * Chemistry simulation engine.
 *
 * Contract (see engines/core/registry.ts): the engine is deterministic —
 * the same versioned input yields the same output. It returns scientific
 * results only; rendering components never decide outcomes.
 *
 * Scope: curated reactions from src/data/reactions.ts plus the Phase 1
 * rule engine (src/engines/chemistry/rules/) — neutralisation, carbonate
 * gas, Ksp precipitation, activity-series displacement, metal–water.
 * Combinations no rule covers return an honest "no-reaction" /
 * "not-modeled" status with explicit warnings — the engine never invents
 * a reaction.
 */
import type {
  CalculatedQuantity,
  ExperimentInput,
  GraphSeries,
  PhaseLabel,
  ReactionObservation,
  SimulationResult,
  SubstancePhase,
  Warning,
} from "@/domain/types";
import { findReactionsForReactants } from "@/data/reactions";
import type { ReactionRecord } from "@/domain/types";
import { COMPOUNDS, COMPOUND_BY_ID } from "@/data/compounds";
import { balanceEquation } from "./equation";
import { limitingReagent, molesToMass } from "./stoichiometry";
import { phNeutralization, phWeakAcid, phWeakBase } from "./ph";
import { solveIdealGasLaw } from "./gas-laws";
import { generateReaction, notModeledReason } from "./rules/generate";
import { HYDROLYSIS } from "./rules/data";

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
  // Phase-7 audit hardening: runtime data (restored saves, tampered IndexedDB)
  // bypasses the type system — reject unsupported units/phases as honest
  // validation errors instead of letting substanceMoles()/phaseLabel() throw.
  const SUPPORTED_UNITS = new Set(["mol", "mmol", "g", "mg", "M"]);
  const SUPPORTED_PHASES = new Set(["solid", "liquid", "gas", "aqueous"]);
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
    if (!SUPPORTED_UNITS.has(s.amount.unit)) {
      errors.push(`Unsupported amount unit for ${s.compoundId}: ${String(s.amount.unit)}`);
    }
    if (!SUPPORTED_PHASES.has(s.phase)) {
      errors.push(`Unsupported phase for ${s.compoundId}: ${String(s.phase)}`);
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

/** Convert the user-supplied phase to the engine's display phase label. */
function phaseLabel(phase: SubstancePhase): PhaseLabel {
  switch (phase) {
    case "solid":
      return "s";
    case "liquid":
      return "l";
    case "gas":
      return "g";
    case "aqueous":
      return "aq";
  }
}

/**
 * Honest fallback inventory: no-reaction / not-modeled results keep the
 * exact input species as unreacted rows, with amounts and phases converted
 * from those inputs. No product set is invented.
 */
function untouchedInputs(input: ExperimentInput): SimulationResult["unreacted"] {
  return input.substances.flatMap((sub) => {
    const compound = COMPOUND_BY_ID[sub.compoundId];
    if (!compound) return [];
    const moles = substanceMoles(sub);
    return moles > 0 ? [{ formula: compound.formula, moles, phase: phaseLabel(sub.phase) }] : [];
  });
}

interface ReactionMatch {
  reaction: ReactionRecord;
  warnings: Warning[];
}

/**
 * Match input compounds to a registered reaction.
 * Subset match: every reactant of a registered reaction must be present
 * (extra spectators/products in the container do not block matching).
 * The most specific match (most reactants) wins; multiple matches are
 * reported as an informational warning — never silently hidden.
 */
function matchReaction(input: ExperimentInput): ReactionMatch | null {
  const ids = input.substances.map((s) => s.compoundId);
  const matches = findReactionsForReactants(ids);
  if (matches.length === 0) return null;
  const warnings: Warning[] = [];
  if (matches.length > 1) {
    warnings.push({
      severity: "info",
      message: `Multiple registered reactions apply (${matches.map((m) => m.id).join(", ")}); computing the most specific one.`,
    });
  }
  return { reaction: matches[0], warnings };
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

  const molesById: Record<string, number> = {};
  for (const s of input.substances) {
    molesById[s.compoundId] = (molesById[s.compoundId] ?? 0) + substanceMoles(s);
  }

  let match = matchReaction(input);
  let fallback: {
    status: "no-reaction" | "not-modeled";
    warning: Warning;
    limitation: string;
  } | null = null;
  if (!match) {
    const reason = notModeledReason(input);
    if (reason) {
      fallback = {
        status: "not-modeled",
        warning: { severity: "info", message: reason.en, messageBn: reason.bn },
        limitation:
          reason.limitationEn ??
          "This combination is known to react in a real lab, but its pathway is not implemented in this release — the engine reports that explicitly instead of guessing products.",
      };
    } else {
      match = generateReaction(input, molesById);
      if (!match) {
        fallback = {
          status: "no-reaction",
          warning: {
            severity: "info",
            message:
              "No supported reaction matches this combination of chemicals — neither the curated reaction list nor the rule engine (neutralisation, carbonate gas, Ksp precipitation, activity-series displacement) covers it, and this engine never guesses outcomes. Physical properties below are still computed.",
            messageBn:
              "এই রাসায়নিক সমন্বয়ের জন্য কোনো সমর্থিত প্রতিক্রিয়া নেই — তালিকাভুক্ত প্রতিক্রিয়া তালিকা কিংবা রুল ইঞ্জিন (নিউট্রালাইজেশন, কার্বনেট গ্যাস, Ksp অবক্ষেপ, অ্যাক্টিভিটি সিরিজ ডিসপ্লেসমেন্ট) এটি কভার করে না — ইঞ্জিন ফলাফল কখনো অনুমান করে না। নিচের ভৌত বৈশিষ্ট্যগুলো তবুও গণনা করা হয়।",
          },
          limitation:
            "Reaction not covered by the curated registry or the rule engine — no reaction outcome (products, yield, heat) is reported.",
        };
      }
    }
  }
  if (!match) {
    const f = fallback!;
    /* -------- properties-only evaluation (no reaction / not modeled) --------
     * The engine still computes honest physical quantities (pH from sourced
     * acid/base data, indicator color, solution tint) and explicitly reports
     * that no reaction outcome can be predicted. Nothing is invented. */
    const warningsP: Warning[] = [f.warning];
    const limitationsP: string[] = [f.limitation];
    const molesByFormulaP: Record<string, number> = {};
    for (const s of input.substances) {
      const c = COMPOUND_BY_ID[s.compoundId];
      if (!c) continue;
      molesByFormulaP[c.formula] = (molesByFormulaP[c.formula] ?? 0) + substanceMoles(s);
    }
    const volumeLP = (input.totalVolumeMl ?? 100) / 1000;
    const phInfo = phFromRemainingMoles(molesByFormulaP, volumeLP);
    if (phInfo) {
      limitationsP.push(...phInfo.assumptions.map((a) => `pH model: ${a}`));
    } else {
      limitationsP.push("pH not modeled for this composition (equilibrium not sourced).");
    }
    const indicatorsP = input.substances
      .map((s) => COMPOUND_BY_ID[s.compoundId])
      .filter((c): c is NonNullable<typeof c> => !!c && !!c.indicator);
    let solutionColor: SimulationResult["solutionColor"];
    const observationsP: ReactionObservation[] = [];
    if (phInfo && indicatorsP.length > 0) {
      const ind = indicatorsP[0];
      const col = indicatorColorAt(ind.indicator!, phInfo.ph);
      solutionColor = {
        hex: col.hex,
        name: col.name,
        method: `${ind.name} at pH ${phInfo.ph.toFixed(2)} → ${col.name} (transition ${ind.indicator!.phLow}–${ind.indicator!.phHigh})`,
      };
      observationsP.push({ key: "color-change" });
    } else if (!phInfo) {
      const colored = Object.keys(molesByFormulaP)
        .map((f) => COMPOUNDS.find((c) => c.formula === f && c.colorHex && molesByFormulaP[f] > 1e-12))
        .find(Boolean);
      if (colored) {
        solutionColor = {
          hex: colored.colorHex!,
          name: colored.color ?? "solution color",
          method: `Intrinsic color of ${colored.name} (data record)`,
        };
      }
    } else {
      const colored = Object.keys(molesByFormulaP)
        .map((f) => COMPOUNDS.find((c) => c.formula === f && c.colorHex && molesByFormulaP[f] > 1e-12))
        .find(Boolean);
      if (colored) {
        solutionColor = {
          hex: colored.colorHex!,
          name: colored.color ?? "solution color",
          method: `Intrinsic color of ${colored.name} (data record)`,
        };
      }
    }
    return {
      ...base,
      warnings: warningsP,
      limitations: limitationsP,
      // The fallback made no products: retain the actual inputs as unreacted.
      unreacted: untouchedInputs(input),
      ph: phInfo ? { value: phInfo.ph, method: phInfo.method } : undefined,
      solutionColor,
      observations: observationsP,
      validationStatus: f.status,
    };
  }

  warnings.push(...match.warnings);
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
    // The equation parser defaults unannotated species to aqueous. Prefer
    // explicit equation annotations, then the matched engine record's phase;
    // gasProductFormula is a final metadata fallback, not a UI inference.
    const registeredPhase = reaction.products.find((sp) => sp.formula === p.formula)?.phase;
    const phase = species.phaseExplicit
      ? species.phase
      : (registeredPhase ??
        (reaction.gasProductFormula === p.formula ? "g" : species.phase));
    return {
      formula: p.formula,
      coefficient: species.coefficient,
      phase,
      moles: p.moles,
      phaseExplicit: species.phaseExplicit,
    };
  });

  const inputPhaseByFormula = new Map<string, PhaseLabel>();
  for (const sub of input.substances) {
    const formula = COMPOUND_BY_ID[sub.compoundId]?.formula;
    if (formula && !inputPhaseByFormula.has(formula)) {
      inputPhaseByFormula.set(formula, phaseLabel(sub.phase));
    }
  }
  const unreacted = lr.unreacted
    .filter((u) => u.moles > 1e-12)
    .map((u) => {
      const species = balanced.parsed.reactants.find((sp) => sp.formula === u.formula)!;
      return {
        formula: u.formula,
        moles: u.moles,
        // Leftovers retain their supplied phase; equations often omit it.
        phase: inputPhaseByFormula.get(u.formula) ?? species.phase,
      };
    });

  /* ---------------- reaction-specific physics ---------------- */

  let ph: SimulationResult["ph"];
  let temperatureC: SimulationResult["temperatureC"];

  // Remaining composition (formulas → mol) shared by pH branches.
  const remainingMoles: Record<string, number> = {};
  for (const u of unreacted) remainingMoles[u.formula] = (remainingMoles[u.formula] ?? 0) + u.moles;
  for (const pr of products.filter((x) => x.phase === "aq" && !isGasProduct(x))) {
    remainingMoles[pr.formula] = (remainingMoles[pr.formula] ?? 0) + pr.moles;
  }

  if (reaction.type === "acid-base-neutralization") {
    const res = phFromRemainingMoles(remainingMoles, totalVolumeL);
    if (res) {
      ph = { value: res.ph, method: res.method };
      limitations.push(...res.assumptions.map((a: string) => `pH model: ${a}`));
    } else {
      limitations.push(
        "pH not modeled: this composition involves a weak-acid/weak-base buffer mixture whose equilibrium is not sourced.",
      );
    }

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
    // Whether the ion product exceeds Ksp at the initial concentrations.
    const models = reaction.precipitates ?? [];
    let precipitated = false;
    if (totalVolumeL > 0) {
      for (const pm of models) {
        const catSub = input.substances.find((s) => s.compoundId === pm.catReactantId);
        const anSub = input.substances.find((s) => s.compoundId === pm.anionReactantId);
        if (!catSub || !anSub) continue;
        const cCat = (substanceMoles(catSub) / totalVolumeL) * pm.catIons;
        const cAn = (substanceMoles(anSub) / totalVolumeL) * pm.anionIons;
        // Q = [cation]^catExp × [anion]^anExp (e.g. PbI2 → exponents 1 and 2).
        const catExp = pm.catExp ?? 1;
        const anExp = pm.anExp ?? 1;
        if (Math.pow(cCat, catExp) * Math.pow(cAn, anExp) > pm.ksp) precipitated = true;
      }
    }
    // Precipitate mass from the solid product (limiting reagent).
    const solid = products.find((p) => p.phase === "s" && p.moles > 0);
    if (solid && precipitated) {
      const massG = molesToMass(solid.moles, solid.formula);
      calculated.push({
        label: `${solid.formula} precipitate mass`,
        quantity: { value: Math.round(massG * 10000) / 10000, unit: "g" },
        derivation: `m = n(${solid.formula}) × M(${solid.formula})`,
      });
    } else if (!precipitated && models.length > 0) {
      warnings.push({
        severity: "info",
        message: "Ion product ≤ Ksp at these concentrations — no precipitate forms.",
      });
    }
    // pH from remaining composition (excess reagent / neutral salts).
    const resP = phFromRemainingMoles(remainingMoles, totalVolumeL);
    if (resP) {
      ph = { value: resP.ph, method: resP.method };
      limitations.push(...resP.assumptions.map((a: string) => `pH model: ${a}`));
    } else {
      limitations.push("pH not modeled for this composition.");
    }
    limitations.push(
      "Precipitate mass is stoichiometric (complete precipitation); residual solubility is not solved in the visual model.",
    );
    temperatureC = {
      value: input.temperatureC,
      method: "No temperature change modeled for precipitation in this release.",
    };
  } else if (reaction.type === "gas-evolution") {
    // Gas volume via ideal gas law at the solution temperature, 1 atm.
    const gas = products.find((p) => isGasProduct(p) && p.moles > 0);
    if (gas) {
      const gasLaw = solveIdealGasLaw({
        pressure: { value: 1, unit: "atm" },
        moles: gas.moles,
        temperature: { value: input.temperatureC, unit: "C" },
      });
      calculated.push({
        label: `${subscriptFormula(gas.formula)} gas produced`,
        quantity: { value: gas.moles, unit: "mol" },
        derivation: `ν(${gas.formula}) × ξ`,
      });
      calculated.push({
        label: `${subscriptFormula(gas.formula)} volume at ${input.temperatureC} °C, 1 atm`,
        quantity: { value: Math.round(gasLaw.volumeL * 1000) / 1000, unit: "L" },
        derivation: "Ideal gas law V = nRT/P",
      });
      limitations.push(
        "Some of the gas dissolves in the liquid — real collected volume is lower than the ideal-gas value.",
      );
    }
    const resG = phFromRemainingMoles(remainingMoles, totalVolumeL);
    if (resG) {
      ph = { value: resG.ph, method: resG.method };
      limitations.push(...resG.assumptions.map((a: string) => `pH model: ${a}`));
    } else {
      limitations.push(
        "pH not modeled for this composition (e.g. carbonate equilibrium when Na2CO3 remains in excess).",
      );
    }
    temperatureC = {
      value: input.temperatureC,
      method: "No temperature change modeled for gas evolution in this release.",
    };
  } else if (reaction.type === "single-displacement") {
    // Stoichiometry already computed above; pH/color/temperature are not
    // modeled for displacement reactions in this release — report honestly.
    temperatureC = {
      value: input.temperatureC,
      method: "No temperature change modeled for single displacement in this release.",
    };
    limitations.push(
      "Final solution pH and color after displacement are not modeled in this release.",
    );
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

    // Gas volume via ideal gas law at the final temperature & 1 atm
    const gasSpecies = products.find((p) => isGasProduct(p) && p.moles > 0);
    if (gasSpecies) {
      const tempForGas = temperatureC?.value ?? input.temperatureC;
      const gas = solveIdealGasLaw({
        pressure: { value: 1, unit: "atm" },
        moles: gasSpecies.moles,
        temperature: { value: tempForGas, unit: "C" },
      });
      calculated.push({
        label: `${subscriptFormula(gasSpecies.formula)} gas produced`,
        quantity: { value: gasSpecies.moles, unit: "mol" },
        derivation: `ν(${gasSpecies.formula}) × ξ`,
      });
      calculated.push({
        label: `${subscriptFormula(gasSpecies.formula)} volume at final T, 1 atm`,
        quantity: { value: Math.round(gas.volumeL * 1000) / 1000, unit: "L" },
        derivation: `Ideal gas law V = nRT/P at ${tempForGas} °C`,
      });
    }

    // pH from remaining composition (excess strong acid or neutral salt)
    const resM = phFromRemainingMoles(remainingMoles, totalVolumeL);
    if (resM) {
      const excessAcid = unreacted.find((u) => {
        const rec = COMPOUNDS.find((c) => c.formula === u.formula);
        return rec?.acidBase === "strong-acid";
      });
      ph = {
        value: resM.ph,
        method: excessAcid
          ? `${resM.method} (excess ${excessAcid.formula} after reaction)`
          : resM.method,
      };
      limitations.push(...resM.assumptions.map((a: string) => `pH model: ${a}`));
    } else {
      limitations.push("pH not modeled for this composition.");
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

  /* ---------------- solution color + acid–base indicators ---------------- */
  let solutionColor: SimulationResult["solutionColor"];
  const indicatorRecs = input.substances
    .map((s) => COMPOUND_BY_ID[s.compoundId])
    .filter((c): c is NonNullable<typeof c> => !!c && !!c.indicator);
  if (ph && indicatorRecs.length > 0) {
    const ind = indicatorRecs[0];
    const col = indicatorColorAt(ind.indicator!, ph.value);
    const neutralCol = indicatorColorAt(ind.indicator!, 7);
    solutionColor = {
      hex: col.hex,
      name: col.name,
      method: `${ind.name} at pH ${ph.value.toFixed(2)} → ${col.name} (transition ${ind.indicator!.phLow}–${ind.indicator!.phHigh})`,
    };
    if (col.name !== neutralCol.name && !observations.some((o) => o.key === "color-change")) {
      observations.push({ key: "color-change" });
    }
  } else {
    const coloredFormula = Object.keys(remainingMoles).find(
      (f) =>
        remainingMoles[f] > 1e-12 &&
        COMPOUNDS.find((c) => c.formula === f)?.colorHex !== undefined,
    );
    if (coloredFormula) {
      const rec = COMPOUNDS.find((c) => c.formula === coloredFormula)!;
      solutionColor = {
        hex: rec.colorHex!,
        name: rec.color ?? "solution color",
        method: `Intrinsic color of ${rec.name} (data record)`,
      };
    }
  }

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
    solutionColor,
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
  products: Array<{ formula: string; moles: number; phase?: string }>,
  temperatureC?: number,
): Record<string, number | string> {
  const params: Record<string, number | string> = {};
  if (key === "temperature-rise" && temperatureC !== undefined) {
    params.temperatureC = temperatureC;
  }
  if (key.startsWith("precipitate-")) {
    const precip = products.find((p) => p.phase === "s" && p.moles > 0);
    if (precip) {
      params.moles = Math.round(precip.moles * 1e6) / 1e6;
      params.massG = Math.round(molesToMass(precip.moles, precip.formula) * 1000) / 1000;
      params.formula = precip.formula;
    }
  }
  if (key === "gas-evolved") {
    const gasP = products.find((p) => isGasProduct(p) && p.moles > 0);
    if (gasP) {
      params.moles = Math.round(gasP.moles * 1e6) / 1e6;
      params.formula = gasP.formula;
    }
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

/* ------------------------------------------------------------------ */
/* Helpers: remaining-composition pH, indicators, formula display       */
/* ------------------------------------------------------------------ */

/**
 * Known gas-phase formulas. The equation parser defaults un-annotated
 * species to aqueous, so product gases are recognized by formula too.
 */
const GAS_FORMULAS = new Set([
  "H2", "O2", "N2", "CO2", "NO", "NO2", "N2O", "Cl2", "NH3", "CH4",
  "SO2", "H2S", "O3", "CO", "HF", "HBr", "HI",
]);

function isGasProduct(p: {
  formula: string;
  phase?: string;
  phaseExplicit?: boolean;
}): boolean {
  // An explicit phase annotation wins: "NH3(aq)" stays in solution for the
  // pH model, while an unannotated gas formula (curated H2, CO2) counts as gas.
  if (p.phaseExplicit) return p.phase === "g";
  return p.phase === "g" || GAS_FORMULAS.has(p.formula);
}

/** Format simple formulas with subscript digits (H2 → H₂, CO2 → CO₂). */
function subscriptFormula(formula: string): string {
  return formula.replace(/(\d)/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[Number(d)]);
}

/** Hex colors for indicator color names (data-driven display only). */
const INDICATOR_HEX: Record<string, string> = {
  colorless: "#eaf4ff",
  pink: "#f472b6",
  red: "#ef4444",
  yellow: "#facc15",
  blue: "#3b82f6",
  purple: "#a855f7",
  orange: "#fb923c",
  green: "#22c55e",
};

/** Color of an indicator at a given pH (transition band approximated). */
function indicatorColorAt(
  ind: { phLow: number; phHigh: number; colorLow: string; colorHigh: string; colorMid?: string },
  ph: number,
): { hex: string; name: string } {
  const pick = (name: string) => ({ hex: INDICATOR_HEX[name] ?? "#9ca3af", name });
  if (ph < ind.phLow) return pick(ind.colorLow);
  if (ph > ind.phHigh) return pick(ind.colorHigh);
  if (ind.colorMid) return pick(ind.colorMid);
  const mid = (ind.phLow + ind.phHigh) / 2;
  return pick(ph >= mid ? ind.colorHigh : ind.colorLow);
}

/**
 * pH from the remaining species keyed by formula.
 * Uses only sourced acid/base data (strong/weak, n-protons, Ka/Kb).
 * Returns null when the composition is not modeled (e.g. buffers).
 */
function phFromRemainingMoles(
  molesByFormula: Record<string, number>,
  volumeL: number,
): { ph: number; method: string; assumptions: string[] } | null {
  if (volumeL <= 0) return null;
  const assumptions: string[] = [];
  let strongH = 0;
  let strongOH = 0;
  const weakAcids: Array<{ name: string; c: number; ka: number; mol: number; n: number }> = [];
  const weakBases: Array<{ name: string; c: number; kb: number; mol: number; n: number }> = [];
  const amphoteric: Array<{ formula: string; pka1: number; pka2: number }> = [];
  let neutralish = false;

  for (const [formula, mol] of Object.entries(molesByFormula)) {
    if (!(mol > 1e-12)) continue;
    // Formula-keyed hydrolysis data wins over the record (product salts like
    // AlCl3 or NaHCO3 need behaviour their CompoundRecord does not carry).
    const hyd = HYDROLYSIS[formula];
    if (hyd) {
      if (hyd.kind === "acidic") {
        weakAcids.push({
          name: `${formula} (salt hydrolysis)`,
          c: (mol * hyd.per) / volumeL,
          ka: hyd.ka,
          mol: mol * hyd.per,
          n: 1,
        });
        assumptions.push(
          `${formula}: metal-ion hydrolysis modeled as a weak acid (Ka ≈ ${hyd.ka.toExponential(1)}, approximate aquo-ion constant).`,
        );
        continue;
      }
      if (hyd.kind === "basic") {
        weakBases.push({
          name: `${formula} (salt hydrolysis)`,
          c: (mol * hyd.per) / volumeL,
          kb: hyd.kb,
          mol: mol * hyd.per,
          n: 1,
        });
        assumptions.push(
          `${formula}: anion hydrolysis modeled as a weak base (Kb ≈ ${hyd.kb.toExponential(1)}).`,
        );
        continue;
      }
      amphoteric.push({ formula, pka1: hyd.pka1, pka2: hyd.pka2 });
      continue;
    }
    const rec = COMPOUNDS.find((c) => c.formula === formula);
    if (!rec) continue; // water, gases, salts without acid/base records
    if (rec.acidBase === "strong-acid") strongH += mol * (rec.nProtons ?? 1);
    else if (rec.acidBase === "strong-base") strongOH += mol * (rec.nHydroxides ?? 1);
    else if (rec.acidBase === "weak-acid") {
      if (!rec.ka) return null;
      weakAcids.push({ name: rec.name, c: mol / volumeL, ka: rec.ka, mol, n: rec.nProtons ?? 1 });
    } else if (rec.acidBase === "weak-base") {
      if (!rec.kb) return null;
      weakBases.push({ name: rec.name, c: mol / volumeL, kb: rec.kb, mol, n: rec.nHydroxides ?? 1 });
    } else neutralish = true;
  }

  // Buffer mixtures (weak acid + weak base both present) are not sourced.
  if (weakAcids.length > 0 && weakBases.length > 0) return null;

  const eps = 1e-12;
  const neutralResult = () => ({
    ph: 7,
    method: "Neutral salt solution → pH 7 at 25 °C (approximate)",
    assumptions: [...assumptions, "Neutral salts only — hydrolysis effects ignored."],
  });

  const net = strongH - strongOH;
  if (net > eps) {
    let excess = net;
    for (const wb of weakBases) {
      const cap = wb.mol * wb.n;
      if (excess > cap + eps) {
        excess -= cap;
        wb.mol = 0;
      } else {
        wb.mol -= excess / wb.n;
        excess = 0;
        break;
      }
    }
    if (excess > eps) {
      const r = phNeutralization(excess, 0, volumeL);
      return {
        ph: r.ph,
        method: `${r.method} (strong acid excess)`,
        assumptions: [...r.assumptions, ...assumptions],
      };
    }
    const remainingWb = weakBases.filter((w) => w.mol > eps);
    if (remainingWb.length > 0) {
      const dom = remainingWb.reduce((a, b) => (a.c >= b.c ? a : b));
      const r = phWeakBase(dom.c, dom.kb);
      return {
        ph: r.ph,
        method: `${r.method} (weak base: ${dom.name})`,
        assumptions: [...r.assumptions, ...assumptions],
      };
    }
    return neutralResult();
  }
  if (net < -eps) {
    let excess = -net;
    for (const wa of weakAcids) {
      const cap = wa.mol * wa.n;
      if (excess > cap + eps) {
        excess -= cap;
        wa.mol = 0;
      } else {
        wa.mol -= excess / wa.n;
        excess = 0;
        break;
      }
    }
    if (excess > eps) {
      const r = phNeutralization(0, excess, volumeL);
      return {
        ph: r.ph,
        method: `${r.method} (strong base excess)`,
        assumptions: [...r.assumptions, ...assumptions],
      };
    }
    const remainingWa = weakAcids.filter((w) => w.mol > eps);
    if (remainingWa.length > 0) {
      const dom = remainingWa.reduce((a, b) => (a.c >= b.c ? a : b));
      const r = phWeakAcid(dom.c, dom.ka);
      return {
        ph: r.ph,
        method: `${r.method} (weak acid: ${dom.name})`,
        assumptions: [...r.assumptions, ...assumptions],
      };
    }
    return neutralResult();
  }

  // Exact neutralization (or nothing acidic/basic at all).
  if (weakAcids.length > 0) {
    const dom = weakAcids.reduce((a, b) => (a.c >= b.c ? a : b));
    const r = phWeakAcid(dom.c, dom.ka);
    return { ph: r.ph, method: `${r.method} (weak acid: ${dom.name})`, assumptions: [...r.assumptions, ...assumptions] };
  }
  if (weakBases.length > 0) {
    const dom = weakBases.reduce((a, b) => (a.c >= b.c ? a : b));
    const r = phWeakBase(dom.c, dom.kb);
    return { ph: r.ph, method: `${r.method} (weak base: ${dom.name})`, assumptions: [...r.assumptions, ...assumptions] };
  }
  if (amphoteric.length > 0) {
    const ph =
      amphoteric.reduce((s, a) => s + (a.pka1 + a.pka2) / 2, 0) / amphoteric.length;
    return {
      ph: Math.round(ph * 100) / 100,
      method: "Amphoteric salt: pH ≈ (pKa1 + pKa2)/2",
      assumptions: [
        ...assumptions,
        `${amphoteric.map((a) => a.formula).join(", ")}: amphoterism modeled by the (pKa1+pKa2)/2 approximation.`,
      ],
    };
  }
  if (neutralish || Object.keys(molesByFormula).length > 0) {
    return neutralResult();
  }
  return null;
}
