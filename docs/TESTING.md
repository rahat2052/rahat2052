# Testing

## Strategy

| Layer | Tool | What it guards |
| --- | --- | --- |
| Scientific unit tests | vitest + jsdom | Engine math, parser edge cases, seven tutorial seeds, particle schematic counts, and honesty paths |
| Persistence tests | vitest + **fake-indexeddb** | Real-IndexedDB behavior (jsdom has none — see the in-line-key incident below) |
| Interaction tests | vitest + @testing-library/react | Full workbench journeys in jsdom: place → add chemicals → transfer → engine results → honest no-reaction/precipitation/gas/indicator → undo/redo → save → reopen → report → tutorial seeding → calculators |
| **Browser journeys** | puppeteer-core + @sparticuz/chromium | Hydration, console/page errors, failed requests, and 28 real journeys against the production build, with screenshots |
| Type safety | `tsc --noEmit` | Domain contracts across engine/store/UI |
| Lint | eslint (next config) | React hooks rules, unused code, code hygiene |
| Production build | `next build` | Route compilation, prerender/Suspense contracts |

## Running

```bash
npm test           # unit suite: vitest run tests/unit/ → 379 unit tests
npx vitest run      # full suite: 428 tests (379 unit + 49 integration; 18 files)
npm run test:watch # unit watch mode
npm run test:browser  # real-browser journeys (needs a running prod server, see below)
npm run typecheck  # tsc --noEmit
npm run lint       # eslint .
npm run build      # next build
```

Browser journeys expect the production build served locally:

```bash
npm run build && npx next start -p 3100 &
npm run test:browser        # writes screenshots + issues.json to .browser-shots/
```

Notes:
- Uses `@sparticuz/chromium` (Chromium bundled **inside an npm package** — no CDN
  download). On minimal Linux hosts the script auto-extracts the bundled NSS
  libraries and sets `LD_LIBRARY_PATH` itself.
- Exit code is non-zero on any page error, console error, failed request, or
  failed journey step.

## Suite inventory

| File | Tests | Coverage |
| --- | --- | --- |
| `tests/unit/formula.test.ts` | 15 | Formula parsing: nested brackets, hydrates, charge notation, invalid inputs, molar-mass cross-checks |
| `tests/unit/equation.test.ts` | 17 | Balancing (Fe+O₂, CH₄, KMnO₄+HCl, NH₃, CaCO₃…), charge balance, `splitSpecies` regression, phase-aware rendering |
| `tests/unit/stoichiometry.test.ts` | 17 | Mass↔mol↔particles, C₁V₁=C₂V₂, limiting reagent + ξ, N₂+3H₂→2NH₃, theoretical yield |
| `tests/unit/ph-gas.test.ts` | 23 | Strong/weak acid/base pH, neutralization, out-of-range flags, ideal-gas solver, STP molar volume |
| `tests/unit/experiments.test.ts` | 38 | Seven tutorial seeds; independently pinned outcomes for carbonate gas, generated Ni displacement, and Ca + water; original stoichiometry references; `no-reaction` / `not-modeled` fallback inventory |
| `tests/unit/molar-masses.test.ts` | 68 | Every compound record's molar mass vs the engine's `molarMassValue(formula)` (≤ 0.011 g/mol) |
| `tests/unit/rules-engine.test.ts` | 31 | **Phase-1 rule engine**: salt builder (charge LCM, polyatomic parentheses), pinned results per rule (neutralisation, carbonate→CO₂, precipitation Q>Ksp with exponents, metal+acid/metal+water, single displacement), honest not-modeled/no-reaction fallbacks, curated-priority, and a **pairwise sweep of all 68×67/2 chemical pairs** classified without throwing |
| `tests/unit/coverage-matrix.test.ts` | 2 | **Phase-2 pairwise coverage matrix**: all 2,278 chemical pairs classified under a canonical input (0.01 mol each, 25 °C, 100 mL) and pinned line-by-line to `coverage-matrix.snapshot.tsv` (status, equation, pH, T, precipitate mass, gas moles, not-modeled reason) + byte-level determinism (two builds identical). Regenerate: `UPDATE_MATRIX=1 npx vitest run tests/unit/coverage-matrix.test.ts` |
| `tests/unit/visuals.test.tsx` | 32 | **Phase-3 engine→visual parity**: bubble-count/precipitate-height formulas pinned to engine moles/grams; observation-key → visual coverage for all 11 keys; VesselGlyph + pH-strip render asserts; **the same SimulationResult's precipitate mass / gas moles / pH feed both the analysis numbers and the visuals** |
| `tests/unit/operations.test.ts` | 57 | **Laboratory operations** through the pure `performOperation`: pour, combine, stir, measure, heat, cool, set temperature, evaporate, filter, empty; every refusal and its reason; every chemical in every form it offers; readings always inside their stated uncertainty; and **conservation of mass and amounts after each of 16,000 random operations** (8 seeds, replayable) |
| `tests/unit/operation-log.test.ts` | 33 | The store around the operations: notebook lines, undo/redo, repeat (latest and any earlier line), burner sessions and drags as one undo step, unique container names, saving and loading (including benches saved before the notebook), English and Bangla texts |
| `tests/unit/particles.test.tsx` | 6 | Schematic dot scale pins 0.0001→2, 0.001→4, 0.005→10, 0.01→16; product + unreacted rows sorted gas→liquid→aqueous→solid; no-reaction/not-modeled show only input species; bilingual AnalysisView note and pinned data attributes |
| `tests/unit/workflows.test.ts` | 21 | **Phase-4 equipment workflows**: ion parser (polyatomic ions + parentheses), solubility-driven evaporation crystallisation (mass-conserving: 3.413 g NaCl crystals at V = 10 mL), gradual burner heat recompute (ΔT chip parity), funnel filtration (engine precipitate → residue; ambiguous-ion source → honest refusal, zero mutation), titration engine-pH curve + endpoint pinned at 25 mL (pH 2.7 → 7.0), pipette/dropper draw-dispense math (cap-10 clamp), snapshot round-trip incl. the titration log |
| `tests/unit/phase5.test.ts` | 14 | **Phase-5 polish**: oxide/organic palette categories (6 new sourced records: CO₂, CaO, SiO₂, glucose, sucrose, urea → 68 total), honest oxide guard (CO₂+NaOH → not-modeled with bilingual reason; SiO₂+H₂O stays no-reaction), bilingual "why this happened" block for all 8 reaction types (curated vs rule source), engine memo identity/determinism (same input → same object) |
| `tests/unit/storage.test.ts` | 5 | **IndexedDB round-trips against fake-indexeddb**: save/list/get/overwrite/delete, newest-first ordering, locale persistence, id uniqueness |
| `tests/integration/lab-journey.test.tsx` | 12 | Open-ended workbench journeys: two containers → add → pour → pH 7.00 validated; Zn pinned numbers (0.41 / 36.3 °C / H₂ 0.388 L); honest no-reaction; precipitation 0.1433 g; CO₂ gas; indicator pink at pH 12.99; undo/redo/clear; save→clear→reopen; detail + list-page tutorial Start seed the bench (including the Ca + water rule); challenge quiz feedback; **bench tools** (thermometer reads 25→35 °C, balance weighs, burner heats a target) |
| `tests/integration/operations-journey.test.tsx` | 15 | Laboratory operations through the page: **two containers prepared independently and combined** (150 mL, 55 °C, 152.922 g, 0.333 M), acid + base without a claimed reaction in the operation, chosen pour + repeat + refusal, unreadable numbers, forms and strongest solutions in the add form, temperature limits, burner switching itself off, stirring, emptying, undo clearing the result line, notebook |
| `tests/integration/views-modes-sweep.test.tsx` | 22 | Crash sweep: analysis provenance for all 7 tutorial seeds; Zn numbers in UI; palette/search/filters; mobile sheet toggles; quick start; save→My Experiments→reopen→report; all 7 calculator tabs; all 7 detail-page Start buttons seed the exact template contents; honest rule-derived and educational-approximation badges |
| `scripts/browser-journeys.mjs` | 28 journeys | Real Chromium against the production build: home, tutorial→workbench (pH 7.00), open workbench flow (**drag** + add + pour → pH 7.00), honest no-reaction, precipitation, undo/redo/clear, save→clear→reopen, periodic (118 cells), calculators, **mobile 390×844 bottom sheets** + pH 1.00, Bangla locale persistence (incl. workbench copy) across reload, **bench tools measure/weigh/heat**, **tablet 768×1024** (no overflow, sheets + pH 1.00), **rule-engine KI+Pb(NO₃)₂ → yellow PbI₂ (validated)**, **Na + HCl → honest not-modeled**,
  **kitchen-sink bench** (acid+base → pH 7.00 in beaker A, carbonate+acid → CO₂ in beaker B, Zn+HCl → H₂ in a test tube — each vessel's analysis isolated), **gradual burner heat + live thermometer/stirrer**, **evaporation crystallisation (6 M NaCl → V = 10 mL + ≈3.41 g crystals)**, **filtration splits both vessels (0.143 g residue stays, filtrate stays clear)**, **titration curve + endpoint pinned at 25 mL**, **dropper draw → dispense (10 mL steps)**, **Phase-5 palette oxide/organic chips filter the list + bilingual why-block names the curated source**, and **Journey 23** starts the carbonate tutorial from its detail page, verifies CO₂ gas phase + 10 schematic dots, and checks the English/Bangla note plus Bangla gas-phase label. **Laboratory operations (24–28)**: two containers combined with the result line on screen, measure/pour/repeat/dissolve/empty, the same operations **on a phone with real touch swipes**, in Bangla with no English left in the controls, and the side panel staying in place when a chemical is picked |

**Current status: 428/428 vitest tests passing (379 unit + 49 integration; 18 files) · browser journeys 28/28 with zero
console/page/request errors.**

## Incident log (why each layer exists)

1. **In-line-key `put()` (2026-12-18)** — `IDBObjectStore.put(value, key)` throws
   `DataError` when the store has a `keyPath`. jsdom has no IndexedDB, so every
   test silently used the in-memory fallback and stayed green while **Save,
   Generate report, My Experiments, and locale persistence were broken in every
   real browser**. Fixed in `src/services/storage.ts`; guarded by
   `tests/unit/storage.test.ts` (fake-indexeddb is spec-compliant and throws the
   same DataError) and by browser journey 09/11.
2. **Unlayered component CSS (2026-12-18)** — `.btn`/`.input`/… lived outside
   `@layer`, so they beat every Tailwind utility (unlayered CSS outranks all
   layers): the mobile "Open menu" button showed on desktop (`lg:hidden` lost)
   and `w-28`/`sm:w-72` were ignored. Fixed by wrapping component classes in
   `@layer components`. CSS behavior like this is only visible in a real
   browser — hence the journey suite.
3. **Pointer drag, mobile sheets, and pour flows are browser-only proof (2026-12-18
   redesign)** — jsdom fires synthetic `click`s but does not exercise real pointer capture,
   `touch-none` dragging, CSS media queries (`lg:hidden` sheet switching) or native select
   plumbing in React 19. The redesigned workbench is therefore proven by journeys 03/05/10:
   a real mouse drag moves a beaker, the pour produces pH 7.00 from the receiving container's
   contents, and the 390×844 bottom sheets expose palette/properties/analysis.
4. **React-controlled inputs need native setters (2026-12-18)** — setting `.value` directly
   on React 19 inputs is silently dropped; journeys use the native value setter +
   bubbling `input`/`change` events (same pattern the unit tests use via fireEvent).

5. **Panels that a finger could not scroll (2026-12-22)** — on phones the properties sheet was
   clipped by `overflow-hidden` with nothing scrollable inside, so pour, combine, stir and
   temperature were out of reach; on desktop the panel grew past the screen and hid the result
   of an operation. jsdom has no layout, and `scrollIntoView` hides the problem because it also
   moves boxes that touch cannot. Journey 26 therefore reaches controls only with real touch
   events. (`Input.synthesizeScrollGesture` does nothing in the bundled headless Chromium, even
   on an ordinary long page; do not use it as evidence.)
6. **Reading numbers out of concatenated SVG text (2026-12-22)** — journey 17 took the
   temperature from the vessel's whole `textContent`; once the glass had scale numerals this read
   "…20025 °C". Read a value from its own `data-testid` (`vessel-temp`).

**Known, not fixed:** with Bangla saved, React can log a recoverable hydration error (#418) while a
page loads, because the saved language arrives before hydration has finished. Users see nothing, but
it can fail a browser journey now and then. It predates the laboratory operations: 14 of 120 loads on
commit `5d538d4`, 18 of 120 after them, and about two in three on both with the CPU slowed 4×.

## Key regression guards (do not weaken)

- Operations: a refusal leaves the bench untouched; pouring, combining, stirring and measuring
  change no total mass or amount; results never mention a reaction.

- Determinism: same input → byte-identical result after stripping `computedAt`.
- Honesty: NaCl+H₂O → `not-modeled` with explanation, never a fabricated result.
- Validation: negative amounts, model-version mismatch, aqueous > 100 °C → rejected.
- Balancer: coefficients must re-verify against atoms **and** charge.
- Zn+HCl: H₂ volume computed at the **final** temperature (≈0.387 L, not 0.367 L at 25 °C).
- Storage: `put` must pass only the value on keyPath stores; key/value keyPath mismatch rejects.
- CSS: component classes stay inside `@layer components` (utilities must win).
