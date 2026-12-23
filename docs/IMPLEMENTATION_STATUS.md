# Implementation Status

_Last updated: 2026-12-22 · branch `arena/f485e2d6-rahat2052` (laboratory operations, merged with chemical selection, the Phase-5 engine, the Phase-6 visuals, the redesigned lab page and the Phase-7 audit)_

## Done

### Chemistry engine (`src/engines/chemistry/`)
- `formula.ts` — formula parser: nested parentheses, hydrates (`·H2O`), caret charges
  (`Fe^3+`, `SO4^2-`), bare signs after letter/paren (`Na+`, `Cl-`), strict validation.
- `molar-mass.ts` — molar mass from parsed composition; `MolarMassError` for bad input.
- `equation.ts` — equation parsing with phases (`(s)/(l)/(g)/(aq)`), charge-aware
  `splitSpecies()`, exact rational Gauss–Jordan balancer + `verifyBalance`, phase-aware
  `renderEquation()`.
- `stoichiometry.ts` — mass↔mol↔particles, molarity, dilution (C1V1=C2V2), limiting reagent
  with extent ξ / product moles / unreacted, theoretical yield.
- `ph.ts` — strong acid/base, weak acid (Ka), neutralization; each returns method,
  assumptions, `outOfRange`; 25 °C, Kw = 1e-14, activity = 1.
- `gas-laws.ts` — ideal gas solver (exactly 3 of P/V/n/T), unit conversion, STP helpers.
- `simulate.ts` — `validateInput`, `runSimulation`, curated-registry matching,
  per-reaction-type physics, `graphSeries`, `modelProvenance`, `MODEL_VERSION = chem-sim/1.1.0`.

### Bench engine (`src/engines/bench/`)
- `contents.ts` — mass, volume, merging, splitting, mixing temperature, dissolving to the
  recorded solubility, evaporation. `limits.ts` — forms each chemical comes in, strongest
  solutions, what each vessel supports, temperature range, scale readings. Unit conversion and
  the solubility warning are in `src/domain/chemical-management.ts`, shared with the add form
  and the chemistry engine.
- `restore.ts` — opens a saved bench: drops what cannot be read, keeps the rest within the
  bench's limits. `placement.ts` — puts a new item where nothing stands yet.
- `operations.ts` — `performOperation`: add, transfer, combine, stir, measure, heat/cool, set
  temperature, filter, deliver, empty. Pure; refusals change nothing. `describe.ts` — bilingual
  result and notebook text plus the list of model assumptions shown in the app.
- Reference: [LAB_OPERATIONS.md](LAB_OPERATIONS.md).

### Registry (`src/engines/core/registry.ts`)
- `CHEMISTRY_ENGINE` (RunnableEngine) + `PLANNED_ENGINES` (physics, biology — `status: "planned"`).

### Datasets (`src/data/`)
- `elements.ts` — 118 elements (Z 1–118), generated from Bowserinator
  Periodic-Table-JSON (CC BY-SA 3.0); `ELEMENTS`, `ELEMENT_BY_SYMBOL`, `ELEMENT_BY_Z`, `NAME_BN`.
- `compounds.ts` — **68 records** (acids, bases, salts, metals, indicators with pH
  transitions, solvents, reaction-product salts) with GHS-style pictograms, hazard
  statements, incompatibilities, solubility, densities, Ka/Kb hydrolysis data, sources,
  `searchCompounds()`; every molar mass cross-checked against the engine (68/68 tests).
- `equipment.ts` — **15 items** (9 liquid-capable containers + 6 tools) with capacities,
  graduation steps, categories, descriptions and safe-use instructions.
- `experiments.ts` — **7 guided seeds across 6 modeled reaction families** with English/Bangla
  steps, quizzes, safety, model limits, sources, and engine-pinned starter inputs. The added
  seeds cover carbonate gas, rule-generated Ni + CuSO₄ single displacement, and rule-generated
  Ca + water; status distinctions (validated vs educational approximation vs rule-derived) stay visible.
- `reactions.ts` — **15 curated reactions** with enthalpies (where sourced), conditions,
  observations, limitations, safety, Ksp precipitate models, gas-product formulas,
  `virtualOnly: true`; subset matching (`findReactionsForReactants`) — spectators in a
  container do not block a registered reaction.

### Services / state / i18n
- `services/storage.ts` — IndexedDB (db `uvslab`) with in-memory fallback; saved-experiment
  CRUD, preferences (locale), `newId()`.
- `services/reports.ts` — builds `LabReport` sections + `SavedExperiment` records from engine
  results (no new physics).
- `state/workspace-store.ts` — **the open-ended workbench store**: items, selection, undo/redo
  snapshots, titration log, lab notebook, save/load. `operate()` applies one operation through
  the bench engine; `repeatOperation()` replays a notebook line. `buildWorkspaceInput()`
  (`engines/bench/engine-input.ts`) is the single bridge to the chemistry engine. Shared tutorial seeding lives in
  `state/tutorial-seed.ts` and populates actual starter contents for both Start entry points.
- `state/lab-store.ts` — legacy template session, now only used for **tutorial quiz**
  state (`quizAnswers`, mode wiring); Experiment Library "Start" seeds the workspace.
- `i18n/I18nProvider.tsx` — typed `en` dictionary (source of truth), complete `bn`
  (178/178 keys), per-key fallback, locale persistence; workbench strings are inline
  bilingual via `useI18n().locale`.

### UI
- Root layout: nav (Home, Virtual Lab, Experiment Library, Periodic Table, Chemical Explorer,
  Calculators, Learning, My Experiments, About), skip-link, EN/বাংলা switch, footer with
  Physics/Biology "coming later".
- `/lab` — **ONE open-ended 2D workbench** (redesign centerpiece): left palette
  (Equipment tabs + searchable chemical inventory with category filters), central
  bench with absolutely positioned **draggable** items (`LabBench` + `VesselGlyph`
  for all 15 items: liquid fill, tint, precipitate layer, gas bubbles, temperature
  badge, scale marks at their true height), right properties panel (state chips, contents
  with present strength, add form limited to what exists, pour/combine, stir/measure,
  temperature, result line with repeat, empty/remove), **lab notebook** (every operation,
  repeat any, model assumptions), bottom analysis panel (live
  volume/T/pH/color/status chips + full engine analysis). Mobile: collapsible bottom
  sheets (Equipment & chemicals / Properties / Analysis) + touch-friendly controls.
  Toolbar: undo, redo, clear/quick-start, save (name dialog), open (list dialog).
- Removed in the redesign: 3-view template UI, `MolecularView`, `MoleculeScene3D`,
  `LaboratoryScene`, and the `three` / `@react-three/*` dependencies (2D only).
- Pages: home (hero, how-it-works, disciplines, safety), experiment library + detail
  (objective, chemicals, equipment, steps, observations, explanation, safety, quiz, sources,
  start button), periodic table (32-col inline-f-block grid, search, category filter, detail
  panel, "—" for missing values), chemical explorer (search, safety, computed molar mass,
  sources, experiment links), 7 calculators (all engine-delegated), learning center (concept
  notes, verified worked examples, glossary), my experiments (open/report/delete), about,
  `/report/[id]` printable virtual report.
- `globals.css` — dark scientific design tokens, utilities, reduced-motion gating, full
  `@media print` report theme.
- **Phase-4 equipment workflows (UI)**: `TitrationCurve.tsx` (engine-pH curve + endpoint
  marker in the Analysis panel), PropertiesPanel heat-on/off burner control (gradual
  +1 °C/0.4 s with live status), funnel filtration selects (source → receiver, residue
  status), burette titration section (▸1/▸5 mL delivers + reset), `residue (filtered)`
  rows in Contents, and `SolidPieces`/`vessel-solids` bench visuals for crystallisation
  and filtered residues.
- **Phase-5 polish (UI/i18n/perf)**: palette category chips **oxide** (CO₂, CaO,
  SiO₂) and **organic** (glucose, sucrose, urea) with card badges + phase words
  translated; bilingual "Why this happened" block in the analysis (all 8
  reaction types, curated-list vs rule-engine source); honest **oxide guard**
  in `notModeledReason` (oxide × water/acid/base/oxide → not-modeled with a
  bilingual reason, SiO₂ + water stays no-reaction); `runSimulationCached`
  content-addressed memo (drag/position changes no longer re-run chemistry);
  bundle **1.2 MB raw / ~0.3 MB gzipped JS**.

### Phase-6 tutorial + particle follow-up
- `visualization/particles.ts` + AnalysisView mini-view: deterministic 2–16 schematic dots from
  only `SimulationResult.products + unreacted`, sorted gas → liquid → aqueous → solid; the
  bilingual note says the dots are scaled engine moles, not a literal count.
- Engine result phases now preserve matched reaction/input phase metadata; no-reaction and
  not-modeled paths return their actual inputs as `unreacted` rows and never fabricate products.
- Shared `seedWorkspaceFromTemplate()` powers both detail-page and list-page Start; all seven
  seeds immediately compute from the open bench's contents.
- Journey 23 checks the carbonate tutorial's CO₂ row (gas phase, 10 dots) and the note in
  English and Bangla; Ni displacement is generated by `rule-disp-ni-cuso4`, with its
  educational-approximation status retained.

### Phase-6 visual feedback (scientific results → 2D visuals)
- **`components/lab/ReactionEquation.tsx`** — enhanced balanced equation display with phase
  labels `(s)/(l)/(g)/(aq)` color-coded by phase, reaction-type badge, validation status, and
  model provenance (e.g. `chemistry · chem-sim/1.1.0`). Raw equation accessible via sr-only span.
- **`components/lab/MolecularViz.tsx`** — SVG molecular visualization for 12 small molecules
  (H₂O, CO₂, NH₃, HCl, NaCl, H₂, O₂, N₂, CH₄, SO₂, H₂SO₄). CPK-inspired element colors,
  bond-order rendering (single/double/triple). Only formulas with known structures are shown;
  everything else gets an honest "not available" note. `hasMolecularViz()` and
  `supportedMolecules()` exported for programmatic checks.
- **`components/lab/ObservationPanel.tsx`** — dedicated observation panel with SVG icons for
  each observation type (thermometer for temperature, beaker for precipitate, bubbles for gas,
  palette for color change, etc.). All descriptions bilingual (EN/BN), all quantitative
  parameters from the engine's observation `params` (precipitate mass/moles, gas moles, etc.).
- **`components/lab/ExperimentResultPanel.tsx`** — comprehensive result display combining
  equation, why-block, key quantities (pH, temperature, limiting reagent), molecular
  visualization (only for supported formulas), observations, products/unreacted, calculated
  quantities, warnings, and limitations. Every piece of data from `SimulationResult`.
- **`components/lab/ExperimentHistory.tsx`** — session experiment history tracking. Each
  engine result is recorded as a `HistoryEntry` with container id, label, timestamp, result,
  and auto-generated summary. History panel shows entries in reverse-chronological order with
  status badges (✓/~/∅/?) and jump-to-container navigation. `createHistoryEntry()` factory.
- **`components/lab/visuals.ts` enhanced** — Phase-6 additions: `phToColor()` maps engine pH
  to universal-indicator hex colors (red → green → purple), `computeReactionGlow()` derives
  a 0–1 intensity from engine exothermic ΔT + gas moles + precipitate mass,
  `computeSolutionOpacity()` maps engine molarity to fill opacity. New `VesselVisual` fields:
  `phValue`, `phStripColor`, `reactionGlow`, `status`, `reactionType`, `balancedEquation`,
  `engineTempC`.
- **`VesselGlyph.tsx` enhanced** — new `PhStripBadge` (engine pH color bar on vessel),
  `ReactionGlow` (soft aura from engine reaction intensity), props for `phStripColor` and
  `reactionGlow`.
- **`AnalysisPanel.tsx` redesigned** — tabbed interface (Overview / Analysis / History). Live
  readings strip unchanged at top. Overview tab shows `ExperimentResultPanel`; Analysis tab
  shows the detailed `AnalysisView`; History tab shows `ExperimentHistory` with
  jump-to-container.
- **`lab/page.tsx` enhanced** — session history tracking via `useRef` dedup set and
  `useEffect` that records every new engine result (skipping not-modeled without equation).
  History entries and `onSelectContainer` callback passed to `AnalysisPanel`.
- **26 new tests** (`tests/unit/phase6.test.ts`): bubbleCount/precipitateHeightPx bounds,
  phToColor gradient, precipitate color map, deriveVisuals engine-driven checks (empty beaker,
  no-reaction, precipitation, gas evolution, neutralization pH, exothermic glow, not-modeled),
  molecular visualization support matrix, experiment history creation/summary, visual integrity
  cross-checks (gas/precipitate only when engine supports).
- **Quality gates**: `tsc --noEmit` clean, `eslint` 0 errors/0 warnings, 342/342 Vitest tests
  pass (316 existing + 26 new), production build succeeds (14 routes).

### Working laboratory (2026-12-22)
- `executeExperiment` carries out reactions in the container; adding, pouring, mixing, filtering
  and titrating all use it. Root causes, changes and limitations: `PROJECT_PROGRESS.md`.
- Side panels scroll inside themselves on desktop and are closable sheets on phones.

### Quality gates (all verified)
- `npm run typecheck` → clean
- `npm run lint` → 0 errors, 0 warnings
- `npx vitest run` → **NNT/NNT** across NNF files (NNU unit + NNI integration)
- `npm run test:workflow` → 26/26 scenarios with real clicks and taps
- `npm run build` → succeeds (14 routes: 12 static + 2 partial-prerender)
- HTTP smoke: all 11 routes return 200 with expected content (118 unique element cells, etc.)
- Quality audit (`node scripts/phase7-audit.mjs`): 51/51 checks (responsive, touch, performance,
  WCAG A/AA, errors, data consistency, security headers, report)
- Browser journeys (`npm run test:browser`): 41/41 real-Chromium journeys green,
  zero console/page/request errors — includes a real **mouse drag** of bench equipment,
  the full place→add→pour→pH 7.00 workflow, honest no-reaction/precipitation checks,
  rule-engine precipitation (KI + Pb(NO₃)₂ → yellow PbI₂) and Na + HCl not-modeled,
  plus the **kitchen-sink bench** (three vessels, three reactions, isolated analyses),
  save→clear→reopen, mobile 390×844 + tablet 768×1024 bottom sheets, bench tools
  (thermometer/balance/burner), plus the Phase-4 workflow journeys (gradual burner
  heat + stir, evaporation crystallisation, filtration residue split, titration curve
  endpoint, dropper draw→dispense), Phase-5 palette oxide/organic chips +
  bilingual why-block, particle-view engine phases/dot counts in EN+BN, Bangla locale persistence,
  and the Phase-3 chemical-management journeys (palette pick → dropdown change sticks, mode
  suitability, mg/mM/L unit conversions, Explorer category filter + recorded densities)
  (see docs/TESTING.md incident log).

### Deployment & release
- Phase-5 baseline merged as PR #14 (`d56f069`) to `main`; base commit is
  `9e2b37e3cdb9479714027e0054644f27dca69acd`. The production Vercel deployment
  `dpl_9uGLatAJ37agtZzAfearh7169UBE` reached READY and was promoted at
  `https://universal-virtual-science-lab.vercel.app`.
- This Phase-6 follow-up is on branch `arena/83eb8ca8-rahat2052`; typecheck, lint,
  316 Vitest tests, production build, and all 23 browser journeys were verified. PR #15
  carries the follow-up, and the canonical Next.js Vercel preview built successfully.
  The Next.js Vercel project deploys production from `main`; a separate legacy Vite
  project remains paused and its preview check is blocked by that project status.

## Next: reaction phase (not started)
- Apply reaction products to a container's contents. Until then contents list what was put in,
  and filtering a precipitate does not record the by-product salt (see LAB_OPERATIONS.md).
- Undissolved solids are still read by the chemistry engine as if dissolved.

## Deferred (documented, not blocking MVP)
- Physics/Biology engines (registry + UI stubs only, by design).
- Full Bangla coverage of dynamic engine strings.
- Kinetics, equilibrium, non-ideal activity models (stated in `limitations`).
