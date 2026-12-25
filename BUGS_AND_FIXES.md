# BUGS AND FIXES — Phase 7 Audit Log

Every defect confirmed during the Phase-7 integration audit, with symptom,
root cause, fix, and how it was re-verified. Test-only issues (bugs in the
audit scripts themselves) are listed separately at the end.

## A. Scientific data & simulation correctness

### BUG-1 — Solid merge lost data (severity: high)
- **Symptom:** adding a solid that already existed in a container could drop
  amounts instead of summing them.
- **Root cause:** `addSubstance` merge path summed `g + g` only; any other
  unit combination fell through to a replacement/merge that discarded values.
- **Fix:** `src/state/workspace-store.ts` — unit-aware merge via
  `amountToMol` (sums molar amounts, keeps unit of record).
- **Verified by:** `tests/unit/phase7-audit.test.ts` (was failing pre-fix),
  full suite 325/325.

### BUG-2 — `massG()` returned 0 for mmol solids (severity: high)
- **Symptom:** mass-based rendering/analysis showed 0 g for solids stored in
  mmol.
- **Root cause:** `massG` handled only `g` and `mol`, not `mmol`/`mg`.
- **Fix:** `workspace-store.ts` — `massG` converts through `amountToMol`.
- **Verified by:** `phase7-audit.test.ts`.

### BUG-3 — mmol substances dropped from simulation input (severity: high)
- **Symptom:** a solid added as mmol never reached the engine (simulation ran
  without it).
- **Root cause:** `buildWorkspaceInput` filter used `unit === "mol"` checks
  that excluded `mmol` entries.
- **Fix:** filter now keeps any substance whose `amountToMol(value, unit) > 0`
  (mol, mmol, g, mg); engine converts internally (`{value:130, unit:"mmol"}`
  → 0.13 mol).
- **Verified by:** `phase7-audit.test.ts` (BUG-3 expectation: unit passthrough
  + Zn ≈ 0.13 mol).

### BUG-4 — Unsupported units/phases crashed the engine (severity: medium)
- **Symptom:** `validateInput` threw uncaught exceptions for unknown units or
  phases instead of an honest error.
- **Fix:** `src/engines/chemistry/simulate.ts` — explicit
  `SUPPORTED_UNITS {mol,mmol,g,mg,M}` and `SUPPORTED_PHASES` checks returning
  validation failures.
- **Verified by:** unit tests + audit S6 error paths.

### BUG-5 — Float display noise in contents rows (severity: low, cosmetic but user-visible)
- **Symptom:** contents listed `0.005000000000000001 mol` (IEEE-754 artefact
  of 0.1 M × 50 mL).
- **Fix:** `PropertiesPanel.tsx` — `fmtNum()` rounds displayed amounts to 6
  decimals (significant digits for tiny values); applied to mol, g, and
  residue mass.
- **Verified by:** audit S1.6b now shows `0.005 mol · 50 mL` rows.

## B. Save / report integrity

### BUG-6 — Saved sessions had no `result` (severity: high)
- **Symptom:** My Experiments showed no validation badge; reports rendered
  hollow.
- **Root cause:** `doSave` stored `input` + workspace but never computed the
  engine `result`.
- **Fix:** `src/app/lab/page.tsx` — save picks the selected (or first
  populated) container, runs `runSimulationCached` (try/catch), stores
  `result`.
- **Verified by:** audit S1.11 + S9 (badge true, equation/pH/provenance
  present), `tests/integration/lab-journey.test.tsx` asserts stored
  `result.ph.value ≈ 1.00` and `modelVersion`.

### BUG-7 — Legacy saves showed "No result stored" (severity: medium)
- **Symptom:** sessions saved before the fix rendered hollow reports.
- **Fix:** `src/components/report/ReportView.tsx` — recomputes `result` from
  stored `input` via `runSimulationCached` (try/catch; honest fallback if
  input is corrupt).
- **Verified by:** `tests/unit/phase7-report.test.tsx`.

### BUG-8 — Palette pick clobbered manual chemical selection (severity: high)
- **Symptom:** pick a chemical from the palette → add it → switch vessel →
  choose a different chemical in the dropdown → the dropdown silently
  reverted to the palette chemical (audit S1 stalled waiting for "Added
  Sodium hydroxide").
- **Root cause:** adoption guard compared `pendingChemical.id` to
  `seenPending`; the dropdown's onChange reset `seenPending` to `null`,
  re-arming adoption of the stale palette pick on the next render.
- **Fix:** `src/app/lab/page.tsx` + `PropertiesPanel.tsx` — palette picks now
  carry a **nonce** (`pendingPick {c, n}`); adoption runs exactly once per
  click; dropdown changes never re-arm it; re-picking the same chemical still
  re-adopts (nonce increments).
- **Verified by:** audit S1.4–5 (second add succeeds), 325/325 tests, 23/23
  journeys.

### BUG-9 — Duplicate equipment labels (severity: low)
- **Symptom:** placing two beakers produced ambiguous identical labels.
- **Fix:** `workspace-store.ts` `addEquipment` auto-numbers duplicates
  ("Beaker 2"…).
- **Verified by:** unit tests.

### BUG-10 — Untrusted workspace JSON loaded unsanitised (severity: medium)
- **Symptom:** a corrupted/hostile saved workspace could put non-finite
  coordinates, temperatures, or malformed titration logs into state.
- **Fix:** `loadWorkspace` shape-filters items, clamps x/y/temperature, keeps
  only well-formed titration logs.
- **Verified by:** type-check/lint + full suite.

## C. Navigation & HTTP semantics

### BUG-11 — Unknown experiment id returned HTTP 200 (severity: medium, SEO/semantics)
- **Symptom:** `/experiments/does-not-exist` → 200 with a not-found body
  (streamed-shell soft 404).
- **Root cause:** with Cache Components + streaming, a request-time
  `notFound()` runs after the shell (status already 200) — documented Next.js
  behaviour.
- **Fix:** `src/proxy.ts` validates `/experiments/:id` **before any response
  starts** and rewrites unknown ids to `/_not-found` → **real HTTP 404** with
  the friendly UI; `ExperimentDetail` still calls `notFound()` for
  client-side navigation; new `src/app/not-found.tsx` page.
- **Verified by:** audit S6 (status=404 + friendly UI), curl smoke.

### BUG-12 — No friendly 404 page (severity: low)
- **Fix:** `src/app/not-found.tsx` (noindex, home link).

### BUG-13 — `next.config.ts` export typo (severity: build-blocking)
- **Symptom:** `export default next.config` → TS2304 after header edits.
- **Fix:** renamed to `nextConfig`.

## D. Security

### BUG-14 — Security headers entirely absent (severity: high)
- **Symptom:** no CSP, `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`;
  `X-Powered-By` exposed.
- **Fix:** `next.config.ts` `async headers()` — CSP (`default-src 'self'`;
  `script-src 'self' 'unsafe-inline'` with `'unsafe-eval'` only when
  `NODE_ENV ≠ production`; `frame-ancestors 'none'`; img data/blob; connect
  'self'), nosniff, XFO DENY, strict-origin referrer, deny-all
  Permissions-Policy, COOP/CORP same-origin.
- **Verified by:** audit S8 header assertions; curl.

### BUG-15 — XSS probes (verified non-issues, kept as regression checks)
- Session names and search fields render payloads as inert text (React
  escaping; no `dangerouslySetInnerHTML` anywhere). Audit S8 asserts payloads
  never execute and never inject elements — passing before and after.

## E. Responsive & UI state

### BUG-16 — Desktop nav overflowed 1024–1279 px (severity: medium)
- **Symptom:** +129 px horizontal scroll on **every** route at 1024×768.
- **Root cause:** nine-item nav + language switcher exceed width between the
  `lg` (1024) breakpoint and ~1150 px.
- **Fix:** `SiteHeader.tsx` — nav visibility moved `lg:` → `xl:` (hamburger
  serves 1024–1279 px).
- **Verified by:** audit S2 — 54/54 viewport×route combinations clean.

### BUG-17 — Properties panel stuck as bottom sheet on desktop (severity: medium)
- **Symptom:** after picking a chemical from the palette at ≥1024 px, the
  properties panel detached from the grid into a fixed bottom sheet with no
  way to close it (switcher and backdrop are `lg:hidden`).
- **Fix:** `lab/page.tsx` `sheetClasses` / analysis wrapper — active-sheet
  classes now carry `lg:` overrides (`lg:static`, `lg:flex`, `lg:max-h-none`,
  `lg:p-0`, `lg:animate-none`, …) so desktop always renders in-grid; mobile
  sheet behaviour unchanged.
- **Verified by:** new audit check S1.3b (computed position ≠ `fixed` after a
  desktop palette pick) + 23 journeys.

### BUG-18 — Temperature field snapped to 0 °C when emptied (severity: medium)
- **Symptom:** clearing the temperature input set temperature to 0.
- **Fix:** `PropertiesPanel.tsx` — `onChange` ignores `""`.
- **Verified by:** audit S6 (cleared field keeps 100 °C).

### BUG-19 — Drag spam filled undo history (severity: low)
- **Symptom:** one continuous drag produced dozens of undo entries.
- **Fix:** `workspace-store.ts` — gesture coalescing (`lastMoveGesture`
  1.5 s window): one undo entry per drag; `commit()` resets; undo/redo reset
  the gesture.
- **Verified by:** `phase7-audit.test.ts` (20 moves → 1 entry; 5 s gap →
  separate entries), audit S7.

## F. Accessibility (axe-core WCAG 2 A/AA — all found by audit S5)

### BUG-20 — Color contrast below 4.5:1 (severity: medium, WCAG 1.4.3)
- **Symptom:** `text-faint` #6b7c9c failed on panels/tints (worst **3.38:1**
  on periodic-table category tints; 4.11–4.44 elsewhere); home "planned"
  cards failed at 4.13–4.26 because the whole card used `opacity-70`.
- **Fix:** `globals.css` tokens brightened (`--text-faint: #8fa0c2`,
  `--text-muted: #b6c4de`); `opacity-70` replaced with `border-dashed` on
  planned cards (home + experiments); periodic `unknown` category colour
  #64748b → #94a3b8 (its own tint failed at 3.46:1).
- **Verified by:** axe — 0 contrast violations on all pages.

### BUG-21 — `label-content-name-mismatch` (severity: medium, WCAG 2.5.3)
- **Symptom:** accessible names did not contain visible text: header logo
  (`aria-label` vs "VL/UVSL"), palette equipment & chemical cards, bench
  vessel glyphs (aria-label vs readings/temp), periodic cells (aria-label vs
  z/symbol/name), ±10 °C buttons (aria-label vs "❄ −10 °C").
- **Fix:**
  - logo: dropped `aria-label` (name = visible text at each breakpoint);
  - palette cards: dropped `aria-label`, added `sr-only` action hints;
  - bench: svg made `aria-hidden` (decorative readings), transparent overlay
    `<button>` carries `"{label}, {vol} mL, {temp} °C[, selected]"` — also
    enables native keyboard activation;
  - periodic cells: aria-label now begins `{z} {symbol} {name}` with explicit
    spaces so the concatenated visible text is a contiguous token subsequence;
  - ±10 °C buttons: visible glyphs appended to aria-labels.
- **Verified by:** axe — 0 mismatches (incl. /lab with active analysis).

### BUG-22 — Periodic grid ARIA structure (severity: critical, WCAG 4.1.2)
- **Symptom:** `role="grid"` with direct `role="gridcell"` children →
  `aria-required-children` (critical) + `aria-required-parent` ×118.
- **Fix:** `periodic-table/page.tsx` — real `role="row"` wrappers with
  `display: contents` (32-column layout unchanged).
- **Verified by:** axe — both rules clean.

### BUG-23 — Keyboard gap on bench (severity: low)
- **Symptom:** bench glyphs were focusable via `tabIndex` on `<svg>` with a
  manual Enter handler (fragile).
- **Fix:** overlay button gives native focus/Enter/Space semantics (see
  BUG-21); audit asserts Enter selects a bench item.

## G. Test/audit-script fixes (not product defects)

1. **Audit `clickButton` matched hidden controls** (mobile panel switcher has
   the same "Equipment" label) → now prefers the visible match.
2. **S3 backdrop tap landed on the sticky header** (y=30 < 56 px header) →
   tap at y=100 + explicit sheet-closed assertion.
3. **S9 badge check was case-sensitive** against CSS-uppercased "VALIDATED"
   → case-insensitive comparison.
4. **Resource Timing reported 0-byte sizes** in this headless Chromium build
   → S4 measures wire bytes via CDP `Network.loadingFinished.encodedDataLength`.
5. **Expected 404 navigations logged console errors** → filtered only for the
   deliberately visited 404 URLs; all other console/page errors fail the
   audit (0 remain).
6. **`waitText` failures now name the missing text** for diagnosability.

## H. Verification summary after all fixes

| Suite | Result |
|---|---|
| `npm run typecheck` | ✅ 0 errors |
| `npm run lint` | ✅ 0 errors, 0 warnings |
| `npx vitest run` | ✅ 325/325 |
| `npm run build` | ✅ 14 routes |
| `npm run test:browser` | ✅ 23/23, 0 issues |
| `node scripts/phase7-audit.mjs` | ✅ **51/51 checks, 0 console/page errors, exit 0** |
| `npm audit` | ✅ 0 vulnerabilities |

## I. Post-merge hardening round (branch `arena/52791834-rahat2052`)

Defects and gaps found after every phase was merged into `main`.

### BUG-24 — Desktop nav `aria-label` violated WCAG 2.5.3 (severity: medium)
- **Where:** SiteHeader desktop links (introduced by PR #20):
  `aria-label="Experiment Library"` while the visible text was "Experiments"
  (same mismatch for Chemical Explorer / Chemicals). axe
  `label-content-name-mismatch` (serious) on all 9 audited routes.
- **Fix:** removed the redundant `aria-label` — the visible short label is
  the accessible name (the Phase-7 name-from-visible-text rule). Audit S5 is
  clean again.

### BUG-25 — Share link did nothing when pasted into an open lab tab (severity: medium)
- **Where:** `src/app/lab/page.tsx` share restore ran only on mount. A
  fragment-only navigation is *same-document* (no remount), so pasting a
  `#w=…` link into an already-open `/lab` tab never restored the bench.
- **Fix:** a `hashchange` listener applies the share payload, with a ref
  guard so the hash the "Copy link" button writes for the *current* bench is
  ignored (clicking Copy can no longer reload/reset the workspace under the
  user). Covered by 3 integration tests (`share-restore.test.tsx`) + J-42.

### BUG-26 — Malformed report ids never returned HTTP 404 (severity: low)
- **Where:** `/report/[id]` answered 200 for every id, including junk like
  `no-such-report`. Browser-local data cannot be validated, but the id
  *shape* can be.
- **Fix:** `src/proxy.ts` rewrites ids that are not `exp-`/`ws-` shaped to
  the real 404 route before the shell starts; well-formed-but-unknown ids
  keep the honest in-page "not found in this browser" state. Audit S6 now
  asserts **both** paths.

### G7. Test-script mechanics (not product defects)
- Journey 42 initially failed because `page.goto` to the same path with only
  a hash difference is a **same-document** navigation (no reload, no mount).
  The journey now leaves the route first (`/`) before opening the share
  link, which is also what a fresh visitor does.

### Verification after the round

| Suite | Result |
|---|---|
| `npm run typecheck` | ✅ 0 errors |
| `npm run lint` | ✅ 0 errors, 0 warnings |
| `npx vitest run` | ✅ **716/716** (36 files) |
| `npm run build` | ✅ 14 routes |
| `npm run test:browser` | ✅ **42/42, 0 issues** |
| `node scripts/phase7-audit.mjs` | ✅ **52/52 checks, 0 console/page errors, exit 0** |
| `npm audit` | ✅ 0 vulnerabilities |
