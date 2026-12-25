# Changelog

All notable changes to the Universal Virtual Science Lab are recorded here.
Format loosely follows Keep a Changelog.

## [Unreleased] — 2026-12-25 (reactions are seen happening)

### Added
- **The bench plays a reaction out instead of jumping to the answer.** When two
  substances react, the change is shown over **0.9–4.2 s**: the solution moves to
  the products' colour, a precipitate settles layer by layer, CO₂ rises and
  leaves, solid pieces shrink, the glow follows the change and the temperature
  climbs from the reactants' reading to the products'. The analysis panel shows a
  *Reaction in progress* strip with a progress bar and the live temperature;
  the bench badges, the readings strip and the properties panel follow the same
  frame. New module `src/engines/bench/progress.ts`; clock in
  `src/components/lab/use-reaction-progress.ts`; visuals in
  `visuals.withReactionFrames`; documented in `docs/REACTION_PROGRESS.md`.
- `scripts/reaction-animation-e2e.mjs` (`npm run test:animation`): real Chromium,
  sampled every 100 ms — the bar fills 22 → 100, the badge climbs 25.1 → 25.7 °C,
  CO₂ bubbles rise and stop, and `prefers-reduced-motion` settles at once.

### Changed
- Renumbered `REMAINING_LIMITATIONS.md` section 2 and stated the boundary
  plainly: **no kinetics**. The played window is a straight line between two
  engine answers (the mixture that went in and the engine's own result), never a
  rate law — the strip says so in English and Bangla while it plays.
- `tests/setup.ts` reports `prefers-reduced-motion: reduce`, so DOM tests keep
  pinning settled engine numbers; the clock itself is tested with fake timers.

### Quality gates
- **760/760 tests across 40 files** (675 unit + 85 integration), `tsc` 0,
  eslint 0, production build passes, and the new browser checks pass
  (3 scenarios, 16 assertions).

## [Unreleased] — 2026-12-22 (data completeness & Bangla calculator output)

### Added
- Recorded densities for ten more solids — KOH 2.044, BaCl₂ 3.856, CuSO₄ 3.60,
  FeCl₃ 2.90, ZnCl₂ 2.907, MgCl₂ 2.32, FeSO₄ 3.65 (anhydrous basis), glucose 1.54,
  sucrose 1.587, urea 1.32 — and solubilities for NaBr (94.32), SnCl₂ (83.9) and
  Mg(OH)₂ (0.0009), each from a cited reference (`docs/DATA_SOURCES.md`).
  Ba(OH)₂ density deliberately stays unrecorded: the commonly listed 3.743 g/cm³
  is the monohydrate, not the anhydrous record.
- `tests/unit/compound-data-fills.test.ts` (16 tests) pins the new values and the
  saturation limits derived from the new solubilities.

### Changed
- Stoichiometry calculator output — balanced equation, limiting reagent, extent,
  excess, products and assumptions, plus its intro line — now renders Bangla copy
  in Bangla mode. English output is unchanged.
- Tests that used NaBr/Mg(OH)₂-era gaps as examples now use urea, whose solubility
  is deliberately unrecorded; the known-gaps list shrinks accordingly.

### Quality gates (merged tree)
- On the tree merged with `main` (#25/#26): **732/732 tests across 37 files**
  (647 unit + 85 integration), `tsc` 0, eslint 0, production build passes,
  browser journeys 42/42 and workflow scenarios 26/26, zero console/page errors.
## [Unreleased] — post-merge hardening (arrow-key grid, honest 404s, share links)

### Added
- **Periodic table keyboard navigation** (APG grid pattern): roving tabindex
  (one tab stop instead of 118), Arrow keys move focus skipping grid holes,
  Home/End stay in the row, Ctrl+Home/Ctrl+End jump to the ends, pointer
  selection moves the roving stop, sr-only hint (en+bn) via
  `aria-describedby`. Covered by 4 unit tests + the J-08 e2e flow.
- **Share-link roundtrip journey (42)** and 3 integration tests: restore on
  mount, restore on `hashchange`, copy-link self-hash guard.

### Fixed
- Pasting a share link (`#w=…`) into an already-open lab tab now restores
  the bench — fragment-only navigations never remount the page, so the
  mount-only restore missed them (`hashchange` listener added).
- Malformed `/report/<junk>` ids return a real HTTP 404 (proxy format
  check); well-formed unknown ids keep the honest in-page state — audit S6
  asserts both paths.
- The "Copy link" button's own hash no longer reloads/resets the workspace.
- Desktop nav `aria-label` no longer overrides the visible label (WCAG
  2.5.3 `label-content-name-mismatch` on all audited routes).
- The periodic table status line ("Click an element for details." /
  "N / 118 match") is translated instead of hardcoded English.

### Changed
- `REMAINING_LIMITATIONS.md`: arrow-key navigation limitation closed;
  report-404 limitation narrowed to well-formed ids; the CSP nonce decision
  is documented (nonces require dynamic rendering, the app is statically
  rendered); the audit-residue claim was corrected after verifying a fresh
  `--user-data-dir` on every test run.

## [Unreleased] — 2026-12-23 (reactions change the container, engine `chem-sim/1.1.0`)

Root causes, tested experiments and limitations are in `PROJECT_PROGRESS.md`.

### Added
- **Reactions are carried out in the container.** After every operation that brings substances
  together, `performAndReact` (`src/engines/bench/react.ts`) replaces reactants by products, lets
  gas escape and sets the new temperature, using `executeExperiment` in the chemistry engine. The
  operation and its reaction are one undo step and one notebook line.
- Records for products that are not on the shelf (AgCl, K₂SO₄, Cu(OH)₂ …).
- Rules: strong acid + salt of a weak acid, bicarbonate + strong base, calcium in any solution,
  CO₂ from HNO₂ and H₂SO₃; pH of buffers and of saturated hydroxides.
- `not-modeled` with a reason for combinations that are known to react but are not covered.
- `npm run test:workflow`: the lab workflow with real clicks and taps at two screen sizes.

### Fixed
- Filtering lost the dissolved by-product, and refused a precipitate with two possible sources.
- Precipitates below Ksp or between dry solids, "dissolved" solids that were in excess, wrong
  products and pH values (details in `docs/SCIENTIFIC_VALIDATION.md`).
- Turning the mouse wheel over a number field changed the number instead of scrolling the panel.
- The bar chart of species drew no bars.
- `isSupportedPair()` disagreed with the engine on 125 of 2,278 pairs; it now asks the engine.

### Changed
- The bench shows gas and precipitate once substances are mixed, not already in a prepared set-up.
- `coverage-matrix.snapshot.tsv` was regenerated after review: 474 of 2,278 lines differ.
- Two visual tests now use enough acid for zinc to dissolve completely.
- Sessions saved with `chem-sim/1.0.0` without a result are recalculated by the current engine.

## [Unreleased] — 2026-12-22 (Laboratory operations)

The "Phase 4" of the current project brief. Entries below use the older numbering.

### Added
- **Bench engine** (`src/engines/bench/`): one pure function, `performOperation`, applies every
  laboratory operation or refuses it with the reason, in English and Bangla.
- **Pour a chosen volume**, from the list or into a vessel tapped on the bench, **combine** two
  containers (liquid, solids and residue), **stir** (dissolves solids up to their recorded
  solubility), **read a volume** off the vessel's own scale with its uncertainty, **set an exact
  temperature**, **empty** a container.
- **Lab notebook** under the bench: every operation, newest first, each with a repeat button, and
  the list of model assumptions. Saved with the bench; undo and redo include it.
- Limits: chemicals only in forms that exist, no solution stronger than can be made, solids take
  up room, measuring glassware is not heated, narrow vessels are not stirred and take no solids.
- Room-temperature solubility for nine salts, strengths of concentrated reagents, and the liquid
  range of water, ethanol and acetic acid, with sources.
- Scale marks on the glass now sit at their true volume; the conical flask fills to scale.
- [docs/LAB_OPERATIONS.md](docs/LAB_OPERATIONS.md); browser journeys 34–41.

### Fixed
- Pouring kept the warmer of the two temperatures; it is now the volume-weighted average, and
  adding room-temperature stock cools a hot container.
- Hydrochloric acid dried to "solid HCl"; it now leaves as vapour.
- "Sodium chloride solution" from the shelf was not recognised as dissolved sodium chloride, so
  it showed no reaction with silver nitrate.
- Two beakers had the same name. They are now numbered.
- On phones the properties sheet could not be scrolled; on desktop the result of an operation was
  below the window.
- Undo dropped the selection; dragging an item or running the burner used up the undo history.
- **Adding a solid in kg stopped the lab page** ("Unsupported amount unit kg").
- **Precipitation looked at the first stock of a salt only**: a dilute stock followed by a strong
  one was reported as "no precipitate". `concentrationFromContainer` had the same fault, used the
  solute's own share of the liquid, and read mmol as nothing.
- Titration: the equivalence volume ignored the OH⁻ count of a base in the flask and the H⁺ count
  of an acid titrant (Ba(OH)₂ with HCl gave 25 mL instead of 50, NaOH with H₂SO₄ 25 instead of 12.5).
- The analysis history showed only the first of several pours into the same vessel.
- A new item was placed by counting the others, so after removing one it could land on another.
- On phones and 1024 px laptops the vessels covered each other's names; phones scrolled sideways.
- On laptops, opening the chemical list made the page 5,751 px tall, mostly empty. On phones My
  Experiments scrolled sideways once a session was saved; the audit could not see it and now does.
- With Bangla saved, pages logged a hydration error on slow devices (now guarded by a unit test
  and journey 40). In Bangla, "base" and "solid" were translated with the wrong words.

### Changed
- Two stocks of one chemical stay on separate lines until the liquid is stirred, then merge.
- After a combine, as after a pour, the receiving container is selected.
- With more than two containers on the bench the receiving one has to be chosen.
- Mass of a solution now includes the solute (50 mL of 0.1 M HCl: 50.182 g).
- Empty containers can no longer be heated; temperatures stay within 0–100 °C, also for solids. A
  temperature outside that range is refused with the reason instead of being moved to the limit.
- One earlier test asserted an impossible state (solid HCl) and was corrected.
- Quality gates: **612/612 tests across 26 files**, **41/41 real-browser journeys**, **51/51
  audit checks**, `tsc` 0, eslint 0, and production build passes.

## [Unreleased] — 2026-12-22 (Chemical selection & management — user-requested Phase 3)

> Naming note: the roadmap's "Phase 3" was the finished 2D visual-feedback phase.
> This entry is the separate user-requested Phase 3: complete chemical selection
> and management. No advanced reaction calculations were added.

### Added
- **Shared chemical-management logic** (`src/domain/chemical-management.ts`): mode
  suitability per chemical, quantity→moles/grams conversion for mol/mmol/g/mg/kg,
  density-aware mass, solubility ceilings, and one mole-conserving content merge
  now used by add/pour/filter/titrate in the store and by the add form.
- **Quantity & concentration unit choices** in the add form: solid units
  g/mg/kg/mol/mmol, concentration M/mM, volume mL/L — all converted exactly.
- **Chemical info while choosing**: formula, derived category, molar mass, physical
  state, recorded density, solubility and hazard summary; a live bilingual warning
  when a stock concentration exceeds the recorded solubility (allowed, never blocked).
- **Exact container contents**: rows show true units and stock concentrations with
  unique keys, plus a per-substance totals line (mol and g) across all rows.
- **Chemical Explorer**: category filter chips, category + density badges, and
  density/category/physical-state detail rows (English + Bangla).
- **Search hardening**: unicode subscripts (`H₂SO₄`), token-wise AND queries
  (`chloride sodium`), collapsed whitespace, aluminium/aluminum unification; shared
  derived `categoryOf()` (stored engine categories untouched).
- **Recorded data fills** (sourced, `null` kept where unavailable): concentrated-reagent
  densities for HCl/HNO₃/H₂SO₄/HF/H₃PO₄, pure-solid densities (NaOH, NaCl, KCl, KNO₃,
  salts, Mg/Fe/Cu/Zn…), solubilities for KI/KBr/Pb(NO₃)₂/Al(OH)₃; pinned nulls
  (CO₂/CaO/SiO₂/urea) unchanged. Broken `zncl2 → exp-zn-hcl` link fixed.
- **Tests**: `tests/unit/chemical-management.test.ts` (40) +
  `tests/integration/chemical-selection.test.tsx` (8); browser journeys 32–33
  (selection snap-back regression + Explorer filter/density).

### Fixed
- Adding the same solid twice (or g + mol, or mmol entries) lost quantity — merges
  now conserve moles through the shared converter; mmol/mg rows reach the engine.
- Palette pre-pick locked the chemical dropdown (manual change snapped back).
- Evaporation shrank neat-liquid volume but not amount; dry vessels left 0 mL rows.
- Filtration solvent water was 1000× too small (`vol/1000/18.01528` → `vol/M(H₂O)`).
- Invalid entries were accepted (∞/NaN-adjacent values, 1000 M, 1e9 g, wrong-mode
  adds such as NaCl-as-liquid or Zn-as-solution) — now refused with reasons.
- `massG`/bench visuals weighed neat liquids at 1 g/mL (ethanol 100 mL read 100 g;
  now 78.9 g via recorded density) and misread non-mol solids.
- `clearContents` left residue and the titration log behind; `loadWorkspace` now
  drops unknown/invalid rows and clamps volumes to capacity on restore.
- `convert()` passed NaN through and allowed below-absolute-zero temperatures;
  `convertQuantity` applied the 273.15 offset to uncertainties (now a difference).

### Changed
- Quality gates (after merging `main`'s Phase-5/6 engine work): **438/438 tests
  across 19 files** (396 unit + 42 integration), **25/25 real-browser journeys**,
  `tsc` 0, eslint 0, production build passes.

## [Unreleased] — 2026-12-18 (Phase 6: particle mini-view + per-rule tutorials)

### Added
- **2D schematic particle mini-view** in Analysis: species rows use only engine products +
  unreacted moles; deterministic `particleDots()` is pinned from 2 to 16 dots and ordered by
  gas → liquid → aqueous → solid. The English/Bangla note explicitly says dots are scaled
  engine moles, not a literal count.
- **Three tutorial seeds**, taking the library from four demos to seven seeds across six rule
  families: curated Na₂CO₃ + HCl gas evolution, rule-generated Ni + CuSO₄ single displacement,
  and rule-generated Ca + water. Ni remains an educational approximation; no unsupported
  observation or temperature change is invented.
- Shared `seedWorkspaceFromTemplate()` for both detail-page and list-page Start, so starter
  inputs actually fire in the open workbench. Journey 23 proves the carbonate result and
  particle note in English and Bangla.

### Changed
- Engine result phases now retain matched reaction/input state metadata; honest
  `no-reaction` / `not-modeled` results expose only their actual input species as unreacted.
- Updated tutorial, source, architecture, implementation, and test documentation counts.
- Quality gates: **316/316 tests across 15 files**, **23/23 real-browser journeys**, `tsc` 0,
  eslint 0, and production build passes.

## [Unreleased] — 2026-12-18 (Phase 5: palette categories, why-block, engine memo)

### Added
- **Palette oxide/organic categories**: six new sourced records (CO₂, CaO,
  SiO₂, glucose, sucrose, urea → 68 compounds) + category chips with Bangla
  labels; card badges and phase words now translate too.
- **Honest oxide guard**: oxide × water/acid/base/oxide → `not-modeled` with a
  bilingual reason (56 matrix pairs, reason `oxide`); SiO₂ + water stays
  `no-reaction`; curated matches unaffected.
- **"Why this happened" analysis block** (`analysis-why`): bilingual text for
  all 8 reaction types + source line ("curated reaction list" vs rule engine),
  read only from the engine's own result.
- **Engine memo** `runSimulationCached`: content-addressed cache — bench drags
  and panel toggles no longer re-run chemistry; identity + determinism pinned.
- Journey 22 (palette chips + why-block), `tests/unit/phase5.test.ts` (14).

### Changed
- Coverage matrix re-pinned: **2,278 pairs** (68×67/2), distribution
  246 validated / 49 educational / 122 not-modeled / 1,861 no-reaction.
- Vitest suite **298/298** (14 files); browser journeys **22/22**, zero issues;
  bundle **1.2 MB raw / ~0.3 MB gzipped JS**.

## [Unreleased] — 2026-12-18 (Phase 4: equipment workflows)

### Added
- **Gradual burner heat**: `heat-on-btn`/`heat-off-btn` on the Bunsen burner —
  continuous +1 °C / 0.4 s heating of the selected target container with a live
  `heating-status` readout; engine results recompute at the new temperature.
  Existing `heat-target-btn` target heating is unchanged.
- **Evaporation with solubility-limited crystallisation**: heating an evaporating
  dish or watch glass boils water off (≈0.2 mL/°C, including at the 100 °C cap);
  with a known solubility the excess solidifies (`vessel-solids` +
  `residue (filtered)` rows) with total mass conserved — e.g. 6 M NaCl × 20 mL →
  V = 10 mL + 3.413 g crystals.
- **Funnel filtration**: source/receiver selects + `filter-btn` split both
  containers — the engine precipitate stays as residue in the source (AgCl
  0.143 g pinned), excess reagent and clear liquids pass to the receiver, and
  ambiguous-ion sources get an honest "not modeled" with zero mutation.
- **Titration kit**: burette ▸1/▸5 mL delivers record the flask's engine pH;
  the Analysis panel renders the `titration-curve` with an endpoint marker —
  0.1 M HCl 25 mL vs 0.1 M NaOH pins endpoint ≈ 25 mL (pH 2.7 → 7.0).
- `TitrationCurve.tsx` (+ exported `titrationEndpoint`), `SolidPieces` bench
  solids (`vessel-solids`), `ions.ts` polyatomic-ion parser, titration log in
  the workspace snapshot (save/open/undo keep it).
- Journeys 17–21 (burner, evaporation, filtration, titration, dropper) and
  `tests/unit/workflows.test.ts` (20).

### Changed
- Unit suite **278/278** (13 files); browser journeys **21/21**, zero issues.
- Docs: TESTING/IMPLEMENTATION_STATUS/README/about counts updated; roadmap
  Phase 4 marked ✅ (Phase 5 next).

## [Unreleased] — 2026-12-18 (Phase 3: rich 2D visual feedback)

### Added

- **Engine-derived bench visuals** (`src/components/lab/visuals.ts`): bubble
  count/rate ∝ engine gas moles (0 → none, 14 max), precipitate layer height
  ∝ √grams (4–24 px, clean settling), bench pieces cleared on the engine's
  `solid-dissolved`, solution colour straight from `result.solutionColor`.
- **Exothermic −ΔH badge** + soft `.lab-warm` halo when the engine computed a
  temperature rise (`Heat released` / `Temperature rise ΔT`); `.lab-hot` glow
  remains for ≥ 60 °C.
- **pH gradient strip** in the analysis panel: marker = engine pH (0–14), same
  `result.ph` as the pH chip.

### Changed

- `LabBench` visuals are a typed `VesselVisual` built by `deriveVisuals` from
  the same per-container `SimulationResult` the analysis panel renders (the
  lab page no longer owns visual constants).

### Tests

- `tests/unit/visuals.test.tsx` (26): formula pins, **engine↔visual parity**,
  **all 11 observation keys → visual coverage**, glyph + strip render asserts →
  **258 passing**. Journey 16 extended with live bubble-count + `ph-strip`
  assertions (16/16, zero issues).
- Titration curve graph was deferred to Phase 4; the particle mini-view was deferred here
  and delivered in Phase 6 as a schematic derived from engine species.

## [Unreleased] — 2026-12-18 (open-ended workbench redesign)

### Added
- **Phase 2 — coverage matrix & scientific validation** (roadmap): a pinned
  **pairwise coverage matrix** (`tests/unit/coverage-matrix.test.ts` +
  `coverage-matrix.snapshot.tsv`) binds the classification of **all 1,891
  chemical pairs** (246 validated · 49 educational-approximation · 60
  not-modeled with recorded reason · 1,536 no-reaction) under one canonical
  input, plus a byte-level determinism check; `SCIENTIFIC_VALIDATION.md`
  documents every Phase-1 rule with sources, valid ranges and limitations
  (Ksp table, activity series, ΔHf°(aq), hydrolysis approximations, data
  fixes); a new **kitchen-sink browser journey** (16th) drives one bench with
  three simultaneous mixtures — acid+base → pH 7.00, carbonate+acid → CO₂,
  Zn+HCl → H₂ — and proves each vessel's analysis stays isolated.
  Tests: 232/232 · journeys 16/16.

### Added
- **Phase 1 — rule-based reaction engine + data expansion** (see
  `docs/REACTION_COVERAGE_ROADMAP.md`): inventory grows **36 → 62 chemicals**
  (new acids HBr/HF/H₂SO₃/H₃PO₄/HNO₂, bases Ba(OH)₂/Al(OH)₃/Mg(OH)₂, salts
  KI/NaBr/KBr/Pb(NO₃)₂/ZnSO₄…, metals Al/Ni/Sn/Pb/Na/Ca, indicator BTB) with
  ion specs, metal ΔHf°(aq) and hydrolysis data (incl. nh4cl Ka, ch3coona Kb,
  h2so₄ nProtons fixes). A deterministic **rule engine**
  (`src/engines/chemistry/rules/`) classifies any two container chemicals:
  curated → gas evolution (carbonate+acid) → precipitation (Q>Ksp, exponents
  included) → metal+water (Na/Ca) → metal+dilute acid (non-oxidising, ΔH from
  ΔHf°) → single displacement (activity series, honest
  educational-approximation) → acid–base neutralisation (charge-LCM salt
  builder; strong×strong ΔH −57.1 kJ/mol H₂O; weak pairs omit ΔH). Alkali +
  aqueous medium and oxidising-acid + metal combinations return an explicit
  **not-modeled** (en/bn) instead of a guess. New precipitate colours
  brown/yellow/green flow through type → hex map → describe (EN/BN). Tests:
  230/230 incl. a pairwise sweep of all 1,891 chemical pairs; browser journeys
  15/15 (incl. KI+Pb(NO₃)₂ → yellow PbI₂ and Na+HCl → not-modeled).

### Changed
- **ONE persistent open-ended 2D laboratory workbench** replaces the
  template/experiment-driven lab screen. Users place equipment freely (drag to
  move), pick chemicals from a searchable inventory, choose amounts /
  concentrations, pour between containers, heat/cool, and read live analysis —
  the engine computes outcomes from each container's **actual contents**, not
  from predefined scripts. Predefined experiments are now **optional tutorials**
  whose "Start" seeds the workbench (tutorials guide; the engine computes).
- **2D only**: removed the 3D molecular viewer and `three` /
  `@react-three/fiber` / `@react-three/drei` dependencies (plus the now-unused
  `MolecularView`, `MoleculeScene3D`, `LaboratoryScene` components).
- Engine matching is now **subset-based** (extra spectators/products in a
  container no longer block a registered reaction) with an informational
  warning when multiple reactions apply.

### Added
- **Functional bench tools**: thermometer (live reading of a target
  container), balance (weighs contents, vessel tared), Bunsen burner
  (heats a target — engine recomputes at the new temperature), stirrer /
  stirring rod (mix action with honest model note), funnel (pour guidance).
- **Full Bangla for workbench panels**: palette, properties, analysis and
  observation copy render in Bangla (`useL()` inline bilingual helper),
  equipment/chemical names use their `nameBn`, plus `EQUIPMENT_BN`
  descriptions & instructions; journey 11 now proves the bn panels.
- `src/state/workspace-store.ts` — centralized workbench state: per-container
  contents (ID, quantities, concentrations, temperature, volume), transfer
  math, undo/redo history, snapshots for save/load, tutorial seeding.
- Browser journeys 12 (tools measure/weigh/heat) and 13 (tablet 768×1024:
  no horizontal overflow, sheets, pH 1.00).
- Workbench UI modules: `LabBench` (pointer-drag), `VesselGlyph` (all 15
  equipment SVGs with fill/precipitate/bubbles/temperature),
  `PalettePanel` (equipment + searchable chemical inventory with categories),
  `PropertiesPanel` (contents, add-substance, transfer, temperature),
  `AnalysisPanel` (live chips + engine analysis); mobile bottom sheets.
- **15 reusable equipment items** (beaker, test tube, conical flask, measuring
  cylinder, pipette, dropper, funnel, watch glass, evaporating dish, burette,
  thermometer, balance, burner, stirrer, stirring rod).
- Chemical inventory expanded to **36 compounds** (acids, bases, salts,
  metals, indicators with pH transitions, solvents) incl. molar-mass-verified
  records, densities, Ka/Kb hydrolysis data for salt pH.
- Reaction registry expanded to **15 curated reactions**: gas evolution
  (carbonate/bicarbonate/chalk + acid), new neutralizations (KOH+HNO₃,
  Ca(OH)₂+HCl, NH₃+HCl, CH₃COOH+NaOH), precipitation (BaSO₄, Cu(OH)₂),
  metal-acid (Mg), single displacement (Fe + CuSO₄).
- Engine: generalized precipitation (Ksp/Q per reaction record), gas-evolution
  branch, remaining-composition pH (strong/weak/hydrolysis; buffers honestly
  `null`), acid–base **indicator colors** and `solutionColor`, and a
  **properties-only path** (`validationStatus: "no-reaction"`) that computes
  pH/color without ever inventing a reaction.
- Bangla inline copy for the whole workbench; quiz interactivity moved into
  the tutorial detail page (answer → immediate feedback).

### Removed
- Template dropdown / Run button / three-tab lab views from `/lab`
  (the lab store remains for tutorial quiz state only).

## [Unreleased] — 2026-12-18 (bug fixes)

### Fixed
- **IndexedDB save broken in every real browser** (user-reported): `put()` passed
  an explicit key to stores created with a `keyPath`, which throws
  `DataError ("object store uses in-line keys…")`. Save session, Generate
  report, My Experiments, and locale persistence all failed in production while
  jsdom tests stayed green (no IndexedDB → memory fallback). `put` now passes
  only the value (keys derived from the value's keyPath, with a mismatch guard).
- **Component CSS outranked Tailwind utilities**: `.btn`/`.input`/`.label`/…
  were unlayered, so they beat every layered utility — the mobile "Open menu"
  button showed on desktop (`lg:hidden` lost) and `w-28`/`sm:w-72` were
  ignored. Component classes now live in `@layer components`.

### Added
- `tests/unit/storage.test.ts` — persistence round-trips against **fake-indexeddb**
  (spec-compliant; reproduces the original DataError).
- `tests/integration/` — 20 interaction tests covering start→run→analysis,
  all views × 4 templates, free mode, challenge quiz, save→reopen→report,
  and all 7 calculator tabs.
- `scripts/browser-journeys.mjs` (`npm run test:browser`) — 11 real-Chromium
  journeys against the production build (hydration, console/page/request
  errors, screenshots); uses npm-bundled `@sparticuz/chromium` — no CDN
  download; auto-extracts NSS libs on minimal hosts.

## [Unreleased] — 2026-12-18 (initial)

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
