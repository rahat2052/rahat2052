# Project progress — making the virtual lab work

> **2026-12-25 — reactions are now seen happening.** The engine still settles a
> mixture in one deterministic step; the bench plays that step out over
> 0.9–4.2 s (colour, precipitate, gas, climbing temperature) and the analysis panel
> shows a *Reaction in progress* strip with a progress bar. Every frame is a
> straight line between two engine answers — the mixture that went in and the
> engine's own result — so no chemistry is invented and no rate is claimed; the
> strip says as much in English and Bangla. `prefers-reduced-motion` skips it.
> Full detail: [docs/REACTION_PROGRESS.md](docs/REACTION_PROGRESS.md).
> Verified in Chromium every 100 ms by `npm run test:animation`.

**Date:** 2026-12-23 · **Engine:** `chem-sim/1.1.0` · **Status:** the full workflow works, merged
with `main` up to #24

A learner can open the lab, place vessels, pick chemicals, set quantities, combine them, and
read calculated results. Reactions change what is in the vessel, so the next step works with the
products. This was checked with real mouse clicks at laptop size (1366×768) and real taps at phone
size (390×844), against a production build.

## 1. Root causes

At the start (`5d538d4`) the interface rendered and 316 tests were green, but the workflow broke at
step 3. The browser tests pressed buttons with `element.click()`, which also "presses" controls a
person cannot reach, so nobody noticed.

| # | Step | What was wrong | Fixed by |
| --- | --- | --- | --- |
| 1 | React | **Nothing ever reacted.** The result was only a preview: beakers kept listing HCl and NaOH, stayed at 25 °C, and gas never left | This branch: one execution function writes products, temperature and gas release back to the vessel |
| 2 | Store products | AgCl, Cu(OH)₂, K₂SO₄ and 84 other products had no record, so no vessel could hold them | This branch: records derived from the formulas |
| 3 | Science | See section 5 | This branch: rule engine corrected |
| 4 | Pick a chemical, set a quantity, add | "Add" was off screen and could not be scrolled to; the list stretched the page; the dropdown jumped back; panels were see-through | `main` meanwhile (#19–#22, #24) |
| 5 | Pour | Solids never moved, no volume could be entered, two beakers had the same name, the emptied beaker stayed selected | `main` meanwhile (#20, #22) |
| 6 | Quantities | Adding a solid twice gave 0 mol; mmol was ignored; a mixture took the hotter temperature | `main` meanwhile (#21, #22) |

For rows 4 to 6 this branch had its own solutions. The merge keeps `main`'s.

## 2. How it works

`performOperation` (from #22) moves matter and heat. `performAndReact`, new in
`src/engines/bench/react.ts`, calls it and then lets what has come together react:

1. `executeExperiment(contents, temperature)` in `src/engines/chemistry/execute.ts` reads what is in
   the container and asks the engine which supported reaction runs first and how far.
2. It removes the reactants used, adds the products, lets gas escape, and repeats until nothing
   more reacts.
3. The container gets the new contents and temperature. The operation and its reaction are one undo
   step and one notebook line, which names the reaction.

| Area | Files |
| --- | --- |
| Execution (new) | `src/engines/chemistry/execute.ts`, `species.ts`; `src/engines/bench/react.ts` |
| Bench engine | `src/engines/bench/{contents,operations,restore,describe,engine-input}.ts`, one call in `src/state/workspace-store.ts` |
| Engine corrections | `simulate.ts`, `ph.ts`, `ions.ts`, `reaction-database.ts`, `rules/{data,generate,salt}.ts`, `src/data/{compounds,reactions}.ts`, `src/domain/types.ts` |
| What the page shows | `src/state/container-view.ts` (new), `src/app/lab/page.tsx`, `src/components/lab/{PropertiesPanel,AnalysisPanel,ContainerOperations}.tsx`, `visuals.ts`, `src/components/visualization/{AnalysisView.tsx,why.ts}`, `src/services/reports.ts` |
| Tests | see section 4 |

## 3. The same steps before and after

`main` at #24 and this branch, through the same operations:

| Step | `main` | This branch |
| --- | --- | --- |
| 50 mL HCl into 50 mL NaOH, 0.1 M each | both still listed at 0.005 mol, 25 °C | 0.005 mol NaCl, 25.68 °C; 100.382 g before and after |
| 50 mL HCl (0.1 M) onto 1 g NaHCO₃ | both still listed | 0.005 mol NaCl, 0.0069 mol NaHCO₃; 0.220 g of CO₂ gone |
| 20 mL AgNO₃ (0.1 M) into 20 mL NaCl (0.2 M) | 0.002 mol AgNO₃ + 0.004 mol NaCl | 0.2866 g AgCl, 0.002 mol each of NaNO₃ and NaCl |
| Filter AgCl off | the dissolved NaNO₃ is lost (20.228 → 20.143 g) | NaNO₃ is in the filtrate, 20.228 g |
| Filter it with NaCl and KCl present | refused, "multiple sources of Cl" | works |
| 0.005 mol HCl + 0.010 mol sodium acetate | "no reaction", pH 8.87 | acetic acid forms, pH 4.75 |
| Acetic acid titrated with NaOH in 1 mL steps | 6 of 25 points, buffer region missing | 25 of 25 points |

## 4. Tests

### Experiments carried out in the browser

Real clicks and taps; the expected numbers were worked out by hand first.

| Experiment | Input | Result |
| --- | --- | --- |
| **A.** HCl + NaOH → NaCl + H₂O | 50 mL × 0.1 M each | 0.005 mol NaCl, pH 7.00, 25.7 °C |
| A with excess acid | 100 mL + 50 mL, 0.1 M | 0.005 mol HCl left, pH 1.48 |
| **B.** HCl + NaHCO₃ → NaCl + H₂O + CO₂ | 50 mL × 0.1 M HCl on 1.00 g | 0.005 mol CO₂ (0.122 L) escapes, 0.0069 mol NaHCO₃ left |
| **C.** AgNO₃ + NaCl → AgCl + NaNO₃ | 20 mL × 0.1 M + 20 mL × 0.2 M | 0.2866 g AgCl, 0.002 mol NaNO₃, 0.002 mol NaCl left |
| CuSO₄ + HCl + NaOH | 0.005 / 0.004 / 0.010 mol | acid first, then 0.293 g Cu(OH)₂ |
| Acetic acid titrated with NaOH | 20 mL × 0.1 M | pH 4.7 half-way, 8.7 at 20 mL, 12.0 at 25 mL |
| Cu + HNO₃ (unsupported) | 1 g + 50 mL × 1 M | "not modeled" with the reason; contents unchanged |
| KNO₃ + NaCl | 20 mL × 0.1 M each | no reaction; no gas, no precipitate |

Also covered: invalid entries, pouring by tap, filtering, undo, and a tutorial set-up.

### Automated results

| Suite | Result |
| --- | --- |
| Unit and integration (`npx vitest run`) | **709 / 709** in 33 files (316 at the start) |
| Workflow with real clicks and taps (`npm run test:workflow`) | **26 / 26** (13 scenarios × 2 screen sizes) |
| Browser journeys (`npm run test:browser`) | **41 / 41**, no console errors |
| Audit (`node scripts/phase7-audit.mjs`) | **51 / 51**, no console errors |
| `tsc`, ESLint, production build | clean |

- One test runs **all 2,278 pairs and 3,000 random mixtures** in both orders. It checks that no
  atom is lost or created, that nothing changes on stirring again, and that the order of adding
  does not matter.
- Tests from `main` that expected both reagents to stay in the vessel now expect the products.
- Two existing tests were corrected: they expected zinc to dissolve completely although it was in
  excess. The pair matrix was regenerated after reviewing its changes (474 of 2,278 lines).

## 5. Scientific errors corrected

- 287 of the 2,278 pairs were called "no reaction" although they react. 68 are now calculated;
  219 say "not modeled" and why.
- 16 reactions that do not happen or do not go to completion are no longer claimed, for example
  CaCO₃ + Mg(OH)₂ "giving" Ca(OH)₂.
- HCl added to sodium acetate left a basic pH. It now forms acetic acid with an acidic pH.
- 10⁻⁸ M HCl gave pH 8 (now 6.98). Water over solid Mg(OH)₂ or Ca(OH)₂ gave pH 7 (now 10.5 and
  12.35).
- Precipitates were shown below Ksp and between dry solids, and leftover solids as "dissolved".
- In mixtures the winner was chosen alphabetically: copper hydroxide "formed" in acid.

## 6. Remaining limitations

- **Not calculated, and labelled so:** redox beyond metal displacement (Cu²⁺ + I⁻, metals + Fe³⁺,
  HNO₃ + metals), remaining oxide paths (CO₂ + water, SiO₂ + NaOH), ammonia complexes, amphoteric hydroxides in excess base, and
  precipitates without a solubility product on record (ZnCO₃, CaSO₄, AgOH …).
  **Now calculated:** CaO + H₂O → Ca(OH)₂; CaO + acid → salt + water; CO₂ + NaOH → Na₂CO₃; limewater CO₂ + Ca(OH)₂ → CaCO₃(s). Excess CO₂ → bicarbonate is not modeled.
- Analysis labels, reaction types, validation status and known limitations show in Bangla when the UI is in Bangla.
- A bench can be shared with **Copy link** (`#w=` hash); no account.
- A "no reaction" answer means no *known* rule applies. Rare reactions may still be missing.
- Reactions run to completion. Rates, partial precipitation and activity effects are ignored.
- Ca(OH)₂ made from calcium counts as fully dissolved (pH 13.00, pinned by an earlier test); real
  limewater stops near pH 12.4.
- Heat is calculated only where an enthalpy is on record; boiling is not modeled (held at 100 °C).
- Engine details such as "Limiting reagent" labels and derivations are still in English only.
- Tested in Chromium only, not in Safari or Firefox or on a physical phone.
