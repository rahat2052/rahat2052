"use client";

/**
 * Learning Center — study paths, concept notes, and quick references.
 * Content links into the live experiment library so learners practice
 * with the actual validated simulations.
 */
import Link from "next/link";
import { useI18n } from "@/i18n/I18nProvider";
import { EXPERIMENTS } from "@/data/experiments";

const CONCEPTS = [
  {
    title: "Stoichiometry & the mole",
    body: "The mole (Nₐ = 6.022×10²³) links mass to particle count. Molar mass converts g ↔ mol; coefficients in a balanced equation give mole ratios. The limiting reagent determines how far a reaction goes (extent ξ).",
    tags: ["mol", "molar mass", "limiting reagent"],
    experiment: "exp-zn-hcl",
  },
  {
    title: "Neutralization & pH",
    body: "Acids donate H⁺, bases donate OH⁻; they combine 1:1 to form water. At equivalence a strong acid + strong base gives pH 7 (25 °C). Excess reagent sets the final pH: pH = −log₁₀[H⁺] or pOH = −log₁₀[OH⁻].",
    tags: ["acid", "base", "pH", "equivalence"],
    experiment: "exp-hcl-naoh",
  },
  {
    title: "Net ionic equations",
    body: "Spectator ions (present on both sides unchanged) are cancelled. Precipitation reactions are driven by formation of an insoluble solid — e.g. Ag⁺(aq) + Cl⁻(aq) → AgCl(s).",
    tags: ["ions", "precipitate", "solubility"],
    experiment: "exp-agno3-nacl",
  },
  {
    title: "Gas evolution & the ideal gas law",
    body: "PV = nRT relates pressure, volume, moles and temperature. Evolved gas volumes depend on temperature: V = nRT/P. At STP one mole of ideal gas occupies ≈ 22.414 L.",
    tags: ["gas", "PV=nRT", "H₂"],
    experiment: "exp-zn-hcl",
  },
  {
    title: "Energy of reactions (enthalpy)",
    body: "Exothermic reactions release heat (ΔH < 0). The temperature rise of the solution follows q = |ΔH| × ξ and ΔT = q / (m·cₚ), assuming adiabatic conditions and cₚ = 4.18 J/g·K for dilute aqueous solutions.",
    tags: ["enthalpy", "exothermic", "ΔT"],
    experiment: "exp-h2so4-naoh",
  },
  {
    title: "What this simulator does NOT model",
    body: "Reaction rates (kinetics), activity coefficients at high concentration, temperature-dependent K_w, equilibrium positions, and viscous/mixed-solvent effects are out of scope. When a combination isn't in the curated registry, the engine reports 'not modeled' instead of guessing.",
    tags: ["limitations", "honesty"],
    experiment: null,
  },
];

const GLOSSARY = [
  ["Mole (mol)", "Amount of substance containing 6.022×10²³ entities (Avogadro constant)."],
  ["Molarity (M)", "Moles of solute per litre of solution: M = n / V(L)."],
  ["Limiting reagent", "Reactant fully consumed first; it caps the amount of product."],
  ["Extent of reaction (ξ)", "Moles of reaction as written by the balanced equation."],
  ["pH", "−log₁₀[H⁺] at 25 °C; 7 is neutral, < 7 acidic, > 7 basic."],
  ["Precipitate", "Insoluble solid product that forms when solutions are mixed."],
  ["Enthalpy (ΔH)", "Heat change at constant pressure; negative = exothermic."],
  ["Ideal gas", "Hypothetical gas obeying PV = nRT exactly."],
];

export default function LearningPage() {
  const { t } = useI18n();

  return (
    <div className="space-y-6 pb-6">
      <div>
        <h1 className="text-2xl font-black">{t("learn.title")}</h1>
        <p className="text-sm text-text-muted mt-1">
          Concept notes that pair with the four validated experiments — read, then run them in
          the lab.
        </p>
      </div>

      {/* Concepts */}
      <section aria-labelledby="concepts-h" className="space-y-3">
        <h2 id="concepts-h" className="text-lg font-bold">
          Core concepts
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {CONCEPTS.map((c) => (
            <article key={c.title} className="panel p-4 flex flex-col gap-2">
              <h3 className="font-semibold">{c.title}</h3>
              <p className="text-sm text-text-muted leading-relaxed">{c.body}</p>
              <div className="flex flex-wrap gap-1.5 mt-auto">
                {c.tags.map((tag) => (
                  <span key={tag} className="badge badge-muted">
                    {tag}
                  </span>
                ))}
                {c.experiment && (
                  <Link
                    href={`/experiments/${c.experiment}`}
                    className="badge badge-accent hover:underline ml-auto"
                  >
                    try it →
                  </Link>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Worked examples */}
      <section aria-labelledby="examples-h" className="space-y-3">
        <h2 id="examples-h" className="text-lg font-bold">
          Worked examples (verified by tests)
        </h2>
        <div className="panel p-4 space-y-3 text-sm font-mono text-text-muted">
          <p>
            <span className="text-text font-semibold">1.</span> 50 mL × 0.1 M HCl + 50 mL × 0.1 M
            NaOH → ξ = 0.005 mol, pH 7, ΔT = 0.68 °C (q = 285.5 J ÷ (100 g × 4.18)).
          </p>
          <p>
            <span className="text-text font-semibold">2.</span> 25 mL × 0.1 M H₂SO₄ + 50 mL × 0.1 M
            NaOH → ξ = 0.0025 mol, 0.005 mol H₂O, pH 7, ΔT = 0.91 °C.
          </p>
          <p>
            <span className="text-text font-semibold">3.</span> 10 mL × 0.1 M AgNO₃ + 10 mL × 0.1 M
            NaCl → 0.001 mol AgCl = 0.1433 g white precipitate.
          </p>
          <p>
            <span className="text-text font-semibold">4.</span> 1 g Zn (0.015295 mol) + 50 mL × 1 M
            HCl → Zn limiting, 0.0153 mol H₂ ≈ 0.387 L at the final temperature (36.3 °C, 1 atm).
          </p>
        </div>
      </section>

      {/* Glossary */}
      <section aria-labelledby="glossary-h" className="space-y-3">
        <h2 id="glossary-h" className="text-lg font-bold">
          Quick glossary
        </h2>
        <dl className="panel p-4 grid gap-x-8 gap-y-2.5 sm:grid-cols-2 text-sm">
          {GLOSSARY.map(([term, def]) => (
            <div key={term}>
              <dt className="font-semibold inline">{term}: </dt>
              <dd className="inline text-text-muted">{def}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Practice */}
      <section aria-labelledby="practice-h" className="space-y-3">
        <h2 id="practice-h" className="text-lg font-bold">
          Practice
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {EXPERIMENTS.map((e) => (
            <Link key={e.id} href={`/experiments/${e.id}`} className="panel p-4 hover:border-accent transition-colors">
              <p className="text-sm font-semibold">{e.title}</p>
              <p className="text-xs text-text-muted mt-1">{e.difficulty}</p>
              <p className="text-xs text-accent mt-2">{e.quiz.length} quiz questions →</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Stub honesty */}
      <p className="text-xs text-text-faint border-l-2 border-border pl-3">
        {t("lab.notSupported")} {t("learn.comingSoon")}
      </p>
    </div>
  );
}
