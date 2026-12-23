# Testing

## Strategy

| Layer | Tool | What it guards |
| --- | --- | --- |
| Scientific unit tests | vitest + jsdom | Engine math, parser edge cases, seven tutorial seeds, particle schematic counts, and honesty paths |
| Execution tests | vitest | What a container holds after substances meet, with hand-worked amounts; conservation of every element over all pairs and random mixtures |
| Persistence tests | vitest + **fake-indexeddb** | Real-IndexedDB behavior (jsdom has none — see the in-line-key incident below) |
| Interaction tests | vitest + @testing-library/react | Full workbench journeys in jsdom: place → add chemicals → transfer → engine results → honest no-reaction/precipitation/gas/indicator → undo/redo → save → reopen → report → tutorial seeding → calculators |
| **Browser journeys** | puppeteer-core + @sparticuz/chromium | Hydration, console/page errors, failed requests, and 33 real journeys against the production build, with screenshots |
| **Workflow with real presses** | puppeteer-core + @sparticuz/chromium | The learner's path at laptop and phone size: every press goes to where the control is drawn, so a covered or unreachable control fails |
| Type safety | `tsc --noEmit` | Domain contracts across engine/store/UI |
| Lint | eslint (next config) | React hooks rules, unused code, code hygiene |
| Production build | `next build` | Route compilation, prerender/Suspense contracts |

## Running

```bash
npm test           # unit suite: vitest run tests/unit/ → 494 unit tests
npx vitest run      # full suite: 559 tests (494 unit + 65 integration; 26 files)
npm run test:watch # unit watch mode
npm run test:browser  # real-browser journeys (needs a running prod server, see below)
npm run test:workflow # lab workflow with real clicks and taps (same server)
npm run typecheck  # tsc --noEmit
npm run lint       # eslint .
npm run build      # next build
```

Browser journeys expect the production build served locally:

```bash
npm run build && npx next start -p 3100 &
npm run test:browser        # writes screenshots + issues.json to .browser-shots/
npm run test:workflow       # 13 scenarios × 2 screen sizes, about 4 minutes
npm run test:workflow -- "phone: B"   # only the scenarios whose name contains this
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
| `tests/unit/ph-gas.test.ts` | 26 | Strong/weak acid/base pH, neutralization, traces of acid near pH 7, buffers, out-of-range flags, ideal-gas solver, STP molar volume |
| `tests/unit/execute.test.ts` | 32 | **Execution function**: experiments A–C with limiting reagents, Ksp and dry-solid guards, order of reactions in mixtures, products that react again, unsupported combinations, heat, boiling, dissolving |
| `tests/unit/execute-invariants.test.ts` | 2 | **All 2,278 pairs and 3,000 seeded random mixtures, in both orders**: every element conserved, nothing changes when stirred again, no acid left next to base or carbonate, result independent of the order of adding |
| `tests/unit/bench-reactions.test.ts` | 25 | **Bench state**: adding, pouring, mixing, filtering, titrating (weak acid), boiling down, undo, refusals in both languages |
| `tests/unit/species.test.ts` | 9 | Records of formed species (AgCl, Cu(OH)₂ …) for every product in the pair matrix |
| `tests/unit/experiments.test.ts` | 38 | Seven tutorial seeds; independently pinned outcomes for carbonate gas, generated Ni displacement, and Ca + water; original stoichiometry references; `no-reaction` / `not-modeled` fallback inventory |
| `tests/unit/molar-masses.test.ts` | 68 | Every compound record's molar mass vs the engine's `molarMassValue(formula)` (≤ 0.011 g/mol) |
| `tests/unit/rules-engine.test.ts` | 31 | **Phase-1 rule engine**: salt builder (charge LCM, polyatomic parentheses), pinned results per rule (neutralisation, carbonate→CO₂, precipitation Q>Ksp with exponents, metal+acid/metal+water, single displacement), honest not-modeled/no-reaction fallbacks, curated-priority, and a **pairwise sweep of all 68×67/2 chemical pairs** classified without throwing |
| `tests/unit/coverage-matrix.test.ts` | 2 | **Phase-2 pairwise coverage matrix**: all 2,278 chemical pairs classified under a canonical input (0.01 mol each, 25 °C, 100 mL) and pinned line-by-line to `coverage-matrix.snapshot.tsv` (status, equation, pH, T, precipitate mass, gas moles, not-modeled reason) + byte-level determinism (two builds identical). Regenerate: `UPDATE_MATRIX=1 npx vitest run tests/unit/coverage-matrix.test.ts` |
| `tests/unit/visuals.test.tsx` | 31 | **Phase-3 engine→visual parity**: bubble-count/precipitate-height formulas pinned to engine moles/grams; observation-key → visual coverage for all 11 keys; VesselGlyph + pH-strip render asserts; **the same SimulationResult's precipitate mass / gas moles / pH feed both the analysis numbers and the visuals** |
| `tests/unit/particles.test.tsx` | 6 | Schematic dot scale pins 0.0001→2, 0.001→4, 0.005→10, 0.01→16; product + unreacted rows sorted gas→liquid→aqueous→solid; no-reaction/not-modeled show only input species; bilingual AnalysisView note and pinned data attributes |
| `tests/unit/workflows.test.ts` | 20 | **Phase-4 equipment workflows**: ion parser (polyatomic ions + parentheses), solubility-driven evaporation crystallisation (mass-conserving: 3.413 g NaCl crystals at V = 10 mL), gradual burner heat recompute (ΔT chip parity), funnel filtration (engine precipitate → residue; ambiguous-ion source → honest refusal, zero mutation), titration engine-pH curve + endpoint pinned at 25 mL (pH 2.7 → 7.0), pipette/dropper draw-dispense math (cap-10 clamp), snapshot round-trip incl. the titration log |
| `tests/unit/phase5.test.ts` | 14 | **Phase-5 polish**: oxide/organic palette categories (6 new sourced records: CO₂, CaO, SiO₂, glucose, sucrose, urea → 68 total), honest oxide guard (CO₂+NaOH → not-modeled with bilingual reason; SiO₂+H₂O stays no-reaction), bilingual "why this happened" block for all 8 reaction types (curated vs rule source), engine memo identity/determinism (same input → same object) |
| `tests/unit/chemical-management.test.ts` | 53 | **Chemical selection & management (Phase 3)**: forms offered per chemical and entry checks in both languages, unicode-subscript/tokenised search, derived categories, mode suitability per chemical, quantity→moles conversion (mol/mmol/g/mg/kg), unit guards (non-finite, below absolute zero, uncertainty-as-difference), store validation (∞/1000 M/1e9 g rejected, solubility warning not block), exact merging across units, density-aware mass, pour/filtration/evaporation conservation, clear + restore hygiene, recorded-density completeness |
| `tests/unit/chemistry-engine.phase5.test.ts` | 48 | **Phase-5 centralized chemistry engine** (from `main`): concentration/dilution, solubility + Ksp, titration curves, validated equilibrium paths — honest fallbacks instead of invented numbers; container-derived inputs, determinism |
| `tests/unit/phase6.test.ts` | 26 | **Phase-6 scientific visual feedback** (from `main`): engine-driven visuals, molecular visualization support, experiment history |
| `tests/unit/phase7-audit.test.ts` | 7 | **Phase-7 regressions**: solids added twice, mmol amounts, balance reading, one undo step per drag |
| `tests/unit/phase7-report.test.tsx` | 2 | Report of a session saved without a result by an earlier engine version; unknown report ids |
| `tests/unit/storage.test.ts` | 5 | **IndexedDB round-trips against fake-indexeddb**: save/list/get/overwrite/delete, newest-first ordering, locale persistence, id uniqueness |
| `tests/integration/lab-journey.test.tsx` | 13 | Open-ended workbench journeys: two containers → add → pour → pH 7.00 validated; Zn pinned numbers (0.41 / 36.3 °C / H₂ 0.388 L); honest no-reaction; precipitation 0.1433 g; CO₂ gas; indicator pink at pH 12.99; undo/redo/clear; save→clear→reopen; detail + list-page tutorial Start seed the bench (including the Ca + water rule); challenge quiz feedback; **bench tools** (thermometer reads 25→35 °C, balance weighs, burner heats a target) |
| `tests/integration/lab-workflow.test.tsx` | 22 | The 12-step workflow through the real page and the palette cards for experiments A–C; unsupported and invalid operations; pouring on the bench; messages, temperature entry, saving with the result |
| `tests/integration/chemical-selection.test.tsx` | 8 | **Chemical selection UI**: palette pick preselects and manual dropdown changes stick (snap-back regression), mode options shrink per chemical, chem-info shows formula/density/solubility/hazards, live above-solubility warning at 4 M KNO₃, mg + g entries merge to one exact row with per-substance totals, 100 mM × 0.05 L entry converts exactly, invalid entries refused, two stock concentrations listed separately |
| `tests/integration/views-modes-sweep.test.tsx` | 22 | Crash sweep: analysis provenance for all 7 tutorial seeds; Zn numbers in UI; palette/search/filters; mobile sheet toggles; quick start; save→My Experiments→reopen→report; all 7 calculator tabs; all 7 detail-page Start buttons seed the exact template contents; honest rule-derived and educational-approximation badges |
| `scripts/browser-journeys.mjs` | 33 journeys | Real Chromium against the production build: home, tutorial→workbench (pH 7.00), open workbench flow (**drag** + add + pour → pH 7.00), honest no-reaction, precipitation, undo/redo/clear, save→clear→reopen, periodic (118 cells), calculators, **mobile 390×844 bottom sheets** + pH 1.00, Bangla locale persistence (incl. workbench copy) across reload, **bench tools measure/weigh/heat**, **tablet 768×1024** (no overflow, sheets + pH 1.00), **rule-engine KI+Pb(NO₃)₂ → yellow PbI₂ (validated)**, **Na + HCl → honest not-modeled**,
  **kitchen-sink bench** (acid+base → pH 7.00 in beaker A, carbonate+acid → CO₂ in beaker B, Zn+HCl → H₂ in a test tube — each vessel's analysis isolated), **gradual burner heat + live thermometer/stirrer**, **evaporation crystallisation (6 M NaCl → V = 10 mL + ≈3.41 g crystals)**, **filtration splits both vessels (0.143 g residue stays, filtrate stays clear)**, **titration curve + endpoint pinned at 25 mL**, **dropper draw → dispense (10 mL steps)**, **Phase-5 palette oxide/organic chips filter the list + bilingual why-block names the curated source**, and **Journey 23** starts the carbonate tutorial from its detail page, verifies CO₂ gas phase + 10 schematic dots, and checks the English/Bangla note plus Bangla gas-phase label, **Phase-3 chemical selection** (palette pick → manual change sticks, Zn single-mode, mg/mM/L conversions with totals readout), and **Chemical Explorer category filter + density badges/detail** |

| `scripts/workflow-e2e.mjs` | 13 scenarios × 2 | Real presses at 1366×768 and 390×844: experiments A–C, excess reagent, one beaker + undo, measured pour by tap, unsupported, no reaction, invalid entries, filtering, several reactions, weak-acid titration, mixing a tutorial set-up |
| `scripts/phase7-audit.mjs` | 51 checks | Layout at 6 widths × 9 pages, touch, load time, WCAG A/AA (axe-core), error handling, undo and saving, security headers, printable report |

**Current status: 559/559 vitest tests passing (494 unit + 65 integration; 26 files) · browser journeys 33/33 with zero
console/page/request errors · workflow scenarios 26/26 · audit 51/51.**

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

5. **`element.click()` hides unreachable controls (2026-12-22)** — the journeys press buttons
   with `el.click()`, which also works on a control that is off screen or covered. They stayed
   green while no learner could reach "Add to container" after picking a chemical card.
   `scripts/workflow-e2e.mjs` therefore looks up what is really drawn at the point it presses,
   scrolls like a person, and fails when something is in the way. Use it for every new control.

## Key regression guards (do not weaken)

- Determinism: same input → byte-identical result after stripping `computedAt`.
- Honesty: NaCl+H₂O → `no-reaction` with explanation, never a fabricated result; a combination
  that is known to react but is not covered → `not-modeled`, never `no-reaction`.
- Conservation: `execute-invariants.test.ts` must hold for every rule that is added.
- Validation: negative amounts, model-version mismatch, aqueous > 100 °C → rejected.
- Balancer: coefficients must re-verify against atoms **and** charge.
- Zn+HCl: H₂ volume computed at the **final** temperature (≈0.387 L, not 0.367 L at 25 °C).
- Storage: `put` must pass only the value on keyPath stores; key/value keyPath mismatch rejects.
- CSS: component classes stay inside `@layer components` (utilities must win).
