# Testing

## Strategy

| Layer | Tool | What it guards |
| --- | --- | --- |
| Scientific unit tests | vitest + jsdom | Engine math, parser edge cases, the 4 required experiments, honesty paths |
| Persistence tests | vitest + **fake-indexeddb** | Real-IndexedDB behavior (jsdom has none — see the in-line-key incident below) |
| Interaction tests | vitest + @testing-library/react | Full user journeys in jsdom: start → run → views → save → reopen → report → quiz → free mode → calculators |
| **Browser journeys** | puppeteer-core + @sparticuz/chromium | Hydration, console/page errors, failed requests, and 11 real journeys against the production build, with screenshots |
| Type safety | `tsc --noEmit` | Domain contracts across engine/store/UI |
| Lint | eslint (next config) | React hooks rules, unused code, code hygiene |
| Production build | `next build` | Route compilation, prerender/Suspense contracts |

## Running

```bash
npm test           # vitest run tests/  → 131 tests (unit + integration)
npm run test:watch # watch mode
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
| `tests/unit/experiments.test.ts` | 34 | The 4 required experiments vs independently derived reference values; determinism; `not-modeled` honesty; validation |
| `tests/unit/storage.test.ts` | 5 | **IndexedDB round-trips against fake-indexeddb**: save/list/get/overwrite/delete, newest-first ordering, locale persistence, id uniqueness |
| `tests/integration/lab-journey.test.tsx` | 6 | Detail → Start → lab → auto-run → Analysis pH 7.00; dropdown flow; amount edits; add substance; save |
| `tests/integration/views-modes-sweep.test.tsx` | 14 | Crash sweep: Molecules + Analysis for all 4 templates, Zn numbers in UI (0.41 / 36.3 °C), free mode, challenge quiz, save→reopen→report, all 7 calculator tabs |
| `scripts/browser-journeys.mjs` | 11 journeys | Real Chromium against the production build: home, detail→Start, run→Analysis, molecules, Zn numbers, free lab, periodic (118 cells), calculators, save→My Experiments→Open, mobile viewport (390×844), Bangla locale persistence across reload |

**Current status: 131/131 vitest tests passing · browser journeys 11/11 with zero
console/page/request errors.**

## Incident log (why each layer exists)

1. **In-line-key `put()` (2026-12-19)** — `IDBObjectStore.put(value, key)` throws
   `DataError` when the store has a `keyPath`. jsdom has no IndexedDB, so every
   test silently used the in-memory fallback and stayed green while **Save,
   Generate report, My Experiments, and locale persistence were broken in every
   real browser**. Fixed in `src/services/storage.ts`; guarded by
   `tests/unit/storage.test.ts` (fake-indexeddb is spec-compliant and throws the
   same DataError) and by browser journey 09/11.
2. **Unlayered component CSS (2026-12-19)** — `.btn`/`.input`/… lived outside
   `@layer`, so they beat every Tailwind utility (unlayered CSS outranks all
   layers): the mobile "Open menu" button showed on desktop (`lg:hidden` lost)
   and `w-28`/`sm:w-72` were ignored. Fixed by wrapping component classes in
   `@layer components`. CSS behavior like this is only visible in a real
   browser — hence the journey suite.

## Key regression guards (do not weaken)

- Determinism: same input → byte-identical result after stripping `computedAt`.
- Honesty: NaCl+H₂O → `not-modeled` with explanation, never a fabricated result.
- Validation: negative amounts, model-version mismatch, aqueous > 100 °C → rejected.
- Balancer: coefficients must re-verify against atoms **and** charge.
- Zn+HCl: H₂ volume computed at the **final** temperature (≈0.387 L, not 0.367 L at 25 °C).
- Storage: `put` must pass only the value on keyPath stores; key/value keyPath mismatch rejects.
- CSS: component classes stay inside `@layer components` (utilities must win).
