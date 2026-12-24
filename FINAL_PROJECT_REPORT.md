# FINAL PROJECT REPORT — Phase 7: Integration & Quality Audit

**Project:** Universal Virtual Science Lab (UVSL)
**Date:** 2026-12-22
**Branch:** `arena/a5df1372-rahat2052` (branched from `5d538d4` of `main`)
**Scope:** PHASE 7 only — full-workflow integration testing, responsive/touch/performance/accessibility/error/security/build verification, defect fixing, retesting, and documentation.

---

## 1. Executive summary

Phase 7 executed a nine-section browser audit of the complete UVSL application
(`scripts/phase7-audit.mjs`, S1–S9), the existing 23-journey browser suite, the
325-test unit/integration suite, type-check, lint, production build, and
dependency audit. The audit initially exposed **26+ real defects** across data
correctness, save/report integrity, HTTP semantics, security headers,
responsive layout, accessibility (WCAG 2 A/AA), and UI state handling. **Every
confirmed defect was fixed and re-verified.**

### Final verification results — all gates green

| Gate | Command | Result |
|---|---|---|
| Type-check | `npm run typecheck` | ✅ clean (0 errors) |
| Lint | `npm run lint` | ✅ clean (0 errors, 0 warnings) |
| Unit + integration tests | `npx vitest run` | ✅ **716/716 passed** (36 files) |
| Production build | `npm run build` | ✅ 14 routes, incl. proxy + PPR |
| Browser journeys | `npm run test:browser` | ✅ **42/42 journeys, 0 issues** |
| **Phase-7 audit (S1–S9)** | `node scripts/phase7-audit.mjs` | ✅ **52/52 checks passed, 0 console/page errors, exit 0** |
| Dependency audit | `npm audit` | ✅ 0 vulnerabilities (prod + dev) |
| HTTP smoke | curl | ✅ all routes 200; unknown route **404**; unknown experiment id **404**; malformed report id **404** |

### Performance (production server, Chromium, cache disabled, CDP wire bytes)

| Route | Load | Wire bytes | Requests |
|---|---|---|---|
| `/` | 103 ms | 337 KB | 45 |
| `/lab` | 475 ms | 310 KB | 35 |
| `/experiments` | 103 ms | 346 KB | 45 |
| `/periodic-table` | 136 ms | 334 KB | 40 |

Budgets enforced by the audit: load ≤ 8 s, transfer ≤ 2 MB — **all pass**.

---

## 2. What was tested (audit coverage)

`scripts/phase7-audit.mjs` drives a real Chromium (via `@sparticuz/chromium` +
`puppeteer-core`) against the production build on `:3100`:

- **S1 Full workflow** — open lab → place equipment (palette + quick start) →
  searchable chemical inventory → quantities/concentrations → add substances →
  transfer A→B (volume **and** mole conservation asserted) → stirrer mixing →
  execute HCl+NaOH → outcomes (balanced equation, pH = 7.00, `validated`
  status) → visual results (pH strip, particle view, liquid fill) → save →
  clear → reload → byte-identical restore. Includes a desktop regression guard
  that the properties panel stays in the grid after a palette pick.
- **S2 Responsive** — 6 viewports (320→1920 px) × 9 routes = **54
  combinations, zero horizontal overflow**; mobile hamburger menu opens with
  all destinations.
- **S3 Touch** — backdrop-tap sheet dismissal, touch drag moves equipment
  (40.8 px → 112.4 px), tap selects equipment and opens the properties sheet.
- **S4 Performance** — per-route load time, wire bytes (CDP
  `Network.loadingFinished.encodedDataLength`), budgets.
- **S5 Accessibility** — axe-core WCAG 2.0/2.1 A+AA on 9 routes **plus /lab
  with an active reaction**, skip-link first-tab-stop and jump, keyboard Enter
  selects a bench item. **Serious/critical violations: 0** (minor: 0).
- **S6 Error handling** — unknown route → 404 + friendly UI; unknown
  experiment id → **real HTTP 404**; unknown report id → honest in-page
  missing state; over-capacity addition rejected (volume unchanged); negative
  solid amount rejected; empty concentration rejected; temperature input
  clamps to 100 °C for aqueous contents; cleared temperature field does not
  snap to 0 °C.
- **S7 Data consistency** — undo clears / redo restores identical contents;
  save → reload roundtrip byte-identical.
- **S8 Security** — security headers present (CSP, nosniff, X-Frame-Options
  DENY, Referrer-Policy, Permissions-Policy, COOP); XSS payloads in session
  name and search field stay inert text; no secrets/tokens in delivered HTML.
- **S9 Report/print** — My Experiments shows the session with `validated`
  badge; report shows equation, pH, engine provenance (`chem-sim/1.0.0`), no
  hollow state; print stylesheet rules present.

Evidence: `.browser-shots/phase7-audit.json` (full check log) +
36 screenshots in `.browser-shots/`.

---

## 3. Defects found and fixed (summary)

Full detail with root causes in [`BUGS_AND_FIXES.md`](BUGS_AND_FIXES.md). The
highest-impact groups:

1. **Scientific data loss** — solid additions in mmol were silently dropped
   from simulation input; solid-merge summed grams only (mol+mol merge lost
   data); `massG` returned 0 for mmol amounts. Fixed with unit-aware
   `amountToMol` conversion and merge logic; regression tests added.
2. **Hollow saves/reports** — saving a session did not store the engine
   `result`, so My Experiments badges were missing and reports rendered
   "No result stored". Fixed: save now computes and stores the result;
   ReportView recomputes legacy saves honestly.
3. **HTTP semantics** — unknown experiment ids returned **HTTP 200** (soft
   404 from streamed shells). Fixed with a `src/proxy.ts` pre-response check →
   real 404 + friendly `not-found.tsx` page.
4. **Security headers absent** — no CSP, nosniff, X-Frame-Options,
   Referrer-Policy, Permissions-Policy, COOP; `X-Powered-By` exposed. Fixed in
   `next.config.ts` `headers()`.
5. **Desktop UI trap** — picking a chemical from the palette detached the
   properties panel into an unclosable bottom sheet at ≥1024 px. Fixed with
   `lg:` overrides keeping panels in the grid on desktop.
6. **Responsive overflow** — desktop nav overflowed 1024–1279 px viewports by
   129 px on every route. Fixed: nav breakpoint moved `lg` → `xl`.
7. **Palette-pick clobber bug** — after a palette pick, any manual dropdown
   chemical change was overwritten by the stale pick on re-render. Fixed with
   a per-pick nonce (adoption runs exactly once per click).
8. **Accessibility (WCAG 2 A/AA)** — axe found serious/critical violations on
   all 9 routes: `color-contrast` (text tokens below 4.5:1, worst 3.38:1;
   `opacity-70` cards), `label-content-name-mismatch` (logo, palette cards,
   bench glyphs, periodic cells, temp buttons), and `aria-required-children/
   parent` (periodic grid without rows). All fixed; **0 serious/critical and
   0 minor remain**.
9. **Float display noise** — contents rows showed `0.005000000000000001 mol`.
   Fixed with display rounding (`fmtNum`).
10. **Engine input hardening** — `validateInput` threw uncaught exceptions on
    unsupported units/phases; now returns honest validation rejections.
    Temperature input no longer snaps to 0 °C when emptied.

---

## 4. Deliverables

| File | Contents |
|---|---|
| `FINAL_PROJECT_REPORT.md` | This report |
| `FEATURE_COMPLETION_MATRIX.md` | Feature-by-feature status with verification evidence |
| `SCIENTIFIC_VALIDATION.md` | Engine model, validated reactions, conservation checks, boundaries |
| `BUGS_AND_FIXES.md` | Every defect found in Phase 7: symptom → root cause → fix → verification |
| `REMAINING_LIMITATIONS.md` | Genuine limitations not (or not fully) resolvable in this phase |

Supporting artifacts: `scripts/phase7-audit.mjs` (rerunnable audit),
`scripts/browser-journeys.mjs` (23 journeys), `tests/unit/phase7-audit.test.ts`,
`tests/unit/phase7-report.test.tsx`, `.browser-shots/phase7-audit.json`.

---

## 5. Honest completion status

**Not claimed as 100% complete.** All features required for the chemistry
virtual-lab workflow are implemented and verified end-to-end, and every defect
found in Phase 7 is fixed. However, genuine limitations remain (see
[`REMAINING_LIMITATIONS.md`](REMAINING_LIMITATIONS.md)), notably: physics and
biology engines are intentionally not implemented (honest "planned" cards, no
faked results); the app is single-user/local-only (IndexedDB, no backend);
well-formed-but-unknown report ids cannot produce a server-side 404 because
report data lives only in the browser (malformed report ids now do return real
404s via the proxy); testing ran on Chromium only (no
physical Android/Safari/Firefox devices); and the WCAG audit targets A/AA
(not AAA or every transient UI state).

---

## 6. How to reproduce

```bash
npm ci
npm run typecheck && npm run lint
npx vitest run                 # 716 tests
npm run build
npx next start -p 3100 &       # production server
npm run test:browser           # 42 journeys
node scripts/phase7-audit.mjs  # 52 checks, exit 0; JSON → .browser-shots/
```

---

## Post-merge verification (Phase 3 + 5 + 6 + 7 integrated)

`main` advanced twice during the PR (Phase 5/6 centralized engine, then
Phase 3 chemical selection). Both were merged into this branch and every
gate re-run against the integrated tree:

- **typecheck + eslint**: clean.
- **vitest**: **447/447** across 21 files — Phase-7 unit assertions
  (mmol merge, mass, engine input) pass unchanged against Phase-3's
  shared `chemical-management` helpers.
- **build**: 14/14 routes (incl. Phase-3's `/chemicals` explorer).
- **browser journeys**: **25/25, 0 issues** — including Phase-3's new
  journeys 24 (units + palette snap-back — exercises the Phase-7 nonce
  fix) and 25 (chemical explorer).
- **Phase-7 audit**: **51/51 checks, 0 console/page errors** (S1–S9).

Conflict resolutions worth noting: workspace-store adopted Phase-3's
canonical `contentMassG` / `contentMoles` / `mergeContent` /
`sanitizeWorkspace` (all Phase-7 behaviors re-verified by unit tests);
the palette-pick adoption kept the Phase-7 **nonce** (Phase-3's id-based
ack had a same-chemical re-pick gap); contents rows combine Phase-3's
unit-honest display with Phase-7's float-noise `fmtNum`; journeys 11/22/23
+ audit S1/S5 open the Analysis tab before asserting Phase-6 visuals.

### Third integration (PR #20 — guided experiment & lab workflows)

`main` advanced a third time (PR #20: guided experiment cards, Try-a-
reaction flow, mobile pour, calculator guidance, new `/chemicals`
navigation, local Bangla webfont). Resolutions:

- **globals.css tokens**: keep Phase-7 WCAG-verified palette (PR #20's
  variant would regress the periodic-table tint contrast fix).
- **SiteHeader**: keep Phase-7 `xl` breakpoints (nav overflow) and drop
  PR #20's `aria-label` on desktop nav links — visible short labels
  ("Experiments", "Chemicals") were not contained in the accessible
  names ("Experiment Library", "Chemical Explorer"), a WCAG 2.5.3
  violation axe flagged as serious on all 9 audited routes.
- **command header**: adopt PR #20's grouped actions + Try-a-reaction,
  re-attach the Phase-7 `save-status` line (auto-close save flow).
- **palette cards**: adopt PR #20's `lab-palette-item` styling but keep
  name-from-visible-text (no aria-label), per Phase-7 a11y finding.
- **lab/page**: merge both type imports (`SimulationResult` +
  `ExperimentTemplate`); map guided-flow `setPendingChemical(null)` to
  the Phase-7 `setPendingPick(null)` nonce API.
- installed the new `@fontsource-variable/noto-sans-bengali` dependency
  (stale `.next` cache also had to be cleared for Turbopack).

Final integrated gates: typecheck/lint clean; **vitest 448/448** (21
files); build 14/14 routes; **browser journeys 33/33, 0 issues**
(including PR #20's guided/mobile/calculator journeys); **phase7-audit
51/51, 0 console/page errors** (axe serious/critical clean on all 9
routes + lab-with-analysis).

### Fourth integration (laboratory operations)

The operations branch (`arena/f485e2d6-rahat2052`: pour a chosen volume, combine,
stir, measure, heat, cool, empty, repeat, lab notebook) was merged on top of this
audit. The sections above describe the audit as it was run; these points changed:

- **Temperature** outside 0–100 °C is refused with the reason instead of being
  moved to the limit, and a typed value counts once it is applied (audit S6 checks this).
- **Solids in kg** reach the engine. Before, they stopped the lab page, and after
  the unit check of BUG-4 they were rejected.
- **Ksp and concentration** count every stock of a salt, not only the first.
- **Bench state** is decided by `src/engines/bench/`; #19's fixes to merging, mmol,
  unique names and undo are kept there and its regression tests pass on it.
- **Bench items** keep the overlay button of BUG-21. Choosing a receiving container
  works with it from the keyboard too.

Final gates: typecheck/lint clean; **vitest 612/612** (26 files); build 14/14
routes; **browser journeys 41/41**; **phase7-audit 51/51**, 0 console/page errors.

---

## Post-merge hardening round (branch `arena/52791834-rahat2052`)

With every phase merged, this round attacked the honest gaps that
`REMAINING_LIMITATIONS.md` had recorded, plus a defect found while testing
the share feature:

1. **Periodic table arrow-key navigation (was limitation #7 → closed).**
   APG grid pattern: roving tabindex (one tab stop instead of 118),
   Arrow keys move focus across rows/columns skipping grid holes, Home/End
   stay in the row, Ctrl+Home/Ctrl+End jump to the ends, pointer selection
   moves the roving stop; sr-only keyboard hint (en+bn) wired via
   `aria-describedby`. Covered by4 unit tests + the J-08 e2e flow
   (H → He → Ne → F → Li → Enter → details).
2. **Malformed report ids return real HTTP 404 (was limitation #5, half).**
   `src/proxy.ts` now validates the `exp-`/`ws-` id shape before the shell
   starts; well-formed-but-unknown ids keep the honest in-page state
   (report data is browser-local). Audit S6 asserts **both** paths.
3. **Share links restore in an already-open tab.** The old mount-only
   restore missed fragment-only (same-document) navigations — pasting a
   `#w=…` link into an open lab tab did nothing. A `hashchange` listener
   now applies it (with a guard so the hash written by "Copy link" itself
   cannot reload the workspace under the user). New J-42 proves the full
   roundtrip: Quick start → Copy link → fresh visit → same vessels;
  3 integration tests cover mount, hashchange, and the self-hash guard.
4. **i18n:** the periodic table's status line ("Click an element for
   details." / "N / 118 match") is now translated (was hardcoded English).
5. **Corrected limitation #14:** the test browser gets a fresh
   `--user-data-dir` per run (empirically verified — a marker written in
   one run is absent in the next), so audit sessions never accumulate
   across runs; the doc now says so instead of claiming residue.
6. **CSP nonce evaluated and rejected (documented):** Next.js applies
   nonces only during dynamic rendering, while every route here is
   statically rendered for the performance budgets — nonce CSP would mean
   giving up static generation. Recorded in limitation #6 with the doc
   reference; `'unsafe-inline'` stays, behind the other mitigations
   (no `dangerouslySetInnerHTML`, XSS probes regression-tested).

**Gates after the round:** typecheck/lint clean · **vitest 716/716** (36
files) · build 14/14 routes · **journeys 42/42, 0 issues** · **audit 52/52,
0 console/page errors** · `npm audit` 0 vulnerabilities.
