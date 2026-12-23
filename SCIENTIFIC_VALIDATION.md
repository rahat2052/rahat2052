# SCIENTIFIC VALIDATION — UVSL Chemistry Engine

**Model version:** `chem-sim/1.1.0` (exported as `MODEL_VERSION` from
`src/engines/chemistry/simulate.ts`, embedded in every stored result as
`modelProvenance.modelVersion` and displayed in the lab toolbar and reports).
**Audit date:** 2026-12-22 (Phase 7).

## 1. Design principles

- **Deterministic, never guessed.** Every displayed number (pH, moles,
  volumes, masses, temperatures, observations) is computed from actual
  container contents by the engine — no random or hard-coded results.
- **Honest statuses.** Outcomes carry a `validationStatus`:
  - `validated` — the combination matches a curated, reviewed reaction.
  - `educational-approximation` — a modelled outcome outside the curated set.
  - `no-reaction` / not-modeled paths — reported as such; the UI never
    pretends an unsupported process happened.
- **Unit- and phase-aware input.** `validateInput` accepts only supported
  units (`mol`, `mmol`, `g`, `mg`, `M`) and known phases, and rejects anything
  else with an explicit validation error (Phase-7 hardening: previously
  unsupported input could throw).

## 2. Curated datasets (verified counts)

| Dataset | Count | Source file |
|---|---|---|
| Elements (Z = 1–118, en/bn names, category, properties) | **118** | `src/data/elements.ts` |
| Compounds (formula, molar mass, phase, hazards, GHS) | **68** | `src/data/compounds.ts` |
| Equipment | **15** | `src/data/equipment.ts` |
| Guided experiments (6 reaction families) | **7** | `src/data/experiments.ts` |
| Curated reactions | **15** | `src/data/reactions.ts` |

## 3. Reaction execution & scientific outcomes (verified in Phase 7)

End-to-end assertion (audit S1): 50 mL of 0.1 M HCl + 50 mL of 0.1 M NaOH in
Beaker B, stirred to homogeneity:

- Balanced equation rendered: **HCl + NaOH → NaCl + H₂O**
- pH outcome: **7.00** (neutralisation of equal molar strong acid/base)
- Status: **`validated`** (curated reaction)
- Stored report shows equation + pH + `chem-sim/1.1.0` provenance; report is
  **not** hollow ("No result stored" absent).

Additional verified reaction paths (browser journeys): precipitation rule
engine (AgNO₃ + NaCl → AgCl; BaCl₂ + H₂SO₄ → BaSO₄), carbonate seed
particles (Na₂CO₃ + HCl → CO₂), burner-driven evaporation/crystallisation
(NaCl), filtration residue, titration pH curve with delivered-mL points, and
honest "no reaction modeled" for unsupported combinations (e.g. alkali metal +
water outside the curated set).

## 4. Conservation & numeric integrity (verified in Phase 7)

| Check | Result | Evidence |
|---|---|---|
| Volume conservation across transfer (A 50 → 0 mL, B 50 → 100 mL) | ✅ exact | audit S1.6 |
| Mole conservation when poured together (0.005 mol HCl + 0.005 mol NaOH → 0.005 mol NaCl in B) | ✅ exact | audit S1.6b |
| Every element conserved over all 2,278 pairs and 3,000 random mixtures | ✅ | `tests/unit/execute-invariants.test.ts` |
| Mass accounting for solids (g / mmol → mol conversion) | ✅ | `tests/unit/phase7-audit.test.ts` |
| Solid merge preserves both components (no data loss) | ✅ | same |
| Save → reload roundtrip byte-identical contents | ✅ | audit S7 |
| Undo → redo restores identical contents | ✅ | audit S7 |
| IEEE-754 display noise suppressed (`0.005000000000000001 mol` → `0.005 mol`) | ✅ | audit S1.6b rows |

## 5. Physical bounds & guards

- **Temperature:** inputs clamp to the model's aqueous bounds (0–100 °C when
  aqueous contents present); 9999 °C → 100 °C (audit S6). Emptying the field
  keeps the current value (no snap to 0 °C).
- **Capacity:** additions beyond container capacity are rejected with
  "Not enough space" and leave volume unchanged (audit S6: 200/250 mL
  preserved after a rejected +200 mL attempt).
- **Negative/zero amounts and empty concentrations** are rejected with clear
  messages (audit S6).
- **Merging:** adding a substance already present sums amounts in a
  unit-aware way (mol+mol, g+g, mmol→mol) — Phase-7 bug fix with regression
  tests.

## 6. What the model does NOT claim (scientific boundaries)

- **No kinetics, thermodynamics, or equilibrium solver** — reaction outcomes
  are stoichiometric + curated pH/species computations, not ΔG/k simulations.
- **Gases are idealised** (e.g. CO₂ evolution is represented as particle/bubble
  visuals + status, not P·V=nRT accounting across apparatus).
- **Dilution/mixing is volume-additive**; no activity coefficients, ionic
  strength, or temperature-dependent Ka/pH correction beyond the curated
  model.
- **Curated set only** for `validated` outcomes; anything else is explicitly
  `educational-approximation` or not modeled — the UI says so.
- **No physics or biology engines** (see `REMAINING_LIMITATIONS.md`).

These boundaries are surfaced to users in the UI (engine badge
`chem-sim/1.1.0 · 2D`, "Deterministic engine — every number is computed,
never guessed") rather than hidden.

## 7. Verification artifacts

- `tests/unit/phase7-audit.test.ts` — regression tests for mass/merge/unit
  conversion, drag-undo coalescing.
- `tests/unit/phase7-report.test.tsx` — legacy saves recompute full reports;
  unknown report ids render an honest missing state.
- `tests/integration/lab-journey.test.tsx` — save journey asserts stored
  `result.ph.value ≈ 1.00` and `modelProvenance.modelVersion ===
  MODEL_VERSION`.
- `.browser-shots/phase7-audit.json` — S1/S9 machine-checked outcomes
  (equation, pH, provenance, conservation rows).
