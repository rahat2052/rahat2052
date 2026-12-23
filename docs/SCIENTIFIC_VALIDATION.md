# Scientific Validation

This document records the equations, assumptions, and independently computed reference
values that the test suite enforces. Nothing in the app is asserted without a derivation.

**Engine version:** `chem-sim/1.1.0` · **Current branch verification:** NNT Vitest tests
(NNU unit + NNI integration, across NNF files) + a pinned 2,278-pair coverage matrix
(`tests/unit/coverage-matrix.snapshot.tsv`), 41 real-browser journeys and 26 workflow
scenarios, all passing

## Global assumptions (surfaced in every result)

- Temperature 25 °C unless changed; aqueous systems limited to ≤ 100 °C in this model.
- Kw(25 °C) = 1.0×10⁻¹⁴; activity ≈ concentration (ideal dilute solution).
- Stoichiometric completion for curated reactions and generated rule pathways where stated; kinetics/equilibrium are not inferred.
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

## Phase 3 — engine-derived visuals (2026-12-18)

The bench glyphs are not decorated — every visual number comes from the same
`SimulationResult` the analysis panel renders (`src/components/lab/visuals.ts`):

| Visual | Engine source | Formula (pinned) |
|---|---|---|
| Bubble count | `gas-evolved` observation `params.moles` | `round(moles×400)+3`, clamp 3–14 (0 → none); cycle 1–2 s ∝ moles |
| Precipitate layer | `precipitate-*` `params.massG` | `4 + √g × 9` px, clamp 4–24, 600 ms settle |
| Bench pieces | solids in the contents (or `unreacted` before mixing) | grams that are really left |
| Solution colour | `result.solutionColor.hex` | same value as the analysis chip |
| Warm halo + −ΔH | `calculated` `Heat released` / `Temperature rise ΔT` | `.lab-warm` glow; `.lab-hot` stays ≥ 60 °C |
| pH strip marker | `result.ph.value` | `left = ph/14 × 100%` |

**Parity proof** (`tests/unit/visuals.test.tsx`): one engine run's precipitate
mass, gas moles and pH are asserted to equal the glyph attributes / strip
marker — plus **all 11 observation keys → visual coverage** (gas-evolved,
precipitate ×5 colours, temperature-rise, solution-warm, solid-dissolved,
color-change, color-unchanged). Journey 16 asserts the live bubble count and
`ph-strip` `data-ph` in the browser.

## Cross-cutting tests

- **Equation balancer**: Fe+O₂→Fe₂O₃ [4,3,2]; CH₄+O₂ [1,2,1,2]; KMnO₄+HCl [2,16,2,2,8,5];
  NH₃+O₂ [4,5,4,6]; CaCO₃ [1,1,1] — plus charge balance (e.g. MnO₄⁻ + 8H⁺ + 5e⁻ species).
- **Molar masses** vs CRC-style values: H₂O 18.015, NaCl 58.44, H₂SO₄ 98.072,
  C₆H₁₂O₆ 180.156, Ca(OH)₂ 74.093, AgNO₃ 169.87, Zn 65.38 (tolerance < 0.01 g/mol).
- **Stoichiometry**: N₂+3H₂→2NH₃ extents; C₁V₁=C₂V₂ → V₂ = 250 mL; weak acetic pH 2.87
  (Ka 1.8×10⁻⁵); molar volume 22.414 L at STP.
- **Honesty**: NaCl + H₂O → honest `no-reaction` (properties only); negative amount → validation error;
  model-version mismatch → rejected; aqueous > 100 °C → rejected; determinism (JSON-stripped
  rerun equality); registry coefficient match between templates and reactions.

## Open-ended workbench additions (2026-12-18 redesign)

The registry grew from 4 to **15 curated reactions**; matching is now subset-based
(all reactants present, spectators allowed, most-specific match wins). New entries are
textbook reactions with per-reaction limitations; test-verified values:

| Reaction | Type | Key values |
| --- | --- | --- |
| KOH + HNO₃ → KNO₃ + H₂O | neutralization | ΔH −57.1 kJ/mol (strong/strong); pH from remaining composition |
| Ca(OH)₂ + 2HCl → CaCl₂ + 2H₂O | neutralization | n(OH) = 2 per formula unit; ΔH −114.6 kJ/mol |
| NH₃ + HCl → NH₄Cl | neutralization (weak base) | ΔH −52.2 kJ/mol; NH₄Cl modeled as weak acid Ka 5.6×10⁻¹⁰ |
| CH₃COOH + NaOH → CH₃COONa + H₂O | neutralization (weak acid) | Ka 1.8×10⁻⁵; no ΔH sourced → **no ΔT modeled**; acetate Kb = Kw/Ka → basic salt pH |
| Na₂CO₃ + 2HCl → 2NaCl + H₂O + CO₂ | gas evolution | CO₂ via ideal gas law at solution T, 1 atm; dissolution noted as limitation |
| NaHCO₃ + HCl → …, CaCO₃ + 2HCl → … | gas evolution | same CO₂ model; excess-carbonate pH honestly not modeled |
| BaCl₂ + Na₂SO₄ → BaSO₄(s) + 2NaCl | precipitation | Ksp 1×10⁻¹⁰ (Q vs Ksp gate); stoichiometric mass |
| CuSO₄ + 2NaOH → Cu(OH)₂(s) + Na₂SO₄ | precipitation | Ksp 2.2×10⁻²⁰; blue precipitate observation |
| Mg + 2HCl → MgCl₂ + H₂ | metal–acid | H₂ via PV=nRT; **no ΔH sourced → no ΔT** (stated) |
| Fe + CuSO₄ → FeSO₄ + Cu | single displacement | `validated: false` → educational approximation; no heat claimed (stated) |

Workbench-level pinned values (integration + browser journeys):

- NaCl + H₂O (no reaction) → `validationStatus: "no-reaction"`, pH **7.00** (neutral-salt
  approximation), explicit "curated reaction list" warning, **no balanced equation**.
- 0.1 M NaOH + indicator (51 mL) → pH **12.99**; phenolphthalein → **pink** (transition 8.2–10.0).
- HCl 0.0025 mol / 25 mL → pH **1.00** (mobile journey).
- Every dataset molar mass matches the engine parser (68/68 ≤ 0.011 g/mol).

## Phase-1 rule engine (2026-12-18)

After the curated registry, a deterministic rule chain classifies any remaining pair
(`src/engines/chemistry/rules/`). Priority order, first match wins:

1. **Curated reactions** (15, subset matching) — unchanged, always on top.
2. **Not-modeled guards** — alkali metal (Na/K/Ca… from `metal` records) in an aqueous
   medium, or an oxidising acid (HNO₃) + any metal → explicit `not-modeled` (en/bn)
   instead of a guessed pathway (NOₓ / violent water chemistry are out of scope).
3. **Gas evolution** — carbonate/bicarbonate (CO₃/HCO₃ anion) × acid
   {HCl, HBr, H₂SO₄, HNO₃, CH₃COOH, HF, H₃PO₄, HNO₂, H₂SO₃} → salt + H₂O + CO₂; CO₂ via ideal gas
   law at solution T (sources: s1, s3). No ΔH sourced → no ΔT (stated).
4. **Precipitation** — both ion pairings present and **Q > Ksp** with proper exponents
   (Q = [cation]^catExp × [anion]^anExp). Ksp table (18 entries, source s4
   solubility products + s1 CRC): AgCl 1.8×10⁻¹⁰, PbCl₂ 1.7×10⁻⁵, AgBr 5.0×10⁻¹³,
   AgI 8.5×10⁻¹⁷, Ag₂CO₃ 8.5×10⁻¹², PbI₂ 9.8×10⁻⁹, BaSO₄ 1.1×10⁻¹⁰, PbSO₄ 1.6×10⁻⁸,
   CaCO₃ 3.3×10⁻⁹, BaCO₃ 5.1×10⁻⁹, Fe(OH)₃ 4×10⁻³⁸, Fe(OH)₂ 4.9×10⁻¹⁷,
   Mg(OH)₂ 1.8×10⁻¹¹, Al(OH)₃ 1.3×10⁻³³, Ni(OH)₂ 5.5×10⁻¹⁶, Ca(OH)₂ 5.5×10⁻⁶,
   Cu(OH)₂ 2.2×10⁻²⁰, Pb(OH)₂ 1.2×10⁻¹⁵ (25 °C). Below Ksp → no rule fires → honest
   `no-reaction` (tested: dilute KI + Pb(NO₃)₂, Q = 1×10⁻⁹ < 9.8×10⁻⁹).
   Mass is stoichiometric (complete precipitation); residual solubility is not solved
   (stated limitation). Valid temperature for the observation: 15–35 °C.
5. **Metal + cold water** — Na/Ca only: `2Na + 2H2O → 2NaOH + H2`
   ΔH = −183.3 kJ/mol Na (−366.6 per event, s1 CRC) → exothermic ΔT modeled;
   `Ca + 2H2O → Ca(OH)2 + H2` — no ΔH sourced → no ΔT (stated).
6. **Metal + dilute acid** — non-alkali metal with E° < 0 × acid
   {HCl, HBr, H₂SO₄, CH₃COOH} → salt + H₂ (activity series, s1 CRC).
   **ΔH = ΔHf°(aqueous ion) × metal coefficient** (s1 CRC: Al −531, Mg −466.9,
   Ca −542.8, Zn −153.9, Fe −89.1, Ni −54.0, Sn −8.8, Pb −1.7, Na −240.1 kJ/mol);
   e.g. 2Al + 6HBr → ΔH = 2 × −531 = −1062 kJ per event. Kinetics/rate not modeled.
7. **Single displacement** — metal A (Mg, Al, Zn, Fe, Ni, Sn, Pb, Cu) + dissolved
   cation B (inventory salts, excluding alkali metals and the metal itself) when
   E°(B) > E°(A) → A-salt + B. Marked `validated: false` → status
   `educational-approximation`; pH from the salts left, no heat claimed. FeCl₃ excluded
   as a target (Fe³⁺ would oxidise the metal — out of scope).
8. **Acid–base neutralisation** — any real acid × any real base → charge-LCM salt
   builder (Ca²⁺×Cl⁻ → CaCl₂, Al³⁺×SO₄²⁻ → Al₂(SO₄)₃, Zn²⁺×CH₃COO⁻ → Zn(CH₃COO)₂)
   + H₂O (N = anion-charge × acid protons per OH,0 when the base is an amine).
   Strong×strong → ΔH = −57.1 kJ per mol H₂O (s1 CRC); any weak partner → no ΔH
   sourced → no ΔT (stated). NH₄⁺ salt + OH⁻ base → salt + H₂O + NH₃(aq) (amine
   kept aqueous so the pH model sees the weak base).
9. **Fallback** — nothing matched → `no-reaction` (properties only, pH from actual
   remaining composition) or `not-modeled` — never an invented product.

**Hydrolysis additions** (pH of generated salt solutions; pedagogical approximations,
noted as assumptions in-app): Al³⁺ salts Ka 1.4×10⁻⁵ (per Al), Fe³⁺ 6.3×10⁻³,
CuSO₄ ~1×10⁻⁸, Zn²⁺/Fe²⁺/Ni²⁺ ~1×10⁻¹⁰ (approx), NaF Kb 1.5×10⁻¹¹ (Kw/Ka),
Na₃PO₄ Kb 0.0208 (Kw/Ka₃), NaHCO₃ amphoteric pKa 6.35/10.33 → pH 8.34 at 0.01 M.
Neutral salts (NaCl, KNO₃…) → pH 7 with "hydrolysis ignored" stated.

**Data fixes applied with Phase 1** (no test pinned the old values): NH₄Cl
Ka 5.6×10⁻¹⁰ (was 5.6×10⁻⁶), CH₃COONa Kb 5.6×10⁻¹⁰ (was 5.6×10⁻⁵ — both derived
as Kw/counterpart), H₂SO₄ nProtons 2 (was 1), Na₂CO₃ nHydroxides removed (ions
carry OH-free carbonate), HNO₃ marked oxidising.

## Coverage matrix (Phase 2)

`tests/unit/coverage-matrix.test.ts` pins **every pair** of the 68 inventory
chemicals (2,278 pairs) under one canonical input — 0.01 mol each, 25 °C, 100 mL —
to `tests/unit/coverage-matrix.snapshot.tsv` (one line per pair:
`a+b|status|equation|pH|T|precipG|gasMol|reason`). Current distribution:

| Classification | Pairs |
| --- | --- |
| validated | 299 |
| educational-approximation | 48 |
| not-modeled (alkali 57 / oxide 148 / oxidising 9 / other 127) | 341 |
| no-reaction | 1,590 |
| **total** | **2,278 (100 % classified, none throw)** |

Regenerate after intentional changes:
`UPDATE_MATRIX=1 npx vitest run tests/unit/coverage-matrix.test.ts`.
A determinism test rebuilds the matrix twice and requires byte-identical output.

## Phase 4 — Equipment workflows (2026-12-18)

Every workflow runs the same validated engine; no number is invented.

- **Gradual burner heat** (`heat-on-btn`): +1 °C every 0.4 s against the selected
  target container; the thermometer reading and the analysis `T =` chip read the
  identical store value (journey 17 pins both).
- **Evaporation + crystallisation (mass-conserving):** open vessels (evaporating
  dish, watch glass) lose ≈0.2 mL water per °C heated (still evaporating at the
  100 °C cap). When solubility is known (g/100 mL water), the excess over the
  dissolved maximum solidifies: 6 M NaCl × 20 mL (0.12 mol = 7.013 g) → 5 × +10 °C
  removes 10 mL → V = 10 mL with 3.6 g still dissolved → **3.413 g crystals**
  (`vessel-solids`, pinned in `workflows.test.ts`); total NaCl mass conserved.
  Unknown-solubility solids that are not already dry are left untouched (honest).
- **Funnel filtration (both vessels change):** the engine's precipitate stays in
  the source as `residue` (e.g. AgNO₃ + NaCl → **0.143 g AgCl**, liquid volume
  20 → 0 mL); the clear liquids — including excess reagent (0.003 mol AgNO₃) —
  pass to the receiver with ions deducted exactly once. Ambiguous sources (two
  candidates for the same ion) return an honest "not modeled" and mutate nothing.
- **Titration curve + endpoint:** each burette delivery records the flask's engine
  pH; `titrationEndpoint` takes the first strict max |ΔpH/ΔV| (dv > 0). Pinned:
  0.1 M HCl 25 mL vs 0.1 M NaOH → endpoint **25 mL** (pH 2.69 → 7.00); logged pH
  equals a direct `runSimulation` run (9-dp equality).
- **Pipette/dropper draw → dispense:** capacity-10 clamping verified (beaker 50 →
  dropper 10 → test tube 10 → dropper 0 mL, journey 21).

Tests: `tests/unit/workflows.test.ts` (20) + journeys 17–21 — **278/278 unit ·
21/21 journeys · browser-proven**.

## Phase 5 — Polish, honesty guard, memo (2026-12-18)

- **Oxide guard (honest, not guessed):** `notModeledReason` now reports
  `not-modeled` for oxide × water (when the oxide really reacts: CaO, CO₂) /
  acid / base / another oxide — bilingual reason + a neutral limitation string
  ("the engine reports not-modeled rather than guessing"). Pairs where nothing
  happens stay honest `no-reaction` (SiO₂ + H₂O, SiO₂ + NaCl), and curated
  matches still win (HCl + NaOH → validated). 56 matrix pairs carry reason
  `oxide`.
- **Six new sourced records** (CO₂, CaO, SiO₂, glucose, sucrose, urea): molar
  masses ≤ 0.011 g/mol off the engine's formula calculation (existing test
  auto-covers), nameBn present, solubility recorded only where confident
  (glucose 91, sucrose 200 g/100 mL; CO₂/CaO/SiO₂/urea deliberately `null` —
  never guessed).
- **Why-block:** `reactionWhy` reads the engine's own `reactionType` +
  `reactionId` (curated vs `rule-` prefix) into bilingual explanations — it
  explains the engine's decision, it never adds chemistry.
- **Memo determinism:** `runSimulationCached` is content-addressed (MODEL_VERSION
  + input JSON) — identical inputs return the identical object; a test pins
  equality against a fresh `runSimulation` (status, equation, pH). Numbers
  cannot drift because caching is keyed on the exact input.
- Tests: `tests/unit/phase5.test.ts` (14) + matrix re-pin (2,278) + journey 22
  — **298/298 Vitest tests across 14 files · 22/22 journeys · browser-proven** (Phase-5 baseline).

## Phase 6 — tutorial seeds, phase metadata, and schematic particles (2026-12-18)

The Phase-6 follow-up does not introduce new chemical rules. It verifies that tutorial
"Start" actions seed the actual default inputs into the open workbench, then lets the same
engine recompute outcomes. The original four demonstrations remain; the library now has
seven guided seeds spanning six modeled reaction families. The curated Fe + CuSO₄ record
remains in the registry, but the single-displacement tutorial has no curated `reactionId`:
its Ni + CuSO₄ inputs generate `rule-disp-ni-cuso4` through the generic activity-series rule.

| Seed | Engine path | Status and pinned result |
| --- | --- | --- |
| `exp-na2co3-hcl` | Curated `na2co3-hcl-gas` | 0.005 mol Na₂CO₃ + 0.010 mol HCl → 0.005 mol CO₂(g), 0.122 L ideal-gas estimate at 25 °C / 1 atm; dissolved CO₂ and collection efficiency are not modeled; no ΔT claimed |
| `exp-ni-cuso4` | Generated `rule-disp-ni-cuso4` (no curated `reactionId`) | 0.005 mol Ni + 0.005 mol CuSO₄ → 0.005 mol NiSO₄(aq) + 0.005 mol Cu(s); explicitly `educational-approximation`; kinetics, overpotential, deposit growth, final solution color, and heat are not modeled |
| `exp-ca-water` | Generated `rule-water-ca` (no curated `reactionId`) | 0.005 mol Ca + 5.55 mol H₂O → 0.005 mol Ca(OH)₂ + 0.005 mol H₂(g), with ≈5.54 mol water left; modeled pH 13.00; no enthalpy or temperature rise claimed |

Product phases are engine data: an explicit equation annotation takes precedence, then the
matched reaction record's phase metadata; `gasProductFormula` is a final fallback before the
parser default. Rule-generated carbonate products retain CO₂(g), H₂O(l), and aqueous
salt phases; neutralization keeps its salt aqueous and formed water liquid; single-displacement
keeps the displaced metal solid and the newly formed salt aqueous. Unreacted inputs preserve
their supplied phase. `no-reaction` and valid `not-modeled` fallbacks return the actual input
species as `unreacted`, with no invented product set; inputs rejected during validation do not
run a simulation or draw particles.

The Analysis particle mini-view uses only `SimulationResult.products + unreacted`. Positive
finite amounts map to a deterministic schematic dot count:

`particleDots(moles) = clamp(round(moles × 1600) + 2, 2, 16)`; non-positive or non-finite
amounts map to zero. Pinned examples: 0.0001 mol → 2 dots, 0.001 mol → 4, 0.005 mol → 10,
0.01 mol → 16. Duplicate formula/phase rows combine; display order is gas → liquid → aqueous
→ solid. These are scaled engine-mole markers, **not literal particle counts**. The note and
phase names are authored in English and Bangla; unit and browser tests check both locales.

Coverage: `tests/unit/experiments.test.ts` pins all seven tutorial seeds and the generated Ni
rule ID; `tests/unit/particles.test.tsx` checks scale, phase order, fallback species, and copy;
Journey 23 starts the carbonate detail-page seed, verifies CO₂(g) with 10 dots, then checks the
Bangla note. The list-page Ca + water Start path is covered in the integration journey.

## Laboratory operations (2026-12-22)

How matter is handled on the bench: pouring, combining, stirring, measuring, heating, emptying.
Reactions follow as a separate step (next section). Assumptions, limits and their error against real
values are in [LAB_OPERATIONS.md](LAB_OPERATIONS.md); the numbers below are pinned by
`tests/unit/operations.test.ts`.

| Case | Derivation | Pinned value |
| --- | --- | --- |
| 50 mL 1 M NaCl (25 °C) + 100 mL water (70 °C) | (50×25 + 100×70) / 150 | **55 °C**, 150 mL |
| Mass of that mixture | 150 g water + 0.05 mol × 58.443 | **152.922 g** |
| 5 mL at 90 °C into 200 mL at 25 °C | (5×90 + 200×25) / 205 | **26.6 °C** |
| 0.1 M + 0.2 M HCl, 50 mL each | 0.015 mol / 0.100 L | **0.15 M**, pH 0.82 |
| 20 g NaCl stirred into 50 mL water | 36 g/100 g × 50 g | **18 g** dissolves, 2 g stays |
| 6 M NaCl, 20 mL, dish heated 50 °C | 50 × 0.2 mL evaporates | **10 mL and 10 g** lost, 0.12 mol NaCl kept |
| 18 mL 1 M H₂SO₄ evaporated as far as possible | 0.018 mol / 18 M | **1 mL** of 18 M acid stays |
| Beaker holding 63.4 mL | nearest 25 mL mark | reads **75 ± 12.5 mL** |

Conservation is checked after each of 16,000 random operations (8 seeds × 2,000): total mass
within 1 µg, the amount of every substance within 1 nmol, no container above its capacity or
outside 0–100 °C. To check the tests themselves, twelve errors were introduced on purpose, five of
them the original defects listed in the changelog; each one made the suite fail.

## Model 1.1.0 — experiments carried out in the container (2026-12-22)

`executeExperiment` runs the engine on a container until nothing more reacts and writes the
products back. Reference values (hand-worked, asserted in `tests/unit/execute.test.ts` and in the
browser by `scripts/workflow-e2e.mjs`):

| Mixture | Derivation | Container afterwards |
| --- | --- | --- |
| 50 mL 0.1 M HCl + 50 mL 0.1 M NaOH | exactly 0.005 mol each | 0.005 mol NaCl in 100 mL, pH 7.00, 25.68 °C |
| 1.00 g NaHCO₃ + 50 mL 0.1 M HCl | 1/84.007 = 0.011904 mol; HCl limits | 0.005 mol NaCl, 0.006904 mol NaHCO₃; 0.005 mol CO₂ = 0.122 L gone |
| 20 mL 0.1 M AgNO₃ + 20 mL 0.2 M NaCl | 0.002 mol × 143.32 g/mol | 0.2866 g AgCl, 0.002 mol NaNO₃, 0.002 mol NaCl |
| 0.005 mol CuSO₄ + 0.004 mol HCl + 0.010 mol NaOH | H⁺ first; (0.010 − 0.004)/2 | 0.003 mol Cu(OH)₂, 0.002 mol CuSO₄, no NaOH |
| 20 mL 0.1 M CH₃COOH + 10 mL 0.1 M NaOH | half neutralised: pH = pKa | pH 4.74 |

**Rules changed or added**

- **Order in mixtures:** the strongest acid and the most soluble strong base react first, then
  the most specific registered reaction, then the rules. Ties are broken by properties and id,
  never by the order of adding.
- **Precipitation:** Q uses the total concentration of an ion from all sources. PbCl₂ has the
  exponent 2 for Cl⁻, and the carbonate entries are keyed with charge 2 (BaCO₃ and CaCO₃ never
  formed before). An insoluble source is converted only when the exchange is complete: with 0.1 M
  of the released ion in solution, less than 1 mM of the other may remain (AgCl → AgBr goes,
  CaCO₃ → BaCO₃ does not). If both products are insoluble, both are reported (Cu(OH)₂ + BaSO₄).
- **Strong acid + salt of a weak acid** (CH₃COO⁻, F⁻, NO₂⁻): the weak acid forms.
- **Bicarbonate + NaOH/KOH** → carbonate + water.
- **Calcium and reactive oxides** meet the water of any solution, not only added water.
- **Dry solids** do not react; the result asks for water.

**pH**

- [H⁺] of a strong acid includes water's own ions: x² − Cx − Kw = 0 (10⁻⁸ M HCl → 6.98).
- A weak acid with its conjugate base solves the exact charge balance; at a ratio of 1 this gives
  pH = pKa, and it reduces to the single-species models at both ends.
- A solid hydroxide fixes [OH⁻] through Ksp and the dissolved metal ion: Mg(OH)₂ 10.52,
  Ca(OH)₂ 12.35, CaCl₂ in excess over NaOH 12.00.
- Salts without an entry of their own use the constants of their ions (CH₃COOK 8.87).

**Known but not calculated** — `missedReaction` reports `not-modeled` with the reason for:
precipitates without a Ksp on record (from the solubility table s6), ammonia or carbonate with
metal ions, I⁻ with Cu²⁺/Fe³⁺, metals with Fe³⁺, Al/Zn and amphoteric hydroxides in strong base,
metals with HF, H₃PO₄, H₂SO₃ or HNO₂, and strong acids on sulfites or phosphates.

**Invariants** (`tests/unit/execute-invariants.test.ts`): over all 2,278 pairs and 3,000 random
mixtures of three and four chemicals, in both orders, every element is conserved within 10⁻⁸ mol,
a second execution changes nothing, and no strong acid is left next to a base or a carbonate.

## What is NOT modeled (stated in-app)

Reaction kinetics, equilibrium constants vs temperature, activity coefficients at high
concentration, viscous/mixed solvents, side reactions, non-ideal gas behavior.
Redox couples outside the activity-series pathway (e.g. Cu²⁺ + I⁻ → CuI + I₂) and
amphoteric hydroxide redissolution (Zn(OH)₂ in excess base) are deliberately not
modeled — they return `not-modeled` with the reason rather than a guessed outcome.
When a chemical combination is outside the curated registry **and** no rule applies,
the result is `not-modeled` or `no-reaction` with an explanation — never a guessed
outcome.
