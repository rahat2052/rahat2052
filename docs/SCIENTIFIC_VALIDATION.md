# Scientific Validation

This document records the equations, assumptions, and independently computed reference
values that the test suite enforces. Nothing in the app is asserted without a derivation.

**Engine version:** `chem-sim/1.0.0` · **Tests:** `tests/unit/` (106 assertions, all passing)

## Global assumptions (surfaced in every result)

- Temperature 25 °C unless changed; aqueous systems limited to ≤ 100 °C in this model.
- Kw(25 °C) = 1.0×10⁻¹⁴; activity ≈ concentration (ideal dilute solution).
- Stoichiometric completion for the curated reactions (no kinetics/equilibrium).
- Ideal gas: PV = nRT with R = 0.082057366080960 L·atm/(mol·K).
- Dilute aqueous solutions: mass ≈ volume in grams, c_p = 4.18 J/g·K (adiabatic ΔT).
- Reaction enthalpies constant over the modeled temperature range.

## Experiment 1 — HCl + NaOH neutralization

Balanced: `HCl + NaOH → NaCl + H2O` · ΔH = −57.1 kJ/mol (as written)

Reference input (validated starter): 50 mL × 0.1 M HCl + 50 mL × 0.1 M NaOH, total 100 mL,
25 °C → 0.005 mol each.

| Quantity | Derivation | Value (test-verified) |
| --- | --- | --- |
| Extent ξ | limiting = 0.005 mol | **0.005 mol** |
| NaCl, H₂O formed | ξ × 1 | 0.005 mol each |
| pH | equivalence, strong acid + strong base | **7.00** |
| q | 57.1 kJ/mol × 0.005 mol | 285.5 J |
| ΔT | 285.5 J ÷ (100 g × 4.18) | **0.68 °C** (final 25.68 °C) |
| Leftovers | exact stoichiometry | none |

Observations asserted: `temperature-rise`, `color-unchanged`.

## Experiment 2 — H₂SO₄ + 2NaOH neutralization

Balanced: `H2SO4 + 2NaOH → Na2SO4 + 2H2O` · ΔH = −114.6 kJ/mol

Reference input: 25 mL × 0.1 M H₂SO₄ + 50 mL × 0.1 M NaOH, total 75 mL → 0.0025 mol acid,
0.005 mol base (2:1 exactly).

| Quantity | Derivation | Value (test-verified) |
| --- | --- | --- |
| ξ | 0.0025 mol (H₂SO₄ limiting by 2:1) | **0.0025 mol** |
| H₂O formed | 2 × ξ | 0.005 mol |
| Na₂SO₄ | ξ | 0.0025 mol |
| pH | equivalence | **7.00** |
| ΔT | 114.6 × 0.0025 = 286.5 J; ÷ (75 × 4.18) | **0.91 °C** |

Excess-base variant (tested): 0.001 mol H₂SO₄ + 0.004 mol NaOH in 50 mL →
excess OH⁻ = 0.004 − 2×0.001 = 0.002 mol → 0.04 M → pOH 1.398 → **pH 12.60**.

## Experiment 3 — AgNO₃ + NaCl precipitation

Balanced: `AgNO3 + NaCl → AgCl(s) + NaNO3` · ΔH = −65.5 kJ/mol

Reference input: 10 mL × 0.1 M each, total 20 mL → 0.001 mol each.

| Quantity | Derivation | Value (test-verified) |
| --- | --- | --- |
| AgCl precipitate | 0.001 mol × (107.8682 + 35.45) g/mol | **0.1433 g** (rounded 0.143) |
| Unreacted | exact stoichiometry | none |
| Observation | curated | `precipitate-white` |

Excess variant (tested): 0.001 mol AgNO₃ + 0.003 mol NaCl → 0.002 mol NaCl unreacted.

## Experiment 4 — Zn + 2HCl metal–acid

Balanced: `Zn + 2HCl → ZnCl2 + H2` · ΔH = −153.9 kJ/mol

Reference input: 1 g Zn (s) + 50 mL × 1 M HCl, total 50 mL, 25 °C.

| Quantity | Derivation | Value (test-verified) |
| --- | --- | --- |
| Zn moles | 1 g ÷ 65.38 g/mol | 0.015295 mol → **Zn limiting** |
| ξ | = Zn moles | **0.015295 mol** |
| H₂ formed | ξ × 1 | 0.015295 mol |
| HCl leftover | 0.05 − 2×0.015295 | **0.01941 mol** |
| pH | 0.01941 ÷ 0.05 L = 0.388 M excess HCl → −log₁₀ | **0.41** |
| ΔT | 153.9 × 0.015295 = 2353.9 J ÷ (50 × 4.18) | **11.26 °C** (final 36.26 °C) |
| H₂ volume | V = nRT/P at **final** T = 309.41 K, 1 atm | **≈ 0.387 L** |

Observations asserted: `gas-evolved`, `solid-dissolved`, `temperature-rise`.

> Note: an earlier draft computed H₂ volume at the initial 25 °C (0.367 L). The engine was
> corrected to use the final temperature; the test now asserts ≈ 0.387 L, and template step
> wording must match (see CHANGELOG).

## Cross-cutting tests

- **Equation balancer**: Fe+O₂→Fe₂O₃ [4,3,2]; CH₄+O₂ [1,2,1,2]; KMnO₄+HCl [2,16,2,2,8,5];
  NH₃+O₂ [4,5,4,6]; CaCO₃ [1,1,1] — plus charge balance (e.g. MnO₄⁻ + 8H⁺ + 5e⁻ species).
- **Molar masses** vs CRC-style values: H₂O 18.015, NaCl 58.44, H₂SO₄ 98.072,
  C₆H₁₂O₆ 180.156, Ca(OH)₂ 74.093, AgNO₃ 169.87, Zn 65.38 (tolerance < 0.01 g/mol).
- **Stoichiometry**: N₂+3H₂→2NH₃ extents; C₁V₁=C₂V₂ → V₂ = 250 mL; weak acetic pH 2.87
  (Ka 1.8×10⁻⁵); molar volume 22.414 L at STP.
- **Honesty**: NaCl + H₂O → `not-modeled`; negative amount → validation error;
  model-version mismatch → rejected; aqueous > 100 °C → rejected; determinism (JSON-stripped
  rerun equality); registry coefficient match between templates and reactions.

## Open-ended workbench additions (2026-12-19 redesign)

The registry grew from 4 to **15 curated reactions**; matching is now subset-based
(all reactants present, spectators allowed, most-specific match wins). New entries are
textbook reactions with per-reaction limitations; test-verified values:

| Reaction | Type | Key values |
| --- | --- | --- |
| KOH + HNO₃ → KNO₃ + H₂O | neutralization | ΔH −57.1 kJ/mol (strong/strong); pH from remaining composition |
| Ca(OH)₂ + 2HCl → CaCl₂ + 2H₂O | neutralization | n(OH) = 2 per formula unit; ΔH −114.6 kJ/mol |
| NH₃ + HCl → NH₄Cl | neutralization (weak base) | ΔH −52.2 kJ/mol; NH₄Cl modeled as weak acid Ka 5.6×10⁻⁶ |
| CH₃COOH + NaOH → CH₃COONa + H₂O | neutralization (weak acid) | Ka 1.8×10⁻⁵; no ΔH sourced → **no ΔT modeled**; acetate Kb = Kw/Ka → basic salt pH |
| Na₂CO₃ + 2HCl → 2NaCl + H₂O + CO₂ | gas evolution | CO₂ via ideal gas law at solution T, 1 atm; dissolution noted as limitation |
| NaHCO₃ + HCl → …, CaCO₃ + 2HCl → … | gas evolution | same CO₂ model; excess-carbonate pH honestly not modeled |
| BaCl₂ + Na₂SO₄ → BaSO₄(s) + 2NaCl | precipitation | Ksp 1×10⁻¹⁰ (Q vs Ksp gate); stoichiometric mass |
| CuSO₄ + 2NaOH → Cu(OH)₂(s) + Na₂SO₄ | precipitation | Ksp 2.2×10⁻²⁰; blue precipitate observation |
| Mg + 2HCl → MgCl₂ + H₂ | metal–acid | H₂ via PV=nRT; **no ΔH sourced → no ΔT** (stated) |
| Fe + CuSO₄ → FeSO₄ + Cu | single displacement | `validated: false` → educational approximation; pH/color not modeled (stated) |

Workbench-level pinned values (integration + browser journeys):

- NaCl + H₂O (no reaction) → `validationStatus: "no-reaction"`, pH **7.00** (neutral-salt
  approximation), explicit "curated reaction list" warning, **no balanced equation**.
- 0.1 M NaOH + indicator (51 mL) → pH **12.99**; phenolphthalein → **pink** (transition 8.2–10.0).
- HCl 0.0025 mol / 25 mL → pH **1.00** (mobile journey).
- Every dataset molar mass matches the engine parser (36/36 ≤ 0.011 g/mol).

## What is NOT modeled (stated in-app)

Reaction kinetics, equilibrium constants vs temperature, activity coefficients at high
concentration, viscous/mixed solvents, side reactions, non-ideal gas behavior. When a
chemical combination is outside the curated registry, the result is `not-modeled` with an
explanation — never a guessed outcome.
