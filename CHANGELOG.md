# Changelog

All notable changes to the Universal Virtual Science Lab are recorded here.
Format loosely follows Keep a Changelog.

## [Unreleased] — 2026-12-18

### Added

#### Chemistry engine
- Formula parser (parentheses, hydrates, caret/bare charge notation) + molar mass.
- Exact rational Gauss–Jordan equation balancer with atom **and** charge verification;
  charge-aware `splitSpecies()`; phase-aware equation rendering.
- Stoichiometry (mass↔mol↔particles, molarity, dilution, limiting reagent with extent ξ).
- pH models (strong acid/base, weak acid Ka, neutralization) with method, assumptions,
  out-of-range flags (25 °C, Kw = 1e-14, activity = 1).
- Ideal-gas solver (exactly 3 of P/V/n/T; R = 0.082057366080960 L·atm/mol·K).
- `runSimulation` with input validation, curated-registry matching, per-reaction-type
  physics, graph series, provenance, `MODEL_VERSION = chem-sim/1.0.0`.
- Registry: `CHEMISTRY_ENGINE` + `PLANNED_ENGINES` (physics/biology `planned`).

#### Data
- 118-element periodic table (Bowserinator Periodic-Table-JSON, CC BY-SA 3.0) via
  `scripts/generate-elements.mjs`.
- 8 curated compounds with GHS-style safety data; 9 equipment items; 4 reactions;
- 4 experiment templates with steps/quiz (en+bn), safety, limitations, sources, and
  engine-validated `defaultInput`.

#### App
- Next.js 16 UI: home, Virtual Lab (Laboratory / Molecules / Analysis on one zustand
  state), experiment library + detail, periodic table, chemical explorer, 7 calculators,
  learning center, my experiments (IndexedDB), about, printable `/report/[id]`.
- Guided / Free / Challenge modes; challenge quiz with per-question feedback; experiment log.
- 2D SVG bench (liquid levels, bubbles, precipitate, thermometer) + optional R3F 3D
  ball-and-stick with WebGL fallback; curated 2D molecular diagrams.
- Save/reopen sessions locally; browser print → PDF virtual report.
- Bangla/English i18n (en source-of-truth, bn partial, per-key fallback, persisted locale).
- Accessibility: skip-link, aria labels/roles, focus styles, `prefers-reduced-motion` gating.

#### Docs
- README, ARCHITECTURE, IMPLEMENTATION_PLAN, IMPLEMENTATION_STATUS, SCIENTIFIC_VALIDATION,
  DATA_SOURCES, SECURITY, TESTING, `.env.example`.

### Fixed
- Equation balancer: row-advance bug (`continue` inside `for`), sign-uniformity nullspace
  check, all-column pivot classification.
- Side-splitting destroyed ion charges (`Fe^2+` → `Fe^2`) — replaced with charge-aware
  `splitSpecies()`.
- `simulate.ts` neutralization used a wrong mole basis for ΔH — now uses
  `extentOfReaction` directly.
- Metal-acid branch computed H₂ volume before ΔT — gas volume now uses the **final**
  temperature; derivation string includes it (Zn test case ≈ 0.387 L at 36.26 °C, 1 atm).
- Zn+HCl template step/explanation said "0.37 L at 25 °C" and "0.025 mol HCl" — aligned to
  engine truth: ≈ 0.387 L at final T, 0.050 mol HCl supplied.
- Lab store: duplicate `log` identifier (state array vs action) — action renamed `addLog`.
- Next 16 cache-components prerender: `params`/`usePathname` wrapped in `<Suspense>`;
  removed incompatible `dynamic` segment config; Google Fonts fetch replaced with system
  font stack (offline-build-safe).

### Security
- `.env.example` tracked while `.env*` stays ignored; `npm audit` 0 vulnerabilities.
