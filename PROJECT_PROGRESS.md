# Project progress — making the virtual lab work

**Date:** 2026-12-22 · **Engine:** `chem-sim/1.1.0` · **Status:** the full workflow works, merged
with `main` at `5783274` (#16 and #18–#21, see section 7)

A learner can open the lab, place vessels, pick chemicals, set quantities, combine them, and
read calculated results. This was checked with real mouse clicks at laptop size (1366×768) and
real taps at phone size (390×844), against a production build.

## 1. Root causes

The interface rendered and 316 tests were green, but the workflow broke at step 3. The browser
tests pressed buttons with `element.click()`, which also "presses" controls a person cannot
reach, so nobody noticed.

| # | Step | What was wrong | Fixed by |
| --- | --- | --- | --- |
| 1 | Pick a chemical | The 68-card list had no height limit. It stretched the page to 5,100 px and pushed the beakers out of sight | Side panels have a fixed height and scroll inside |
| 2 | Enter a quantity, add | Picking a card turned Properties into a full-width phone sheet on laptops too. "Add" was off screen, could not be scrolled to, and the sheet had no close button | Panels are columns from 1024 px on; phone sheets scroll and can be closed |
| 3 | Pick a second chemical | The dropdown jumped back to the card picked before | A card fills the form once; the dropdown stays free |
| 4 | Read the panels | `bg-surface` was used but never defined, so panels were see-through | Colour token defined |
| 5 | React | **Nothing ever reacted.** The result was only a preview: beakers kept listing HCl and NaOH, stayed at 25 °C, and gas never left | One execution function writes products, temperature and gas release back to the vessel |
| 6 | Store products | AgCl, Cu(OH)₂, K₂SO₄ and 84 other products had no record, so no vessel could hold them | Species registry derived from the formulas |
| 7 | See the result | After pouring, the panel showed the *emptied* beaker | The receiving beaker is selected and its results are brought into view |
| 8 | Transfer | Solids never moved; two beakers had the same name; no amount could be entered; pouring on the bench did nothing | All four work |
| 9 | Quantities | Adding a solid twice in grams gave 0 mol; mmol amounts were ignored; a mixture took the hotter vessel's temperature | Shared, tested arithmetic |
| 10 | Science | See section 5 | Rule engine corrected |

The table describes the starting point (`5d538d4`). Rows 3 and 4, the laptop part of row 2, the
receiver in row 7, the names in row 8 and adding twice in row 9 were also solved on `main` in the
meantime. The merged version keeps one solution for each.

## 2. What was built

**The execution function** is `executeExperiment(contents, temperature)` in
`src/engines/chemistry/execute.ts`. It reads what is in the container, asks the engine which
supported reaction runs first and how far, removes the reactants used, adds the products, lets
gas escape, and repeats until nothing more reacts. It returns the new contents, temperature,
gases, every reaction in order, and the result to show. Adding, pouring, stirring, titrating and
filtering all go through it.

| Area | Files |
| --- | --- |
| Execution (new) | `src/engines/chemistry/execute.ts`, `container.ts`, `species.ts` |
| Entries, units, merging | `src/domain/chemical-management.ts` (from `main`, extended) |
| Engine corrections | `simulate.ts`, `ph.ts`, `ions.ts`, `rules/{data,generate,salt}.ts`, `src/data/{compounds,reactions}.ts`, `src/domain/types.ts` |
| Bench state | `src/state/workspace-store.ts`, new `src/state/container-view.ts` |
| Lab page and panels | `src/app/lab/page.tsx`, `src/components/lab/{PropertiesPanel,AnalysisPanel,PalettePanel,LabBench}.tsx`, `visuals.ts`; new `AddSubstanceForm.tsx`, `ContentsList.tsx`, `names.ts`, `format.ts` |
| Results and reports | `src/components/visualization/{AnalysisView.tsx,why.ts}`, `src/services/reports.ts` |
| Tests | see section 4 |

The architecture is unchanged: the engine still owns all chemistry, the store still owns the
bench, and the page still only displays.

## 3. Features now working

- Pick chemicals from the inventory or the dropdown. Only forms a chemical comes in are offered
  (no "solution of zinc"), with units, and the amount in moles is shown before adding.
- Pour everything or a measured volume, by list or by tapping the receiving vessel.
- Reactions happen when substances meet: by adding, pouring, stirring, titrating or filtering.
- Contents list every species with its real amount and concentration. One Undo takes back the
  action together with its reaction.
- Several reactions in one mixture run in order, and the leftovers are those of the end state.
- Gas, precipitate and heat are drawn only when the calculation produced them.
- Every refusal says why, next to the button, in English and Bangla.
- Weak-acid titrations now give a full curve (buffer region included); before, they gave none.
- Saved sessions keep their result, so My Experiments and the printable report show it.
- The bar chart in the results draws its bars again and names the species.

## 4. Tests

### Experiments carried out in the browser

Real clicks and taps; the expected numbers were worked out by hand first.

| Experiment | Input | Result |
| --- | --- | --- |
| **A.** HCl + NaOH → NaCl + H₂O | 50 mL × 0.1 M each | 0.005 mol NaCl, pH 7.00, 25.68 °C |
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
| Unit and integration (`npx vitest run`) | **559 / 559** in 26 files (316 at the start) |
| Workflow with real clicks and taps (`npm run test:workflow`) | **26 / 26** (13 scenarios × 2 screen sizes) |
| Browser journeys (`npm run test:browser`) | **33 / 33**, no console errors |
| Audit from `main` (`node scripts/phase7-audit.mjs`) | **51 / 51**, no console errors |
| `tsc`, ESLint, production build | clean |

- The new tests cover adding, transferring, mixing, reaction detection, stoichiometry, container
  updates and unsupported combinations.
- One test runs **all 2,278 pairs and 3,000 random mixtures** in both orders. It checks that no
  atom is lost or created, that nothing changes on stirring again, and that the order of adding
  does not matter.
- Run against the original code, the new workflow test fails at the quantity field, which is
  where a learner got stuck.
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
  HNO₃ + metals), oxides, ammonia complexes, amphoteric hydroxides in excess base, and
  precipitates without a solubility product on record (ZnCO₃, CaSO₄, AgOH …).
- A "no reaction" answer means no *known* rule applies. Rare reactions may still be missing.
- Reactions run to completion. Rates, partial precipitation and activity effects are ignored.
- Ca(OH)₂ made from calcium counts as fully dissolved (pH 13.00, pinned by an earlier test); real
  limewater stops near pH 12.4.
- Heat is calculated only where an enthalpy is on record; boiling is not modeled (held at 100 °C).
- Engine details such as "Limiting reagent" labels and derivations are still in English only.
- Tested in Chromium only, not in Safari or Firefox or on a physical phone.

## 7. Merged with `main`

`main` moved from `5d538d4` to `5783274` while this work was going on. Where both sides had changed
the same thing:

| Overlap | Now |
| --- | --- |
| Units, forms, entry checks, merging (#21) | One place, `chemical-management.ts`. This branch's own file is gone |
| Solutions above the solubility | Accepted with a warning, as on `main`; this branch had refused them |
| Acids and ammonia as a plain volume | Not offered: `main` counted 10 mL of ammonia as 0.53 mol instead of 0.145 mol |
| Solubility of KI, KBr, Pb(NO₃)₂ | The sourced 25 °C values (148, 67.8, 59.7 g per 100 g water) |
| Layout, guide, result tabs (#18, #20) | `main`'s design, fed by the execution function |
| Vessel numbers, undo of a drag, accessible bench button (#19) | `main`'s version |
| `isSupportedPair()` (#16) | Asks the engine. Its own copy of the rules disagreed with the engine on 125 of the 2,278 pairs |
| Audit script (#19) | Expects the reacted contents, and now detects pages wider than a phone screen |

The same steps on `main` at `5783274` and on this branch:

| Step | `main` | This branch |
| --- | --- | --- |
| 50 mL HCl into 50 mL NaOH, 0.1 M each | both still listed at 0.005 mol, 25 °C | 0.005 mol NaCl, 25.68 °C |
| 20 mL AgNO₃ (0.1 M) into 20 mL NaCl (0.2 M) | 0.002 mol AgNO₃ + 0.004 mol NaCl | 0.002 mol each of AgCl, NaNO₃ and NaCl |
| Pour 1 g of solid NaHCO₃ | "no liquid to pour" | pours and reacts |
| 50 mL at 80 °C into 50 mL at 25 °C | 80 °C | 52.5 °C |
| 0.005 mol HCl + 0.010 mol sodium acetate in 100 mL | no reaction, pH 8.87 | acetic acid forms, pH 4.75 |
| Laptop: page height with the chemical list open | 5,974 px (7.8 screens) | 1,160 px |
| Phone: "Add to container" after picking a card | below the edge, cannot be scrolled to | reachable |
