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
import { quantityToMoles } from "@/domain/chemical-management";
import { findReactionsForReactants } from "@/data/reactions";
import type { ReactionRecord } from "@/domain/types";
import { balanceEquation } from "./equation";
import { limitingReagent, molesToMass } from "./stoichiometry";
import { KW_25C, phConjugatePair, phNeutralization, phWeakAcid, phWeakBase } from "./ph";
import { solveIdealGasLaw } from "./gas-laws";
import {
  belowKspNote,
  generateReaction,
  leadingAcidBasePair,
  missedReaction,
  notModeledReason,
} from "./rules/generate";
import {
  ANION_KB,
  CATION_KA,
  HYDROLYSIS,
  KSP_BY_SOLID,
  WATER_METALS,
  type HydrolysisEntry,
} from "./rules/data";
import { dissolvedMoles, isInsoluble, resolveSpecies, speciesByFormula } from "./species";

export const MODEL_VERSION = "chem-sim/1.1.0";

/** Amounts below this (mol) are rounding noise, not matter. */
export const MOLE_EPS = 1e-12;

/** Smallest temperature change (°C) worth reporting as "it warms up". */
const NOTICEABLE_DT = 0.05;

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
  const SUPPORTED_UNITS = new Set(["mol", "mmol", "g", "mg", "kg", "M"]);
  const SUPPORTED_PHASES = new Set(["solid", "liquid", "gas", "aqueous"]);
  for (const s of input.substances) {
    if (!resolveSpecies(s.compoundId)) {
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
export function substanceMoles(
  sub: Pick<ExperimentInput["substances"][number], "compoundId" | "amount" | "concentration">,
): number {
  const moles = quantityToMoles(sub.amount, resolveSpecies(sub.compoundId), sub.concentration);
  if (moles === null) {
    throw new Error(
      `Cannot convert ${sub.amount.value} ${sub.amount.unit} of ${sub.compoundId} to moles`,
    );
  }
  return moles;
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
  const rows: SimulationResult["unreacted"] = [];
  for (const sub of input.substances) {
    const formula = resolveSpecies(sub.compoundId)?.formula;
    if (!formula) continue;
    const moles = substanceMoles(sub);
    if (!(moles > 0)) continue;
    const phase = phaseLabel(sub.phase);
    const row = rows.find((r) => r.formula === formula && r.phase === phase);
    if (row) row.moles += moles;
    else rows.push({ formula, moles, phase });
  }
  return rows;
}

interface ReactionMatch {
  reaction: ReactionRecord;
  warnings: Warning[];
}

/** True when a registered precipitation exceeds its solubility product here. */
function precipitates(
  reaction: ReactionRecord,
  molesById: Record<string, number>,
  volumeL: number,
): boolean {
  const models = reaction.precipitates ?? [];
  return models.some((pm) => {
    const cCat = ((molesById[pm.catReactantId] ?? 0) * pm.catIons) / volumeL;
    const cAn = ((molesById[pm.anionReactantId] ?? 0) * pm.anionIons) / volumeL;
    // Q = [cation]^catExp × [anion]^anExp (e.g. PbI2 → exponents 1 and 2).
    return Math.pow(cCat, pm.catExp ?? 1) * Math.pow(cAn, pm.anExp ?? 1) > pm.ksp;
  });
}

/**
 * Pick the registered reaction that runs first in this container.
 *
 * Subset match: every reactant must be present (spectators do not block it).
 * In a mixture of three or more substances acid and base neutralise each other
 * before anything else; otherwise the most specific match wins, and further
 * matches are named in an informational warning — never silently hidden. A
 * precipitation counts only when its ion product exceeds Ksp, and nothing
 * reacts between dry solids. Returns null when no registered reaction applies.
 */
function matchReaction(
  input: ExperimentInput,
  molesById: Record<string, number>,
  volumeL: number,
): ReactionMatch | null {
  if (!(volumeL > 0)) return null;
  const applicable = (ids: string[]) =>
    findReactionsForReactants(ids).filter(
      (r) => r.type !== "precipitation" || precipitates(r, molesById, volumeL),
    );

  const pair = leadingAcidBasePair(input, molesById);
  if (pair) {
    const [curated] = applicable(pair);
    const first: ReactionMatch | null = curated
      ? { reaction: curated, warnings: [] }
      : generateReaction(
          { ...input, substances: input.substances.filter((s) => pair.includes(s.compoundId)) },
          molesById,
        );
    if (first) return first;
  }

  const matches = applicable(Object.keys(molesById).filter((id) => molesById[id] > MOLE_EPS));
  if (matches.length === 0) return null;
  const warnings: Warning[] = [];
  if (matches.length > 1) {
    warnings.push({
      severity: "info",
      message: `Multiple registered reactions apply (${matches.map((m) => m.id).join(", ")}); this step covers ${matches[0].id}.`,
    });
  }
  return { reaction: matches[0], warnings };
}

/**
 * The water of a solution is a reagent too. A solution is listed by its solute,
 * so for the substances that react with water the solvent is added explicitly.
 */
function withSolvent(input: ExperimentInput): ExperimentInput {
  const records = input.substances.map((s) => resolveSpecies(s.compoundId));
  const reactive = records.some((r) => r && (r.reactsWithWater || WATER_METALS.has(r.metal?.cation ?? "")));
  const volumeMl = input.totalVolumeMl ?? 100;
  if (
    !reactive ||
    !(volumeMl > 0) ||
    records.some((r) => r?.formula === "H2O") ||
    !input.substances.some((s) => s.phase === "aqueous")
  ) {
    return input;
  }
  return {
    ...input,
    substances: [
      ...input.substances,
      { compoundId: "h2o", amount: { value: volumeMl / 18.015, unit: "mol" }, phase: "liquid" },
    ],
  };
}

/**
 * Run the simulation. Deterministic: same input + MODEL_VERSION → same result.
 */
export function runSimulation(given: ExperimentInput): SimulationResult {
  const input = withSolvent(given);
  const validation = validateInput(input);
  const warnings: Warning[] = [];
  const limitations: string[] = [];
  const computedAt = new Date().toISOString();

  const base: SimulationResult = {
    input: given,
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

  const totalVolumeL = (input.totalVolumeMl ?? 100) / 1000;
  let match = matchReaction(input, molesById, totalVolumeL);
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
      const missed = match ? null : missedReaction(input, molesById);
      if (missed) {
        fallback = {
          status: "not-modeled",
          warning: { severity: "info", message: missed.en, messageBn: missed.bn },
          limitation:
            "This combination is known to react in a real lab, but its pathway is not implemented in this release — the engine reports that explicitly instead of guessing products.",
        };
      } else if (!match) {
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
    if (f.status === "no-reaction" && input.substances.length > 1) {
      if (!(totalVolumeL > 0)) {
        warningsP.push({
          severity: "info",
          message: "These solids are dry. Add water or a solution: ions have to be dissolved to react.",
          messageBn: "এই কঠিন পদার্থগুলো শুকনো। পানি বা দ্রবণ যোগ করুন — বিক্রিয়ার জন্য আয়নগুলোকে দ্রবীভূত হতে হয়।",
        });
      } else {
        const note = belowKspNote(input, molesById);
        if (note) warningsP.push(note);
      }
    }
    const limitationsP: string[] = [f.limitation];
    const present: Present[] = untouchedInputs(input);
    const phInfo = solutionPh(present, totalVolumeL);
    if (phInfo) {
      limitationsP.push(...phInfo.assumptions.map((a) => `pH model: ${a}`));
    } else {
      limitationsP.push("pH not modeled for this composition (equilibrium not sourced).");
    }
    const indicatorsP = input.substances
      .map((s) => resolveSpecies(s.compoundId))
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
    } else {
      solutionColor = intrinsicColor(present, totalVolumeL);
    }
    return {
      ...base,
      warnings: warningsP,
      limitations: limitationsP,
      // The fallback made no products: retain the actual inputs as unreacted.
      unreacted: untouchedInputs(given),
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
    const c = resolveSpecies(s.compoundId);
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
    const formula = resolveSpecies(sub.compoundId)?.formula;
    if (formula && !inputPhaseByFormula.has(formula)) {
      inputPhaseByFormula.set(formula, phaseLabel(sub.phase));
    }
  }
  const unreacted = lr.unreacted
    .filter((u) => u.moles > MOLE_EPS)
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

  // Everything left in the vessel: leftovers, products that did not escape as
  // gas, and the substances that took no part. The pH and colour depend on all.
  const reactantFormulas = new Set(balanced.parsed.reactants.map((sp) => sp.formula));
  const present: Present[] = [
    ...unreacted,
    ...products.filter((x) => !isGasProduct(x) && x.moles > MOLE_EPS),
    ...untouchedInputs(input).filter((x) => !reactantFormulas.has(x.formula)),
  ];

  if (reaction.type === "acid-base-neutralization" || reaction.type === "acid-displacement") {
    const res = solutionPh(present, totalVolumeL);
    if (res) {
      ph = { value: res.ph, method: res.method };
      limitations.push(...res.assumptions.map((a: string) => `pH model: ${a}`));
    } else {
      limitations.push(
        "pH not modeled: this composition mixes different weak acids and bases, or steps of a polyprotic acid.",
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
    // Only reached when the ion product exceeds Ksp (see matchReaction and the
    // precipitation rule). Precipitate mass follows from the limiting reagent.
    for (const solid of products.filter((p) => p.phase === "s" && p.moles > 0)) {
      const massG = molesToMass(solid.moles, solid.formula);
      calculated.push({
        label: `${solid.formula} precipitate mass`,
        quantity: { value: Math.round(massG * 10000) / 10000, unit: "g" },
        derivation: `m = n(${solid.formula}) × M(${solid.formula})`,
      });
    }
    // pH from remaining composition (excess reagent / neutral salts).
    const resP = solutionPh(present, totalVolumeL);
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
    const resG = solutionPh(present, totalVolumeL);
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
    const resD = solutionPh(present, totalVolumeL);
    if (resD) {
      ph = { value: resD.ph, method: resD.method };
      limitations.push(...resD.assumptions.map((a: string) => `pH model: ${a}`));
    } else {
      limitations.push("pH not modeled for this composition.");
    }
    temperatureC = {
      value: input.temperatureC,
      method: "No temperature change modeled for single displacement in this release.",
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
    const resM = solutionPh(present, totalVolumeL);
    if (resM) {
      const excessAcid = unreacted.find((u) => {
        return speciesByFormula(u.formula)?.acidBase === "strong-acid";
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
  } else if (reaction.type === "synthesis" && reaction.enthalpyKJmol != null) {
    const molesRxn = lr.extentOfReaction;
    const heatReleasedJ = -reaction.enthalpyKJmol * 1000 * molesRxn;
    const massG = input.totalVolumeMl ?? 100;
    const deltaTSynth = heatReleasedJ / (massG * 4.18);
    const finalT = input.temperatureC + deltaTSynth;
    temperatureC = {
      value: Math.round(finalT * 100) / 100,
      method: `Adiabatic mixing: ΔT = −ΔH·ξ / (m·c_p), m = ${massG} g, c_p = 4.18 J/g·K`,
    };
    limitations.push("Temperature assumes adiabatic conditions (no heat loss to vessel or surroundings).");
    calculated.push({
      label: "Heat released",
      quantity: { value: Math.round((heatReleasedJ / 1000) * 1000) / 1000, unit: "kJ" },
      derivation: "q = −ΔH × ξ (per mole of reaction as written)",
    });
    calculated.push({
      label: "Temperature rise ΔT",
      quantity: { value: Math.round(deltaTSynth * 100) / 100, unit: "C" },
      derivation: "ΔT = q / (m × c_p)",
    });
    const resS = solutionPh(present, totalVolumeL);
    if (resS) {
      ph = { value: resS.ph, method: resS.method };
      limitations.push(...resS.assumptions.map((a: string) => `pH model: ${a}`));
    }
  }

  /* ---------------- observations ----------------
   * The record lists what this reaction can show; report only what these
   * amounts really produce. */
  const usedUpSolid = input.substances
    .filter((sub) => sub.phase === "solid")
    .map((sub) => resolveSpecies(sub.compoundId)?.formula)
    .find((f) => f && reactantFormulas.has(f) && !unreacted.some((u) => u.formula === f));
  const deltaT = (temperatureC?.value ?? input.temperatureC) - input.temperatureC;
  const dissolvedColor = intrinsicColor(present, totalVolumeL);
  const indicatorRecs = input.substances
    .map((s) => resolveSpecies(s.compoundId))
    .filter((c): c is NonNullable<typeof c> => !!c && !!c.indicator);
  const isObserved = (key: ReactionObservation["key"]): boolean => {
    if (key.startsWith("precipitate-")) return products.some((p) => p.phase === "s" && p.moles > 0);
    switch (key) {
      case "gas-evolved":
        return products.some((p) => isGasProduct(p) && p.moles > 0);
      case "solid-dissolved":
        return usedUpSolid !== undefined;
      case "temperature-rise":
      case "solution-warm":
        return deltaT >= NOTICEABLE_DT;
      case "color-unchanged":
        return !dissolvedColor && indicatorRecs.length === 0;
      default:
        return true;
    }
  };
  const observations: ReactionObservation[] = reaction.expectedObservations
    .filter((o) => isObserved(o.key))
    .map((o) => ({
      key: o.key,
      params: observationParams(o.key, usedUpSolid, products, temperatureC?.value),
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
    solutionColor = dissolvedColor;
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
    consumed: balanced.parsed.reactants.map((sp, i) => ({
      formula: sp.formula,
      moles: balanced.reactantCoefficients[i] * lr.extentOfReaction,
    })),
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
  usedUpSolid: string | undefined,
  products: Array<{ formula: string; moles: number; phase?: string }>,
  temperatureC?: number,
): Record<string, number | string> {
  const params: Record<string, number | string> = {};
  if (key === "temperature-rise" && temperatureC !== undefined) {
    params.temperatureC = temperatureC;
  }
  if (key.startsWith("precipitate-")) {
    const solids = products.filter((p) => p.phase === "s" && p.moles > 0);
    const color = key.slice("precipitate-".length);
    const precip = solids.find((p) => KSP_BY_SOLID[p.formula]?.color === color) ?? solids[0];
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
    params.limiting = usedUpSolid ?? "reactant";
  }
  return params;
}

function buildGraphSeries(
  reactants: Array<{ formula: string; initial: number; consumed: number }>,
  products: Array<{ formula: string; moles: number }>,
): GraphSeries[] {
  const species = [
    ...reactants.map((r) => ({ label: r.formula, y: Math.max(0, r.initial - r.consumed) })),
    ...products.map((p) => ({ label: p.formula, y: p.moles })),
  ];
  return [
    {
      id: "moles-after-reaction",
      label: "Moles of each species after reaction",
      points: species.map((s, i) => ({ x: i + 1, y: s.y, label: s.label })),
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

export function isGasProduct(p: {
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

/** One substance in the vessel after (or without) a reaction. */
interface Present {
  formula: string;
  moles: number;
  phase: PhaseLabel;
}

/** Tint of the first coloured species that is actually in solution. */
function intrinsicColor(present: Present[], volumeL: number): SimulationResult["solutionColor"] {
  for (const p of present) {
    const rec = speciesByFormula(p.formula);
    if (!rec?.colorHex) continue;
    if (!(dissolvedMoles(rec, p.phase, p.moles, volumeL * 1000) > MOLE_EPS)) continue;
    return {
      hex: rec.colorHex,
      // "blue (crystals)" describes the solid; the solution is just blue.
      name: rec.color?.replace(/\s*\(.*\)/, "") ?? "solution color",
      method: `Intrinsic color of ${rec.name} (data record)`,
    };
  }
  return undefined;
}

type PhModel = { ph: number; method: string; assumptions: string[] };

/**
 * pH of everything in the vessel, or null when the composition is not modeled
 * (e.g. different weak acids and bases together). Undissolved solids do not
 * count — except hydroxides, whose saturated solution is basic: Ksp then fixes
 * [OH⁻] (limewater ≈ pH 12.3).
 */
function solutionPh(present: Present[], volumeL: number): PhModel | null {
  if (volumeL <= 0) return null;
  const dissolved: Record<string, number> = {};
  const hydroxides: Present[] = [];
  for (const p of present) {
    const rec = speciesByFormula(p.formula);
    const isHydroxide = rec?.ions?.anions?.some((a) => a.sym === "OH") ?? false;
    if (p.phase === "s" && isHydroxide && KSP_BY_SOLID[p.formula]) {
      hydroxides.push(p);
      continue;
    }
    const moles = rec ? dissolvedMoles(rec, p.phase, p.moles, volumeL * 1000) : p.moles;
    if (moles > 0) dissolved[p.formula] = (dissolved[p.formula] ?? 0) + moles;
  }

  // Nothing dissolved (say, only metal in water) leaves plain water.
  if (Object.keys(dissolved).length === 0 && present.length > 0) dissolved.H2O = volumeL * 55.5;

  const inSolution = phFromRemainingMoles(dissolved, volumeL);
  // A solution that is acidic or already strongly basic decides on its own.
  if (hydroxides.length === 0 || (inSolution && inSolution.ph < 7)) return inSolution;

  let best = inSolution;
  for (const solid of hydroxides) {
    const cation = speciesByFormula(solid.formula)!.ions!.cations![0];
    let cationM = 0; // the same metal ion from other, dissolved salts
    for (const [formula, moles] of Object.entries(dissolved)) {
      const ion = speciesByFormula(formula)?.ions?.cations?.find(
        (k) => k.sym === cation.sym && k.charge === cation.charge,
      );
      if (ion) cationM += (moles * (ion.count ?? 1)) / volumeL;
    }
    const ksp = KSP_BY_SOLID[solid.formula].ksp;
    const n = cation.charge;
    const startOH = Math.pow(10, (inSolution?.ph ?? 7) - 14);
    // Solve (cM + s)·([OH⁻]₀ + n·s)ⁿ = Ksp for s, capped by the solid at hand.
    let lo = 0;
    let hi = solid.moles / volumeL;
    for (let i = 0; i < 80; i++) {
      const s = (lo + hi) / 2;
      if ((cationM + s) * Math.pow(startOH + n * s, n) > ksp) hi = s;
      else lo = s;
    }
    const ph = 14 + Math.log10(startOH + n * lo);
    if (ph > (best?.ph ?? 7) + 0.005) {
      best = {
        ph,
        method: `Saturated ${solid.formula} solution: [OH⁻] from Ksp = ${ksp.toExponential(1)}`,
        assumptions: ["Undissolved hydroxide in equilibrium with its ions", "25 °C, activity = 1"],
      };
    }
  }
  return best;
}

/** How a dissolved salt shifts the pH: its own table entry, else its ions. */
function hydrolysisOf(formula: string): HydrolysisEntry | null {
  if (HYDROLYSIS[formula]) return HYDROLYSIS[formula];
  const rec = speciesByFormula(formula);
  if (!rec?.ions || (rec.acidBase && rec.acidBase !== "neutral")) return null;
  if (isInsoluble(rec)) return null; // its ions are not in solution
  const cation = rec.ions.cations?.[0];
  const anion = rec.ions.anions?.[0];
  // Pb²⁺ and Sn²⁺ also hydrolyse, but no constant is on record: claim nothing.
  if (cation && (cation.sym === "Pb" || cation.sym === "Sn")) return null;
  const ka = cation && CATION_KA[`${cation.sym}${cation.charge}`];
  const kb = anion && ANION_KB[anion.sym];
  // Both ions hydrolyse (ammonium acetate): [H⁺] ≈ √(Kw·Ka/Kb).
  if (ka && kb) return { kind: "amphoteric", pka1: -Math.log10(ka), pka2: 14 + Math.log10(kb) };
  if (ka) return { kind: "acidic", ka, per: cation.count ?? 1 };
  if (kb) return { kind: "basic", kb, per: anion.count ?? 1 };
  return null;
}

/** A weak acid or base in solution; `k` is its Ka or Kb. */
interface WeakSpecies {
  name: string;
  mol: number;
  k: number;
  /** Conjugate pair it belongs to ("CH3COO", "NH3" …), if it has one here. */
  pair: string | null;
  /** Hydrolysing metal ion: a base would precipitate it, not just neutralise it. */
  metalIon?: boolean;
}

/** Pairs that differ by a single proton, named after the base. */
const CONJUGATE_PAIRS = new Set(["CH3COO", "F", "NO2", "NH3", "CO3"]);

/**
 * pH from the dissolved species keyed by formula.
 * Uses only sourced acid/base data (strong/weak, n-protons, Ka/Kb).
 * Returns null when the composition is not modeled (e.g. acetic acid + ammonia).
 */
function phFromRemainingMoles(
  molesByFormula: Record<string, number>,
  volumeL: number,
): PhModel | null {
  if (volumeL <= 0) return null;
  const assumptions: string[] = [];
  let strongH = 0;
  let strongOH = 0;
  const weakAcids: WeakSpecies[] = [];
  const weakBases: WeakSpecies[] = [];
  let amphoteric: Array<{ formula: string; mol: number; pka1: number; pka2: number }> = [];
  let neutralish = false;

  for (const [formula, mol] of Object.entries(molesByFormula)) {
    if (!(mol > MOLE_EPS)) continue;
    const rec = speciesByFormula(formula);
    const anion = rec?.ions?.anions?.[0]?.sym;
    const ammonium = rec?.ions?.cations?.[0]?.sym === "NH4";
    // Formula-keyed hydrolysis data wins over the record (product salts like
    // AlCl3 or NaHCO3 need behaviour their CompoundRecord does not carry).
    const hyd = hydrolysisOf(formula);
    if (hyd?.kind === "acidic") {
      weakAcids.push({
        name: `${formula} (salt hydrolysis)`,
        mol: mol * hyd.per,
        k: hyd.ka,
        pair: ammonium ? "NH3" : null,
        metalIon: !ammonium,
      });
      assumptions.push(
        `${formula}: ${ammonium ? "ammonium" : "metal-ion"} hydrolysis modeled as a weak acid (Ka ≈ ${hyd.ka.toExponential(1)}${ammonium ? "" : ", approximate aquo-ion constant"}).`,
      );
    } else if (hyd?.kind === "basic") {
      weakBases.push({
        name: `${formula} (salt hydrolysis)`,
        mol: mol * hyd.per,
        k: hyd.kb,
        pair: anion && CONJUGATE_PAIRS.has(anion) ? anion : null,
      });
      assumptions.push(
        `${formula}: anion hydrolysis modeled as a weak base (Kb ≈ ${hyd.kb.toExponential(1)}).`,
      );
    } else if (hyd) {
      amphoteric.push({ formula, mol, pka1: hyd.pka1, pka2: hyd.pka2 });
    } else if (!rec) {
      continue; // no record → no acid/base claim
    } else if (rec.acidBase === "strong-acid") {
      strongH += mol * (rec.nProtons ?? 1);
    } else if (rec.acidBase === "strong-base") {
      strongOH += mol * (rec.nHydroxides ?? 1);
    } else if (rec.acidBase === "weak-acid") {
      if (!rec.ka) return null;
      const pair = rec.conjugateMolecule ?? ((rec.nProtons ?? 1) === 1 ? anion : undefined);
      weakAcids.push({
        name: rec.name,
        mol,
        k: rec.ka,
        pair: pair && CONJUGATE_PAIRS.has(pair) ? pair : null,
      });
    } else if (rec.acidBase === "weak-base") {
      if (!rec.kb) return null;
      const pair = rec.conjugateCation ? "NH3" : anion;
      weakBases.push({
        name: rec.name,
        mol,
        k: rec.kb,
        pair: pair && CONJUGATE_PAIRS.has(pair) ? pair : null,
      });
    } else neutralish = true;
  }

  // HCO3⁻ next to CO3²⁻ is the acid half of that pair, not an amphoteric salt.
  if (weakBases.some((b) => b.pair === "CO3")) {
    for (const a of amphoteric.filter((x) => x.formula === "NaHCO3")) {
      weakAcids.push({ name: a.formula, mol: a.mol, k: Math.pow(10, -a.pka2), pair: "CO3" });
    }
    amphoteric = amphoteric.filter((x) => x.formula !== "NaHCO3");
  }

  // Strong acid (or base) left in the mixture first converts the weak base (or
  // acid) present; what remains of it then sets the pH on its own.
  let excess = Math.abs(strongH - strongOH);
  const acidic = strongH > strongOH;
  const partners = acidic ? weakBases : weakAcids;
  const formed = acidic ? weakAcids : weakBases;
  for (const w of [...partners].sort((x, y) => y.k - x.k)) {
    if (!(excess > MOLE_EPS)) break;
    const take = Math.min(excess, w.mol);
    excess -= take;
    w.mol -= take;
    if (excess > MOLE_EPS) continue; // used up completely; the strong one dominates
    if (w.metalIon || !w.pair) return null; // what forms is not on record
    formed.push({ name: w.name, mol: take, k: KW_25C / w.k, pair: w.pair });
  }
  if (excess > MOLE_EPS) {
    const r = acidic
      ? phNeutralization(excess, 0, volumeL)
      : phNeutralization(0, excess, volumeL);
    return {
      ph: r.ph,
      method: `${r.method} (strong ${acidic ? "acid" : "base"} excess)`,
      assumptions: [...r.assumptions, ...assumptions],
    };
  }

  const acids = weakAcids.filter((w) => w.mol > MOLE_EPS);
  const bases = weakBases.filter((w) => w.mol > MOLE_EPS);
  const total = (list: WeakSpecies[]) => list.reduce((sum, w) => sum + w.mol, 0) / volumeL;
  if (acids.length > 0 && bases.length > 0) {
    // A weak acid with its own conjugate base is a buffer; any other mixture
    // of weak acids and bases is not modeled.
    const pair = acids[0].pair;
    if (!pair || ![...acids, ...bases].every((w) => w.pair === pair)) return null;
    const r = phConjugatePair(total(acids), total(bases), acids[0].k);
    return { ph: r.ph, method: r.method, assumptions: [...r.assumptions, ...assumptions] };
  }
  if (acids.length > 0 || bases.length > 0) {
    // The largest K·C sets the pH, not simply the most concentrated species:
    // carbonate outweighs acetate.
    const list = acids.length > 0 ? acids : bases;
    const lead = list.reduce((x, y) => (x.k * x.mol >= y.k * y.mol ? x : y));
    // Na2CO3 and K2CO3 supply the same base: count them together.
    const conc = total(list.filter((w) => w === lead || (w.pair && w.pair === lead.pair)));
    const r = acids.length > 0 ? phWeakAcid(conc, lead.k) : phWeakBase(conc, lead.k);
    return {
      ph: r.ph,
      method: `${r.method} (weak ${acids.length > 0 ? "acid" : "base"}: ${lead.name})`,
      assumptions: [...r.assumptions, ...assumptions],
    };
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
    return {
      ph: 7,
      method: "Neutral salt solution → pH 7 at 25 °C (approximate)",
      assumptions: [...assumptions, "Neutral salts only — hydrolysis effects ignored."],
    };
  }
  return null;
}
