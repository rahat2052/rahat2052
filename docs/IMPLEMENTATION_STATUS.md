# Implementation Status

_Last updated: 2026-12-18 · branch `arena/0a31eb73-rahat2052`_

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
  per-reaction-type physics, `graphSeries`, `modelProvenance`, `MODEL_VERSION = chem-sim/1.0.0`.

### Registry (`src/engines/core/registry.ts`)
- `CHEMISTRY_ENGINE` (RunnableEngine) + `PLANNED_ENGINES` (physics, biology — `status: "planned"`).

### Datasets (`src/data/`)
- `elements.ts` — 118 elements (Z 1–118), generated from Bowserinator
  Periodic-Table-JSON (CC BY-SA 3.0); `ELEMENTS`, `ELEMENT_BY_SYMBOL`, `ELEMENT_BY_Z`, `NAME_BN`.
- `compounds.ts` — 8 records with GHS-style pictograms, hazard statements, incompatibilities,
  solubility, sources, `searchCompounds()`.
- `equipment.ts` — 9 items with capacities/ranges and accessibility labels.
- `experiments.ts` — 4 templates with steps (en/bn), observations, quiz (en/bn), safety,
  model limitations, sources, and engine-validated `defaultInput` + `defaultTotalVolumeMl`.
- `reactions.ts` — 4 curated reactions with enthalpies, conditions, observations,
  limitations, safety, `validated: true`, `virtualOnly: true`.

### Services / state / i18n
- `services/storage.ts` — IndexedDB (db `uvslab`) with in-memory fallback; saved-experiment
  CRUD, preferences (locale), `newId()`.
- `services/reports.ts` — builds `LabReport` sections + `SavedExperiment` records from engine
  results (no new physics).
- `state/lab-store.ts` — zustand store: bench equipment/contents, view/mode, memoized
  `result` by `revision`, log, quiz answers, template start (fills validated starter inputs),
  session restore, substance amount editing, `buildInput`, `runExperiment`, `getResultIfFresh`.
- `i18n/I18nProvider.tsx` — typed `en` dictionary (source of truth), partial `bn`,
  per-key fallback, locale persistence.

### UI
- Root layout: nav (Home, Virtual Lab, Experiment Library, Periodic Table, Chemical Explorer,
  Calculators, Learning, My Experiments, About), skip-link, EN/বাংলা switch, footer with
  Physics/Biology "coming later".
- `/lab` — 3 views on one store: Laboratory (SVG bench w/ liquid levels, bubbles,
  precipitate, thermometer), Molecules (curated 2D diagrams + on-demand R3F 3D with WebGL
  fallback), Analysis (equations, quantities + derivations, pH, T, warnings, limitations,
  provenance, graph). Guided/Free/Challenge modes, challenge quiz with per-question feedback,
  experiment log, save + report actions.
- Pages: home (hero, how-it-works, disciplines, safety), experiment library + detail
  (objective, chemicals, equipment, steps, observations, explanation, safety, quiz, sources,
  start button), periodic table (32-col inline-f-block grid, search, category filter, detail
  panel, "—" for missing values), chemical explorer (search, safety, computed molar mass,
  sources, experiment links), 7 calculators (all engine-delegated), learning center (concept
  notes, verified worked examples, glossary), my experiments (open/report/delete), about,
  `/report/[id]` printable virtual report.
- `globals.css` — dark scientific design tokens, utilities, reduced-motion gating, full
  `@media print` report theme.

### Quality gates (all verified)
- `npm run typecheck` → clean
- `npm run lint` → 0 errors, 0 warnings
- `npm test` → **106/106** across 5 files
- `npm run build` → succeeds (14 routes: 12 static + 2 partial-prerender)
- HTTP smoke: all 11 routes return 200 with expected content (118 unique element cells, etc.)
- Browser journeys (`npm run test:browser`): 11/11 real-Chromium journeys green,
  zero console/page/request errors — includes save→My Experiments→reopen and
  Bangla locale persistence (see docs/TESTING.md incident log for the two
  browser-only bugs these caught).

### Deployment & release (M12–M13)
- Vercel project `universal-virtual-science-lab` (hobby) linked to this repo;
  production alias **https://universal-virtual-science-lab.vercel.app** built from this
  branch and verified live route-by-route (home, lab, periodic table, experiment detail,
  calculators) — Zn wording fix confirmed on the live page.
- PR #3 (`arena/0a31eb73-rahat2052` → `main`) **merged**; `main` tree identical to this
  branch. GitHub Pages (`main` root) serves the README as a project landing page.

## Deferred (documented, not blocking MVP)
- Physics/Biology engines (registry + UI stubs only, by design).
- Full Bangla coverage of dynamic engine strings.
- ~~Browser E2E~~ — shipped: `scripts/browser-journeys.mjs` runs 11 journeys in real Chromium (npm-bundled).
- Kinetics, equilibrium, non-ideal activity models (stated in `limitations`).
