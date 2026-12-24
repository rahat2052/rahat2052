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
│    bench/               contents → limits → operations → react   │
│                         (pouring, mixing, heating; reactions)    │
├─────────────────────────────────────────────────────────────────┤
│  Data: elements (118) · compounds (68) · equipment (15) ·       │
│        experiments/tutorials (7) · reactions (15 curated)       │
└─────────────────────────────────────────────────────────────────┘
```

## Principles

1. **Engines own all science.** UI components never compute chemistry or decide whether an
   operation is possible. The bench engine moves matter and heat; the chemistry engine reads
   the resulting contents. Every number in the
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
  `contents: LabContent[]` (compound, amount, concentration, phase, liquid `volumeMl`;
  one entry per compound and phase), `temperatureC`, `mixed` (stirred since the last
  addition), optional `label`, and `run` (the starting point of the latest reaction)
- `past` / `future` — snapshot stacks powering **undo/redo** (capped at 50). One drag, or one
  session with the burner left on, is one step
- `log: OperationRecord[]` — the lab notebook: every operation that led to the present bench
  (capped at 200). It is part of the snapshot, so undo, redo and saving include it
- `selectedId` — drives the properties + analysis panels; survives undo/redo

**Operations are data.** Everything done to matter is a `LabOperation` value passed to
`operate(op)`:

```
operate(op) ─► performAndReact({ items, titration }, op)     (pure, engines/bench)
                 ├─ performOperation: moves matter and heat, or refuses
                 │    refused → { ok: false, error, errorBn }  nothing changes
                 ├─ ChemistryEngine.execute: what has come together reacts
                 └─ applied → commit() for undo → new items + one notebook line
repeatOperation(n?) ─► operate(log[n].op)                    same value, same rules
```

`addSubstance`, `transfer`, `adjustTemperature`, `filter` and `deliverTitrant` are shorthands
for `operate`. Bench management: `addEquipment`, `removeItem`, `moveItem` (drag), `setLabel`,
`clearWorkspace`, `undo`, `redo`, `loadWorkspace`, `tutorialSeed`, `getSnapshot`. The operations,
their limits and the model behind them are described in [LAB_OPERATIONS.md](LAB_OPERATIONS.md).

## Carrying out an experiment

`executeExperiment(contents, temperatureC)` in `src/engines/chemistry/execute.ts` is the only
place where the contents of a container react. `performAndReact` (`engines/bench/react.ts`) calls it
after every operation that brings substances together (add, pour, combine, stir, filter, deliver)
and puts what it returns into the container:

```
contents ─► engineInputFor ─► runSimulation ── nothing reacts ──► soluble leftovers dissolve
   ▲                              │ one reaction                        │
   └── reactants out, products ◄──┘                                     ▼
       in, gas released                       { status, result, steps[], final, contents,
                                                temperatureC, gases }
```

- `species.ts` describes products that are not on the shelf (`formed:AgCl`, `formed:K2SO4` …)
  from their ions, so they can be stored, weighed, poured and react again.
- The arithmetic (merging, splitting, heat balance, dissolving) is `engines/bench/contents.ts`.
  After a reaction one water entry carries the volume and dissolved species are listed by amount.
- `run` keeps only the starting point of the latest reaction; `containerView(item)`
  (`src/state/container-view.ts`) recomputes the report from it. The report keeps growing while
  the same reaction continues (a titration) and starts afresh when the sequence matters, for
  example after gas has escaped.
- Tutorial starts and benches saved before reactions were carried out hold reagents that have not
  reacted yet. The panel then says so and shows what stirring will do.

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
