# Architecture

## Overview

```
┌─────────────────────────────────────────────────────────────────┐
│  Pages (Next.js App Router, client components)                  │
│  /  /lab  /experiments  /periodic-table  /chemicals             │
│  /calculators  /learn  /my-experiments  /about  /report/[id]    │
├─────────────────────────────────────────────────────────────────┤
│  State: zustand LabState (one store, three views)               │
│  i18n: I18nProvider (en source-of-truth, bn partial, fallback)  │
├─────────────────────────────────────────────────────────────────┤
│  Services: storage (IndexedDB + memory fallback), reports       │
├─────────────────────────────────────────────────────────────────┤
│  Engines:                                                       │
│    core/registry.ts      CHEMISTRY_ENGINE + PLANNED_ENGINES      │
│    chemistry/           formula → molar-mass → equation →        │
│                         stoichiometry → ph → gas-laws →          │
│                         simulate (validate + run + provenance)  │
├─────────────────────────────────────────────────────────────────┤
│  Data: elements (118) · compounds (8) · equipment (9) ·         │
│        experiments (4) · reactions (4 curated)                  │
└─────────────────────────────────────────────────────────────────┘
```

## Principles

1. **Engine owns all science.** UI components never compute chemistry. Every number in the
   Laboratory/Molecules/Analysis views comes from a `SimulationResult`. The 2D scene only
   *renders* engine output (bubble/precipitate flags come from `observations`).
2. **Honesty over impressiveness.** `runSimulation` returns `validationStatus:
   "validated" | "educational-approximation" | "not-modeled"`. Unmatched chemical
   combinations produce `not-modeled` + explanatory warnings — the engine never invents
   outcomes. Every result carries `limitations[]` and `modelProvenance`.
3. **Determinism.** Same input + `MODEL_VERSION` → identical result (timestamp stripped).
   Verified by tests.

## One state, three views

`src/state/lab-store.ts` (zustand) holds the entire session:

- `templateId`, `mode` (`guided | free | challenge`), `revision`
- `equipment: BenchEquipment[]` (vessels + contents as `BenchSubstance`)
- `temperatureC`, `totalVolumeMl`
- `view: "laboratory" | "molecular" | "analysis"`
- `result` memoized against `resultRevision` — the engine runs only when `revision` changes,
  never per animation frame.

`buildInput(state)` converts bench contents → `ExperimentInput`. `runExperiment()` calls the
engine and stores the result. All three views read the same `result`, so switching tabs never
recomputes or desynchronizes.

Templates ship `defaultInput` (engine-ready substances validated by the test suite) so
starting an experiment fills the bench with inputs that produce a supported reaction.

## Chemistry engine pipeline

```
input ─► validateInput ─► matchReaction (exact reactant-set match against curated registry)
                              │
              ┌───────────────┴────────────────┐
              ▼                                ▼
        not-modeled                      run per reaction type:
        (warnings +                      · neutralization → phNeutralization + ΔH·ξ
         limitations)                    · precipitation → stoichiometric solid mass
                                         · metal-acid → limiting reagent, H₂ via PV=nRT
                                           at final T, ΔT from enthalpy
                                         · generic → stoichiometry only
                              │
                              ▼
                  SimulationResult { balancedEquation, calculated[] (with
                  derivations), ph, temperatureC, observations, warnings,
                  limitations, modelProvenance, validationStatus }
```

Key engine decisions:

- **Equation balancing**: exact rational Gauss–Jordan elimination over an atom+charge
  matrix, verified by re-counting atoms and charge (`verifyBalance`). Species splitting is
  charge-aware (`splitSpecies`) so `Fe^2+` never loses its charge.
- **pH models** report `method`, `assumptions`, `outOfRange` (25 °C, Kw = 1e-14, activity = 1).
- **Gas solver** requires exactly 3 of P/V/n/T; `R = 0.082057366080960 L·atm/(mol·K)`.
- **Stoichiometry** assumes completion — surfaced in `limitations`.
- **Metal-acid H₂ volume** uses the *final* temperature after ΔT, not the initial one.

## Rendering decisions

- **2D laboratory scene** (SVG): chosen as default because it works on low-end Android,
  needs no WebGL, and is fully accessible (focusable, aria-labeled). Bubbles/precipitate are
  CSS animations gated by `prefers-reduced-motion`.
- **3D molecules**: `@react-three/fiber` loaded via `next/dynamic` (`ssr: false`). WebGL is
  probed at click time; absence falls back to curated 2D diagrams. Geometry is hand-curated
  (conceptual), labeled as such — not a runtime force-field calculation.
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
