# Testing

## Strategy

| Layer | Tool | What it guards |
| --- | --- | --- |
| Scientific unit tests | vitest + jsdom | Engine math, parser edge cases, the 4 required experiments, honesty paths |
| Type safety | `tsc --noEmit` | Domain contracts across engine/store/UI |
| Lint | eslint (next config) | React hooks rules, unused code, code hygiene |
| Production build | `next build` | Route compilation, prerender/Suspense contracts |
| HTTP smoke | curl against dev/prod server | Every route returns 200 with expected content |

**There is no browser binary in this build sandbox**, so Playwright/E2E is documented as a
follow-up rather than faked. The unit suite + build + route smoke checks are the enforced
gates for this release (all green).

## Running

```bash
npm test           # vitest run tests/unit/  → 106 tests, 5 files
npm run test:watch # watch mode
npm run typecheck  # tsc --noEmit
npm run lint       # eslint .
npm run build      # next build
```

## Suite inventory (`tests/unit/`)

| File | Tests | Coverage |
| --- | --- | --- |
| `formula.test.ts` | 15 | Formula parsing: nested brackets, hydrates, charge notation (caret + bare signs), invalid inputs, molar-mass cross-checks vs CRC-style values |
| `equation.test.ts` | 17 | Balancing (Fe+O₂, CH₄, KMnO₄+HCl, NH₃, CaCO₃…), charge balance, `splitSpecies` regression (ion charges preserved), phase-aware rendering, coefficient verification |
| `stoichiometry.test.ts` | 17 | Mass↔mol↔particles, C₁V₁=C₂V₂, limiting reagent + ξ, N₂+3H₂→2NH₃, theoretical yield |
| `ph-gas.test.ts` | 23 | Strong/weak acid/base pH, neutralization, out-of-range flags, ideal-gas solver (3-of-4), unit conversion, STP molar volume 22.414 L |
| `experiments.test.ts` | 34 | The 4 required experiments end-to-end vs independently derived reference values (ξ, pH, ΔT, precipitate 0.143 g, H₂ ≈ 0.387 L at final T), determinism, `not-modeled` honesty, invalid input, registry consistency |

**Current status: 106/106 passing.**

## Key regression guards (do not weaken)

- Determinism: same input → byte-identical result after stripping `computedAt`.
- Honesty: NaCl+H₂O → `not-modeled` with explanation, never a fabricated result.
- Validation: negative amounts, model-version mismatch, aqueous > 100 °C → rejected.
- Balancer: coefficients must re-verify against atoms **and** charge.
- Zn+HCl: H₂ volume computed at the **final** temperature (≈0.387 L, not 0.367 L at 25 °C).

## Future E2E (documented gap)

When a browser binary is available: add `@playwright/browser-chromium` + tests for
(1) start template → Run → Analysis shows pH 7, (2) view switching keeps one state,
(3) save → My Experiments → reopen restores bench, (4) report print stylesheet hides chrome.
