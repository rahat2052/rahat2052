# Architecture

## Overview

```
┌─────────────────────────────────────────────────────────────────┐
│  Pages (Next.js App Router, client components)                  │
│  /  /lab  /experiments  /periodic-table  /chemicals             │
│  /calculators  /learn  /my-experiments  /about  /report/[id]    │
├─────────────────────────────────────────────────────────────────┤
│  State: zustand WorkspaceState (open-ended bench) +             │
│         LabState (tutorial quiz only)                           │
│  i18n: I18nProvider (en source-of-truth, bn complete, fallback) │
├─────────────────────────────────────────────────────────────────┤
│  Services: storage (IndexedDB + memory fallback), reports       │
├─────────────────────────────────────────────────────────────────┤
│  Engines:                                                       │
│    core/registry.ts      CHEMISTRY_ENGINE + PLANNED_ENGINES      │
│    chemistry/           formula → molar-mass → equation →        │
│                         stoichiometry → ph → gas-laws →          │
│                         simulate (one reaction) →                │
│                         execute (a container, to the end)        │
├─────────────────────────────────────────────────────────────────┤
│  Data: elements (118) · compounds (68) · equipment (15) ·       │
│        experiments/tutorials (7) · reactions (15 curated)       │
└─────────────────────────────────────────────────────────────────┘
```

## Principles

1. **Engine owns all science.** UI components never compute chemistry. Every number in the
   workbench (pH, temperature, observations, colors, precipitate/gas visuals) comes from a
   `SimulationResult` computed from the container's actual contents (see *Carrying out an
   experiment*). The 2D scene only *renders* engine
   output (bubble/precipitate/color flags come from `observations` / `solutionColor`; particle
   dots use only `products + unreacted` moles and are explicitly schematic).
2. **Honesty over impressiveness.** `runSimulation` returns `validationStatus:
   "validated" | "educational-approximation" | "no-reaction" | "not-modeled"`. Unmatched
   chemical combinations get a **properties-only** result (`no-reaction`) that computes pH /
   indicator color from sourced data and explicitly states no reaction outcome is predicted —
   the engine never invents outcomes. Every result carries `limitations[]` and
   `modelProvenance`.
3. **Determinism.** Same input + `MODEL_VERSION` → identical result (timestamp stripped).
   Verified by tests.

## Open-ended workbench state

`src/state/workspace-store.ts` (zustand) is the single source of truth for the lab:

- `items: LabItem[]` — each with `instanceId`, `equipmentId`, free `x/y` position,
  `contents: LabContent[]` (species, amount, concentration, phase, liquid `volumeMl`),
  `temperatureC`, optional `label`, filtration `residue`, and `run` (the starting point of the
  latest reaction)
- `past` / `future` — snapshot stacks powering **undo/redo** (capped at 50)
- `selectedId` — drives the properties + analysis panels

Actions: `addEquipment`, `removeItem`, `moveItem` (drag; one undo step), `addSubstance`
(solid/solution/liquid with capacity checks), `transfer` (all or a measured part; temperature
from the heat balance), `mix`, `filter`, `deliverTitrant`, `setTemperature` /
`adjustTemperature`, `clearContents`, `clearWorkspace`, `undo`, `redo`, `loadWorkspace`,
`tutorialSeed`, `getSnapshot`. A refused action returns `error` and `errorBn` and changes
nothing.

## Carrying out an experiment

`executeExperiment(contents, temperatureC)` in `src/engines/chemistry/execute.ts` is the only
place where the contents of a container react. The store calls it whenever substances meet
(`addSubstance` with `react`, `transfer`, `mix`, `filter`, `deliverTitrant`) and stores what it
returns:

```
contents ─► engineInputFor ─► runSimulation ── nothing reacts ──► dissolve soluble solids
   ▲                              │ one reaction                        │
   └── reactants out, products ◄──┘                                     ▼
       in, gas released                       { status, result, steps[], final, contents,
                                                temperatureC, gases, dissolved }
```

- `species.ts` describes products that are not on the shelf (`formed:AgCl`, `formed:K2SO4` …)
  from their ions, so they can be stored, weighed, poured and react again.
- `container.ts` holds the arithmetic: merging, splitting, heat balance, dissolving. After a
  reaction one water entry carries the volume and dissolved species are listed by amount.
- `run` keeps only the starting point of the latest reaction; `containerView(item)`
  (`src/state/container-view.ts`) recomputes the report from it. The report keeps growing while
  the same reaction continues (a titration) and starts afresh when the sequence matters, for
  example after gas has escaped.
- `addSubstance` without `react`, tutorial starts and older saved sessions leave reagents
  unmixed. The panel then says so and shows what mixing will do.
- `src/domain/chemical-management.ts` holds units, the forms a chemical can be added in, the
  checks on entries and the merging of equal substances; the store, the form and the engine
  share it.

`src/state/lab-store.ts` (legacy template session) now only carries **tutorial quiz**
state (`quizAnswers`, `startFromTemplate` for mode/quiz wiring); Experiment Library
"Start" seeds the workspace store with the template's equipment + `defaultInput`
contents and navigates to `/lab`.

## Chemistry engine pipeline

```
input ─► validateInput ─► matchReaction (SUBSET match: all reaction reactants present;
                              │              acid + base first, then most specific;
                              │              Q > Ksp and a liquid medium required)
                              │              else the rule engine (rules/generate.ts)
              ┌───────────────┴────────────────┐
              ▼                                ▼
        properties-only                   run per reaction type:
        (no rule applies:                 · neutralization/gas-evolution →
         pH from sourced acid/base,          remaining-composition pH + ΔH·ξ (where
         indicator color, intrinsic          sourced), gas via PV=nRT at solution T
         tint; validationStatus            · precipitation → Q vs Ksp per reaction
         "no-reaction", or "not-modeled"     record → stoichiometric solid mass
         when a reaction is known)        · metal-acid → limiting reagent, H₂ via PV=nRT
                                             at final T, ΔT from enthalpy
                                           · single-displacement → stoichiometry, pH
                                             of the salts left (no heat claimed)
                              │
                              ▼
                  SimulationResult { balancedEquation, calculated[] (with
                  derivations), ph, temperatureC, solutionColor, observations,
                  warnings, limitations, modelProvenance, validationStatus }
```

Key engine decisions:

- **Equation balancing**: exact rational Gauss–Jordan elimination over an atom+charge
  matrix, verified by re-counting atoms and charge (`verifyBalance`). Species splitting is
  charge-aware (`splitSpecies`) so `Fe^2+` never loses its charge.
- **Observations** are reported only when the amounts produce them: a precipitate above Ksp, gas
  that formed, a solid that is really used up, a rise of at least 0.05 °C.
- **pH** uses everything that is dissolved, spectators included. Models report `method`, `assumptions`, `outOfRange` (25 °C, Kw = 1e-14, activity = 1).
- **Gas solver** requires exactly 3 of P/V/n/T; `R = 0.082057366080960 L·atm/(mol·K)`.
- **Stoichiometry** assumes completion — surfaced in `limitations`.
- **Metal-acid H₂ volume** uses the *final* temperature after ΔT, not the initial one.

## Rendering decisions

- **2D only**: the workbench is pure SVG/CSS — no WebGL, no 3D. It works on low-end
  Android and is fully accessible (focusable, aria-labeled). Gas bubbles / stirring are
  CSS animations gated by `prefers-reduced-motion`. (The former 3D molecular viewer and
  `three` dependencies were removed in the open-ended redesign.)
- **Print/report**: `/report/[id]` renders a white report sheet; `@media print` rules in
  `globals.css` hide chrome. PDF export uses the browser's own Save-as-PDF (no paid service).

## Persistence

`src/services/storage.ts` — IndexedDB (`uvslab`, stores `saved-experiments`, `preferences`)
with an automatic in-memory fallback (private-mode browsers, tests). **No data leaves the
device**; there is no backend in this release.

## i18n

`src/i18n/I18nProvider.tsx` — `en` dictionary is the source of truth (`TranslationKey =
keyof typeof en`); `bn` is partial and falls back per key. Locale persists via storage
preferences. Template strings carry `*Bn` fields chosen by locale at render time.

## Extension points (Physics / Biology)

`src/engines/core/registry.ts` declares `PLANNED_ENGINES` with `status: "planned"`. The UI
renders "coming later" badges from this registry — no physics/biology number is ever
fabricated. A future engine implements the `RunnableEngine` interface and registers itself;
the store and views already accept any `SimulationResult`.
