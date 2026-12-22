# Phase 5 Checkpoint — Centralized Deterministic Chemistry Engine

- **Branch:** arena/089a395b-rahat2052
- **Base:** 5d538d43ff2d228f043117cca2b912050e143af6 (main)
- **Date:** 2026-12-22
- **Engine:** chem-sim/1.0.0
- **Status:** ✅ Save checkpoint and stop after testing

## What was built

### 1. Centralized deterministic chemistry simulation engine
- **Single entry point:** `src/engines/chemistry/chemistry-engine.ts` (`ChemistryEngine` facade)
- **Versioned & deterministic:** same input + `chem-sim/1.0.0` → byte-identical result (`computedAt` stripped)
- **Reads actual container contents:** `simulateFromContainer(item)` → `buildWorkspaceInput(item)` → engine; `simulateFromContainers(items)` for whole bench. No hardcoded experiment scripts.
- **Registry integration:** `src/engines/core/registry.ts` now exposes all Phase 5 model ids via `CHEMISTRY_ENGINE` descriptor.

### 2. Structured validated reaction database
- **File:** `src/engines/chemistry/reaction-database.ts`
- **Content:** 15 curated reactions (validated vs educational-approximation) + 68 compounds + 18 Ksp entries + hydrolysis + activity series, all with sources (`s1`–`s5`) and limitations.
- **Honesty:** `isSupportedPair()` returns `{supported, reason, validated}`; DB stats via `describeDatabase()`.

### 3. Supported models (all validated, deterministic)
| Model | File | Key export | Validation |
|---|---|---|---|
| Chemical reaction detection | `chemistry-engine.ts` / `reaction-database.ts` | `detectReaction()` / `isSupportedPair()` | curated + rule families |
| Balanced chemical equations | `equation.ts` | `balanceEquation()` | exact rational Gauss–Jordan, charge-aware |
| Stoichiometry | `stoichiometry.ts` | `limitingReagent()` | ξ, product moles, unreacted |
| Limiting reagents | `stoichiometry.ts` | `limitingReagent()` | different ratios tested |
| Concentration | `concentration.ts` | `calculateConcentration()` | M = n/V, honest fallback |
| Dilution | `concentration.ts` | `calculateDilution()` | C1V1=C2V2, C1·V1 conserved |
| Acid-base reactions | `rules/generate.ts` | neutralization rule | charge-LCM salt builder |
| pH | `ph.ts` / `simulate.ts` | `phStrongAcid/WeakAcid/Neutralization` | 25°C, Kw=1e-14, activity=1 |
| Precipitation | `rules/data.ts` + `solubility.ts` | `evaluateKsp()` | Q>Ksp with exponents |
| Solubility | `solubility.ts` | `evaluateSolubility()` | g/100g sourced, honest “not sourced” fallback |
| Gas formation | `gas-laws.ts` | `solveIdealGasLaw()` | PV=nRT at final T, 1 atm |
| Titration | `titration.ts` | `buildTitrationCurve()` | engine pH per delivery, steepest ΔpH/ΔV |
| Equilibrium (validated only) | `equilibrium.ts` | `evaluateEquilibrium()` | weak acid/base, hydrolysis, Ksp; buffers → honest not-modeled |

All models carry `limitations[]`, `assumptions[]`, `method` strings and never invent products or numbers.

### 4. Supporting modules
- `src/engines/chemistry/concentration.ts` — molarity & dilution with honest fallback
- `src/engines/chemistry/solubility.ts` — solubility g/100g + Ksp/Q
- `src/engines/chemistry/titration.ts` — deterministic curve + endpoint (first max ΔpH/ΔV)
- `src/engines/chemistry/equilibrium.ts` — validated weak-acid/base, hydrolysis, Ksp, neutralisation; buffers honestly not-modeled
- `src/engines/chemistry/index.ts` — barrel re-export

### 5. Integration with existing laboratory operations
- `src/state/workspace-store.ts` → `enginePh()` now uses `ChemistryEngine.simulateFromContainer(item)`; filtration uses centralized engine.
- `src/app/lab/page.tsx` → `analyses = ChemistryEngine.simulateFromContainers(items)` (reads every container’s live state)
- Per-container `buildWorkspaceInput(item)` remains the single bridge; calculators delegate to same engine modules.

### 6. Automated scientific calculation tests
- **New file:** `tests/unit/chemistry-engine.phase5.test.ts` — 48 tests
  - Different reagent ratios + limiting reagent cases for HCl/NaOH, H2SO4/NaOH, Zn/HCl, AgNO3/NaCl, carbonate/acid
  - Concentration/dilution determinism
  - pH strong/weak/hydrolysis, precipitation Q>Ksp, solubility honest fallback, gas volumes at final T, titration endpoint ~25 mL, equilibrium validated vs buffer not-modeled
  - Container-content integration: same chemicals different amounts → different results; determinism stripped check; no invented products
- **Full suite:** 364/364 vitest (16 files, 48 new) + existing 316
- **Quality gates:** `tsc --noEmit` 0, `npm run build` 14 routes OK

## Honesty guarantees
- Unsupported combos → `validationStatus: "not-modeled"` or `"no-reaction"` with bilingual `reason`/`reasonBn`; `products: []`, `balancedEquation: undefined`
- Oxide guard (56 matrix pairs), alkali-metal guard (57), oxidising-acid guard (9) — all explicit
- No AI-invented products or numbers — every product string via ion charges + balancer; every number via sourced Ka/Kb/Ksp/ΔH/R

## How to verify
```bash
npm install
npx tsc --noEmit
npx vitest run
npx vitest run tests/unit/chemistry-engine.phase5.test.ts
npm run build
```

## Next
- Save checkpoint (this file) and stop after testing per brief.
- No further phases executed; branch ready for PR.
