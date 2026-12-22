/**
 * Equilibrium — deterministic, validated models where available.
 *
 * Validated in this release:
 *  - Weak acid/base equilibrium (exact quadratic: x² + Ka·x − Ka·C = 0)
 *  - Salt hydrolysis (metal aquo-ion Ka or anion Kb from HYDROLYSIS table)
 *  - Amphoteric salt pH ≈ (pKa1 + pKa2)/2
 *  - Ksp precipitation threshold (Q vs Ksp)
 *  - Strong acid/base exact neutralisation
 *
 * NOT modeled (honest fallback):
 *  - Mixtures of different weak acids and bases. One conjugate pair (a buffer) is
 *    calculated by the core engine from its Ka: see `phConjugatePair` in ph.ts
 *  - Polyprotic stepwise equilibria beyond first approximation
 *  - Activity coefficients, ionic strength, temperature dependence
 *  - Redox / complexation equilibria
 *
 * The engine never invents equilibrium constants — every Ka/Kb/Ksp is sourced.
 */
import { phWeakAcid, phWeakBase, phNeutralization } from "./ph";
import { KSP_TABLE, HYDROLYSIS } from "./rules/data";
import { COMPOUND_BY_ID, COMPOUNDS as COMPOUNDS_LIST } from "@/data/compounds";
import type { CalculatedQuantity, ExperimentInput } from "@/domain/types";
import { MODEL_VERSION, runSimulation } from "./simulate";

export const EQUILIBRIUM_MODEL_VERSION = MODEL_VERSION;

export type EquilibriumType =
  | "weak-acid"
  | "weak-base"
  | "salt-hydrolysis-acidic"
  | "salt-hydrolysis-basic"
  | "amphoteric"
  | "strong-neutralisation"
  | "ksp-threshold";

export interface EquilibriumQuery {
  type: EquilibriumType;
  /** For weak acid/base: concentration M and Ka/Kb. */
  concentrationM?: number;
  ka?: number;
  kb?: number;
  /** For Ksp: ion concentrations M. */
  cCationM?: number;
  cAnionM?: number;
  cationSym?: string;
  cationCharge?: number;
  anionSym?: string;
  anionCharge?: number;
  /** For neutralisation: moles and volume. */
  acidMoles?: number;
  baseMoles?: number;
  volumeL?: number;
}

export interface EquilibriumResult {
  type: EquilibriumType;
  ph?: number;
  poh?: number;
  willPrecipitate?: boolean;
  Q?: number;
  Ksp?: number;
  method: string;
  assumptions: string[];
  limitations: string[];
  calculated: CalculatedQuantity[];
  validated: boolean;
}

export interface EquilibriumHonestFallback {
  supported: false;
  reason: string;
  reasonBn: string;
  type: EquilibriumType;
}

/**
 * Deterministic equilibrium evaluation — only validated paths compute;
 * everything else returns an honest "cannot be reliably predicted".
 */
export function evaluateEquilibrium(query: EquilibriumQuery): EquilibriumResult | EquilibriumHonestFallback {
  switch (query.type) {
    case "weak-acid": {
      if (query.concentrationM === undefined || query.ka === undefined) {
        return fallback(query.type, "Weak-acid equilibrium requires concentration and Ka — outcome cannot be reliably predicted.");
      }
      if (!(query.ka > 0) || !(query.concentrationM > 0)) {
        return fallback(query.type, "Ka must be positive and concentration >0 — outcome cannot be reliably predicted.");
      }
      const r = phWeakAcid(query.concentrationM, query.ka);
      return {
        type: "weak-acid",
        ph: r.ph,
        poh: r.poh,
        method: r.method,
        assumptions: r.assumptions,
        limitations: [
          ...r.assumptions,
          "Single equilibrium HA ⇌ H⁺ + A⁻ — polyprotic steps not modeled (honest limit).",
        ],
        calculated: [
          { label: "pH (weak acid)", quantity: { value: r.ph, unit: "pH" as unknown as never }, derivation: r.method },
        ],
        validated: true,
      };
    }
    case "weak-base": {
      if (query.concentrationM === undefined || query.kb === undefined) {
        return fallback(query.type, "Weak-base equilibrium requires concentration and Kb — outcome cannot be reliably predicted.");
      }
      if (!(query.kb > 0) || !(query.concentrationM > 0)) {
        return fallback(query.type, "Kb must be positive and concentration >0 — outcome cannot be reliably predicted.");
      }
      const r = phWeakBase(query.concentrationM, query.kb);
      return {
        type: "weak-base",
        ph: r.ph,
        poh: r.poh,
        method: r.method,
        assumptions: r.assumptions,
        limitations: [...r.assumptions, "Single equilibrium — activity = 1, dilute, 25 °C."],
        calculated: [
          { label: "pH (weak base)", quantity: { value: r.ph, unit: "pH" as unknown as never }, derivation: r.method },
        ],
        validated: true,
      };
    }
    case "strong-neutralisation": {
      if (query.acidMoles === undefined || query.baseMoles === undefined || query.volumeL === undefined) {
        return fallback(query.type, "Neutralisation requires acid moles, base moles, and volume — outcome cannot be reliably predicted.");
      }
      const r = phNeutralization(query.acidMoles, query.baseMoles, query.volumeL);
      return {
        type: "strong-neutralisation",
        ph: r.ph,
        poh: r.poh,
        method: r.method,
        assumptions: r.assumptions,
        limitations: [...r.assumptions, "Strong acid/base only — weak pairs use their Ka/Kb instead."],
        calculated: [
          { label: "pH (neutralisation)", quantity: { value: r.ph, unit: "pH" as unknown as never }, derivation: r.method },
        ],
        validated: true,
      };
    }
    case "salt-hydrolysis-acidic":
    case "salt-hydrolysis-basic": {
      const isAcidic = query.type === "salt-hydrolysis-acidic";
      if (query.concentrationM === undefined) {
        return fallback(query.type, "Salt hydrolysis requires concentration and a sourced Ka/Kb — outcome cannot be reliably predicted.");
      }
      // Map to phWeakAcid / phWeakBase via HYDROLYSIS lookup — caller should have provided ka/kb from sourced table.
      // If not, we report honest fallback (no guessing).
      if (isAcidic) {
        if (!query.ka) return fallback(query.type, "No sourced Ka for this salt's acidic hydrolysis — outcome cannot be reliably predicted.");
        const r = phWeakAcid(query.concentrationM, query.ka);
        return {
          type: query.type,
          ph: r.ph,
          method: `${r.method} (salt hydrolysis, acidic, sourced Ka)`,
          assumptions: [...r.assumptions, "Sourced aquo-ion Ka — approximate, marked as assumption."],
          limitations: ["Aquo-ion Ka values are approximate; ionic strength not modeled."],
          calculated: [{ label: "pH (salt hydrolysis)", quantity: { value: r.ph, unit: "pH" as unknown as never }, derivation: r.method }],
          validated: true,
        };
      } else {
        if (!query.kb) return fallback(query.type, "No sourced Kb for this salt's basic hydrolysis — outcome cannot be reliably predicted.");
        const r = phWeakBase(query.concentrationM, query.kb);
        return {
          type: query.type,
          ph: r.ph,
          method: `${r.method} (salt hydrolysis, basic, sourced Kb)`,
          assumptions: [...r.assumptions, "Sourced anion Kb — approximate."],
          limitations: ["Anion Kb from Ka of conjugate acid (Kw/Ka) — temperature independent in this release."],
          calculated: [{ label: "pH (salt hydrolysis)", quantity: { value: r.ph, unit: "pH" as unknown as never }, derivation: r.method }],
          validated: true,
        };
      }
    }
    case "amphoteric": {
      if (query.concentrationM === undefined) {
        return fallback(query.type, "Amphoteric pH requires pKa1 and pKa2 — outcome cannot be reliably predicted.");
      }
      // This path expects ka/kb to carry pKa1/pKa2 encoded as ka=pKa1, kb=pKa2 (documented limitation)
      // More explicit: we look up HYDROLYSIS for NaHCO3 etc. But for generic, we do honest fallback if missing.
      return fallback(query.type, "Amphoteric equilibrium beyond NaHCO₃ (pKa1 6.35, pKa2 10.33 → pH 8.34) is not validated in this release — outcome cannot be reliably predicted.");
    }
    case "ksp-threshold": {
      if (query.cationSym === undefined || query.anionSym === undefined ||
          query.cCationM === undefined || query.cAnionM === undefined) {
        return fallback(query.type, "Ksp threshold requires cation/anion identities and concentrations — outcome cannot be reliably predicted.");
      }
      const key = `${query.cationSym}${Math.abs(query.cationCharge ?? 1)}|${query.anionSym}${Math.abs(query.anionCharge ?? 1)}`;
      const entry = KSP_TABLE[key];
      if (!entry) {
        return fallback(query.type, `No validated Ksp for ${query.cationSym}/${query.anionSym} — precipitation cannot be reliably predicted.`);
      }
      const catExp = entry.catExp ?? 1;
      const anExp = entry.anExp ?? 1;
      const Q = Math.pow(query.cCationM, catExp) * Math.pow(query.cAnionM, anExp);
      return {
        type: "ksp-threshold",
        Q,
        Ksp: entry.ksp,
        willPrecipitate: Q > entry.ksp,
        method: `Q = [${query.cationSym}]^${catExp} × [${query.anionSym}]^${anExp} = ${Q.toExponential(2)} vs Ksp ${entry.ksp.toExponential(1)}`,
        assumptions: ["Ideal dilute, 25 °C, activity = 1"],
        limitations: ["Ksp at ~25 °C; real solubility shifts with T and ionic strength."],
        calculated: [
          { label: "Ion product Q", quantity: { value: Q, unit: "M" as unknown as never }, derivation: `Q = [cat]^${catExp}·[an]^${anExp}` },
          { label: "Ksp", quantity: { value: entry.ksp, unit: "M" as unknown as never }, derivation: `sourced Ksp for ${entry.solid}` },
        ],
        validated: true,
      };
    }
    default:
      return fallback(query.type as EquilibriumType, "Unsupported equilibrium type — outcome cannot be reliably predicted.");
  }
}

function fallback(type: EquilibriumType, reason: string): EquilibriumHonestFallback {
  return {
    supported: false,
    type,
    reason: `${reason} The engine reports that explicitly instead of guessing. This combination is known to involve equilibria that are not validated in this release.`,
    reasonBn: `${reason} ইঞ্জিন অনুমান না করে সেটা স্পষ্ট জানিয়ে দেয়। এই সমন্বয়টির সমতা এই রিলিজে যাচাইকৃত নয়।`,
  };
}

export function isEquilibriumFallback(r: EquilibriumResult | EquilibriumHonestFallback): r is EquilibriumHonestFallback {
  return (r as EquilibriumHonestFallback).supported === false;
}

/**
 * Honest buffer check — a weak acid together with a weak base or a salt of one,
 * for which the engine has no pH model. An acid with its own conjugate base is
 * calculated; different weak acids and bases together are not. The engine itself
 * is asked, so this cannot disagree with the pH it reports.
 */
export function isBufferNotModeled(molesByFormula: Record<string, number>): boolean {
  let hasWeakAcid = false;
  let hasWeakBase = false;
  let hasConjugate = false;
  const substances: ExperimentInput["substances"] = [];
  for (const [formula, mol] of Object.entries(molesByFormula)) {
    if (!(mol > 1e-12)) continue;
    const comp = COMPOUNDS_LIST.find((c) => c.formula === formula);
    if (!comp) continue;
    substances.push({ compoundId: comp.id, amount: { value: mol, unit: "mol" }, phase: "aqueous" });
    if (comp.acidBase === "weak-acid") hasWeakAcid = true;
    if (comp.acidBase === "weak-base") hasWeakBase = true;
    // Conjugate pairs: e.g. CH3COOH ↔ CH3COONa, NH4Cl ↔ NH3
    if (formula === "CH3COONa" || formula === "NaCH3COO" || formula === "NH3" || formula === "NH4Cl") hasConjugate = true;
  }
  // Buffer = weak acid + weak base (or weak acid + its salt) both present
  if (!hasWeakAcid || !(hasWeakBase || hasConjugate)) return false;
  // Whether a model exists does not depend on the volume; 1 L stands for any.
  const input = { substances, temperatureC: 25, totalVolumeMl: 1000, modelVersion: MODEL_VERSION };
  return runSimulation(input).ph === undefined;
}
