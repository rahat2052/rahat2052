"use client";

/**
 * Phase-6 reaction equation display — enhanced rendering of balanced
 * equations with phase labels, color-coded species, and state indicators.
 * All data comes from SimulationResult (the engine's own balancedEquation
 * and product phases). Nothing is invented here.
 */
import type { PhaseLabel, SimulationResult } from "@/domain/types";
import { useL } from "@/i18n/I18nProvider";

/** Phase-label subscript styling: (s), (l), (g), (aq). */
const PHASE_STYLE: Record<PhaseLabel, string> = {
  s: "text-amber-300",
  l: "text-teal-300",
  g: "text-slate-400",
  aq: "text-sky-300",
};

const PHASE_LABEL_BN: Record<PhaseLabel, string> = {
  s: "কঠিন",
  l: "তরল",
  g: "গ্যাস",
  aq: "জলীয়",
};

/** Subscript digits for formulas (H2 → H₂). */
function subscript(formula: string): string {
  return formula.replace(/(\d)/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[Number(d)]);
}

/** Superscript for charges (e.g. Na+ → Na⁺, SO4^2- → SO₄²⁻). */
function superscript(formula: string): string {
  return formula
    .replace(/\^?(\d+)?([+-])/g, (_, num, sign) => {
      const sup = sign === "+" ? "⁺" : "⁻";
      const n = num ? [...num].map((d: string) => "₀₁₂₃₄₅₆₇₈₉"[Number(d)]).join("") : "";
      return n + sup;
    });
}

/**
 * Tokenize an equation string into reactants/products segments, preserving
 * the arrow and plus signs. Simple split on " → " then " + ".
 */
interface EquationTokens {
  reactants: string[];
  products: string[];
}

function tokenizeEquation(eq: string): EquationTokens {
  const [lhs, rhs] = eq.includes("→") ? eq.split("→") : eq.split("->");
  const reactants = (lhs ?? "").split("+").map((s) => s.trim()).filter(Boolean);
  const products = (rhs ?? "").split("+").map((s) => s.trim()).filter(Boolean);
  return { reactants, products };
}

/**
 * Map a species token (e.g. "NaCl(aq)") to its phase label if present.
 * Returns null when no phase annotation is in the token.
 */
function extractPhase(token: string): PhaseLabel | null {
  const m = token.match(/\((s|l|g|aq)\)\s*$/);
  return m ? (m[1] as PhaseLabel) : null;
}

/** Strip phase annotation from a token for display. */
function stripPhase(token: string): string {
  return token.replace(/\s*\((s|l|g|aq)\)\s*$/, "").trim();
}

/** Separate the stoichiometric coefficient from the formula ("2NaOH"). */
function splitCoefficient(token: string): { coefficient: string; formula: string } {
  const m = token.match(/^(\d+)\s*(.+)$/);
  return m ? { coefficient: m[1], formula: m[2] } : { coefficient: "", formula: token };
}

export interface ReactionEquationProps {
  result: SimulationResult;
}

/**
 * Enhanced equation display. Shows the balanced equation with each
 * species colored by its phase and annotated. When the engine provides
 * a reactionType, a badge is shown. Every piece of data here comes
 * from the engine result — no decoration is invented.
 */
export function ReactionEquation({ result }: ReactionEquationProps) {
  const L = useL();
  const eq = result.balancedEquation;
  if (!eq) return null;

  const tokens = tokenizeEquation(eq);
  const productFormulas = new Set(result.products.map((p) => p.formula));
  const productPhases = new Map(result.products.map((p) => [p.formula, p.phase]));

  const renderSpecies = (token: string, side: "reactant" | "product") => {
    const { coefficient, formula } = splitCoefficient(stripPhase(token));
    const phase = extractPhase(token) ?? (side === "product" ? productPhases.get(formula) ?? null : null);
    const isProduct = productFormulas.has(formula);
    const phaseClass = phase ? PHASE_STYLE[phase] : "";

    return (
      <span
        key={token}
        className={`inline-flex items-baseline gap-0.5 ${isProduct && side === "product" ? "text-emerald-300" : "text-text"}`}
        title={
          phase
            ? L(
                `Phase: ${phase === "aq" ? "aqueous" : phase}`,
                `দশা: ${PHASE_LABEL_BN[phase]}`,
              )
            : undefined
        }
      >
        <span className="font-mono font-bold">
          {coefficient}
          {superscript(subscript(formula))}
        </span>
        {phase && (
          <span className={`text-[10px] font-mono ${phaseClass} opacity-80`}>
            ({phase})
          </span>
        )}
      </span>
    );
  };

  const typeLabel: Record<string, string> = {
    "acid-base-neutralization": L("Acid–Base Neutralization", "অ্যাসিড–ভিত্তি প্রশমন"),
    "acid-displacement": L("Acid Displacement", "অ্যাসিড প্রতিস্থাপন"),
    precipitation: L("Precipitation", "অবক্ষেপণ"),
    "metal-acid": L("Metal + Acid", "ধাতু + অ্যাসিড"),
    "single-displacement": L("Single Displacement", "একক প্রতিস্থাপন"),
    "gas-evolution": L("Gas Evolution", "গ্যাস উৎপাদন"),
    synthesis: L("Synthesis", "সংশ্লেষণ"),
    decomposition: L("Decomposition", "বিশ্লেষণ"),
    redox: L("Redox", "জারণ-বিজারণ"),
  };

  return (
    <section className="panel p-4" aria-labelledby="equation-h" data-testid="reaction-equation">
      <div className="flex items-center gap-2 mb-2">
        <h3 id="equation-h" className="label !mb-0">
          {L("Reaction Equation", "বিক্রিয়ার সমীকরণ")}
        </h3>
        {result.reactionType && (
          <span className="rounded-full bg-accent/15 text-accent px-2 py-0.5 text-[10px] font-medium">
            {typeLabel[result.reactionType] ?? result.reactionType}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-base sm:text-lg font-mono break-words">
        {tokens.reactants.map((t, i) => (
          <span key={`r-${i}`} className="flex items-center gap-1.5">
            {i > 0 && <span className="text-text-faint">+</span>}
            {renderSpecies(t, "reactant")}
          </span>
        ))}
        <span className="text-accent mx-2 text-xl" aria-hidden="true">→</span>
        {tokens.products.map((t, i) => (
          <span key={`p-${i}`} className="flex items-center gap-1.5">
            {i > 0 && <span className="text-text-faint">+</span>}
            {renderSpecies(t, "product")}
          </span>
        ))}
      </div>

      {/* Screen-reader / test-accessible raw equation text */}
      <span className="sr-only" data-testid="raw-equation">
        {eq}
      </span>

      {/* Validation status badge */}
      <div className="flex items-center gap-2 mt-3 text-[11px]">
        <span
          className={`rounded-full px-2 py-0.5 font-medium ${
            result.validationStatus === "validated"
              ? "bg-emerald-500/15 text-emerald-300"
              : result.validationStatus === "educational-approximation"
                ? "bg-amber-500/15 text-amber-300"
                : result.validationStatus === "no-reaction"
                  ? "bg-sky-500/15 text-sky-300"
                  : "bg-rose-500/15 text-rose-300"
          }`}
        >
          {result.validationStatus === "validated"
            ? L("validated", "যাচাইকৃত")
            : result.validationStatus === "educational-approximation"
              ? L("educational approximation", "শিক্ষামূলক আনুমানিক")
              : result.validationStatus === "no-reaction"
                ? L("no reaction", "কোনো বিক্রিয়া নেই")
                : L("not modeled", "মডেল করা হয়নি")}
        </span>
        {result.reactionId && (
          <span className="text-text-faint font-mono">{result.reactionId}</span>
        )}
        <span className="text-text-faint font-mono">
          {result.modelProvenance.engine} · {result.modelProvenance.modelVersion}
        </span>
      </div>
    </section>
  );
}
