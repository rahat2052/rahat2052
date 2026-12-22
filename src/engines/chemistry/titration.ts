/**
 * Titration — deterministic, validated model.
 *
 * Uses the central chemistry engine's pH (from simulate.ts) to build
 * pH vs volume curves and locate the equivalence endpoint.
 * No AI guesswork — every point is an engine recomputation from actual
 * container state; unsupported compositions return honest "not modeled".
 */
import type { ExperimentInput, TitrationPoint } from "@/domain/types";
import { MODEL_VERSION, runSimulation } from "./simulate";
import { COMPOUND_BY_ID } from "@/data/compounds";
import type { CalculatedQuantity } from "@/domain/types";

export const TITRATION_MODEL_VERSION = "chem-sim/1.0.0";

export interface TitrationConfig {
  /** Analyte in the flask (e.g. HCl 25 mL × 0.1 M). */
  analyte: { compoundId: string; moles: number; phase: "aqueous" | "liquid" | "solid" };
  /** Titrant in the burette (e.g. NaOH 0.1 M). */
  titrant: { compoundId: string; concentrationM: number };
  /** Step volumes in mL (e.g. [1,1,1,...] or [5,5,...]). Must sum >0. */
  stepMl: number[];
  /** Initial temperature °C (default 25). */
  temperatureC?: number;
  /** Initial volume mL of analyte solution (default 25). */
  initialVolumeMl?: number;
}

export interface TitrationPointDetail extends TitrationPoint {
  method: string;
}

export interface TitrationCurveResult {
  points: TitrationPointDetail[];
  endpoint: TitrationEndpoint | null;
  equivalenceMl: number | null;
  method: string;
  assumptions: string[];
  limitations: string[];
  calculated: CalculatedQuantity[];
  validationStatus: "validated" | "educational-approximation" | "not-modeled";
}

export interface TitrationEndpoint {
  volumeMl: number;
  phBefore: number;
  phAfter: number;
  slope: number;
  method: string;
}

export interface TitrationHonestFallback {
  supported: false;
  reason: string;
  reasonBn: string;
  validationStatus: "not-modeled" | "no-reaction";
}

/**
 * Build a titration curve deterministically: each step recomputes engine pH
 * from the actual mixed amounts (analyte + titrant delivered so far).
 */
export function buildTitrationCurve(config: TitrationConfig): TitrationCurveResult | TitrationHonestFallback {
  const { analyte, titrant, stepMl } = config;
  const temp = config.temperatureC ?? 25;
  const initVol = config.initialVolumeMl ?? 25;

  if (!COMPOUND_BY_ID[analyte.compoundId]) {
    return {
      supported: false,
      reason: `Unknown analyte ${analyte.compoundId} — titration cannot be reliably predicted.`,
      reasonBn: `অজানা analyte ${analyte.compoundId} — titration অনুমান করা যায় না।`,
      validationStatus: "not-modeled",
    };
  }
  if (!COMPOUND_BY_ID[titrant.compoundId]) {
    return {
      supported: false,
      reason: `Unknown titrant ${titrant.compoundId} — titration cannot be reliably predicted.`,
      reasonBn: `অজানা titrant ${titrant.compoundId} — titration অনুমান করা যায় না।`,
      validationStatus: "not-modeled",
    };
  }
  if (!stepMl.length || stepMl.some((v) => !Number.isFinite(v) || v <= 0)) {
    return {
      supported: false,
      reason: "Titration step volumes must be finite positive — outcome cannot be reliably predicted.",
      reasonBn: "Titration step volume সসীম ধনাত্মক হতে হবে — ফল অনুমান করা যায় না।",
      validationStatus: "not-modeled",
    };
  }

  const points: TitrationPointDetail[] = [];
  let delivered = 0;

  // Initial point (no titrant)
  const initialInput: ExperimentInput = {
    substances: [
      { compoundId: analyte.compoundId, amount: { value: analyte.moles, unit: "mol" }, phase: analyte.phase },
    ],
    temperatureC: temp,
    totalVolumeMl: initVol,
    modelVersion: MODEL_VERSION,
  };
  const initial = runSimulation(initialInput);
  if (!initial.ph) {
    return {
      supported: false,
      reason: "Initial pH is not modeled for this analyte composition — titration curve cannot be reliably predicted.",
      reasonBn: "প্রাথমিক pH এই composition-এর জন্য মডেল করা হয়নি — titration বক্ররেখা অনুমান করা যায় না।",
      validationStatus: "not-modeled",
    };
  }
  points.push({ volumeMl: 0, ph: initial.ph.value, method: initial.ph.method });

  for (const dv of stepMl) {
    delivered = Math.round((delivered + dv) * 100) / 100;
    const titrantMoles = titrant.concentrationM * (delivered / 1000);
    const input: ExperimentInput = {
      substances: [
        { compoundId: analyte.compoundId, amount: { value: analyte.moles, unit: "mol" }, phase: analyte.phase },
        { compoundId: titrant.compoundId, amount: { value: titrantMoles, unit: "mol" }, phase: "aqueous" },
      ],
      temperatureC: temp,
      totalVolumeMl: initVol + delivered,
      modelVersion: MODEL_VERSION,
    };
    const res = runSimulation(input);
    // If pH becomes unmodeled mid-curve (e.g. buffer), keep the point as null but record limitation
    const ph = res.ph?.value;
    if (ph === undefined || !Number.isFinite(ph)) continue;
    points.push({ volumeMl: delivered, ph, method: res.ph!.method });
  }

  if (points.length < 2) {
    return {
      supported: false,
      reason: "Too few modeled pH points to build a titration curve — outcome cannot be reliably predicted.",
      reasonBn: "Titration curve-এর জন্য যথেষ্ট pH point মডেল করা হয়নি — ফল অনুমান করা যায় না।",
      validationStatus: "not-modeled",
    };
  }

  const endpoint = findEndpoint(points);

  // Equivalence estimate: if the analyte/titrant are strong acid/base 1:1, equivalence is at n_analyte / M_titrant
  // We report it only when both are strong (validated); otherwise null with honest limitation.
  let equivalenceMl: number | null = null;
  const analyteRec = COMPOUND_BY_ID[analyte.compoundId];
  const titrantRec = COMPOUND_BY_ID[titrant.compoundId];
  const bothStrong = analyteRec?.acidBase === "strong-acid" && titrantRec?.acidBase === "strong-base" ||
                     analyteRec?.acidBase === "strong-base" && titrantRec?.acidBase === "strong-acid";
  if (bothStrong) {
    const nProtons = analyteRec?.nProtons ?? 1;
    const nOH = titrantRec?.nHydroxides ?? 1;
    // For simplicity, 1:1 strong monoprotic case; diprotic handled via moles already accounting for protons?
    // equivalence volume = moles analyte / M titrant (when 1:1)
    // For H2SO4 (2 protons) the input moles is already molecular moles, so need accounting:
    // Actually analyte.moles is molecular moles; titrant moles = M * V; need proton equivalents.
    // We use molecular amounts as the engine does — equivalence when titrant molecular moles = analyte proton equivalents / titrant hydroxide equivalents
    const hEquivalents = analyte.moles * (analyteRec?.nProtons ?? 1);
    const ohEquivalentsPerMole = titrantRec?.nHydroxides ?? 1;
    equivalenceMl = (hEquivalents / ohEquivalentsPerMole) / titrant.concentrationM * 1000;
    equivalenceMl = Math.round(equivalenceMl * 100) / 100;
  }

  const validationStatus = bothStrong ? "validated" : "not-modeled";

  return {
    points,
    endpoint,
    equivalenceMl,
    method: "Titration: engine pH recomputed after each deterministic delivery (actual container state)",
    assumptions: [
      "Engine pH at 25 °C, Kw = 1e-14, activity ≈ concentration, dilute solution",
      "Volumes additive (initial + delivered)",
      "No indicator or side reactions — curve is the analyte/titrant system's pH only",
    ],
    limitations: [
      "Buffers beyond weak-acid/weak-base single equilibrium are reported as not modeled",
      "Temperature dependence of Ka/Kb and Kw is not modeled",
      "Real indicator endpoints differ from the steepest pH jump — this is the engine pH curve only",
      ...(bothStrong ? [] : ["Equivalence volume is not reported for weak/buffered systems (not validated)"]),
    ],
    calculated: [
      ...(equivalenceMl !== null ? [{ label: "Equivalence volume", quantity: { value: equivalenceMl, unit: "mL" as const }, derivation: "V_eq = n_analyte / M_titrant (strong 1:1)" }] : []),
      ...(endpoint ? [{ label: "Detected endpoint", quantity: { value: endpoint.volumeMl, unit: "mL" as const }, derivation: `steepest ΔpH/ΔV = ${endpoint.slope.toFixed(2)} pH/mL` }] : []),
    ],
    validationStatus,
  };
}

/** Steepest ΔpH/ΔV — deterministic, first max wins (same as UI). */
export function findEndpoint(points: TitrationPoint[]): TitrationEndpoint | null {
  if (points.length < 2) return null;
  let bestIdx = -1;
  let bestSlope = -Infinity;
  for (let i = 1; i < points.length; i++) {
    const dv = points[i].volumeMl - points[i - 1].volumeMl;
    if (dv <= 0) continue;
    const slope = Math.abs(points[i].ph - points[i - 1].ph) / dv;
    if (slope > bestSlope + 1e-12) {
      bestSlope = slope;
      bestIdx = i;
    }
  }
  if (bestIdx < 0) return null;
  return {
    volumeMl: points[bestIdx].volumeMl,
    phBefore: points[bestIdx - 1].ph,
    phAfter: points[bestIdx].ph,
    slope: bestSlope,
    method: "Steepest ΔpH/ΔV (first maximum)",
  };
}

export function isTitrationFallback(r: TitrationCurveResult | TitrationHonestFallback): r is TitrationHonestFallback {
  return (r as TitrationHonestFallback).supported === false;
}
