# FEATURE COMPLETION MATRIX — UVSL (Phase 7 audit)

**Legend:** ✅ implemented & verified (Phase 7 evidence) · ⚠️ implemented with documented limitations · ❌ not implemented (honest, by design)

Evidence keys: **A** = `scripts/phase7-audit.mjs` (S-sections, JSON in `.browser-shots/phase7-audit.json`) · **J** = `scripts/browser-journeys.mjs` (42 journeys) · **U** = `npx vitest run` (716 tests) · **T** = type-check/lint/build gates.

## 1. Core lab workflow (the required end-to-end flow)

| # | Feature | Status | Evidence |
|---|---|---|---|
| 1 | Open laboratory (`/lab`, quick start + tutorial seed with labelled Beaker A/B) | ✅ | A-S1.1–2, J-02/03 |
| 2 | Place equipment from palette (15 equipment types; click or touch; labelled bench items; drag to reposition) | ✅ | A-S1.2, A-S3, J-16, U |
| 3 | Select chemicals via searchable inventory (68 compounds, free-text search, category filters, disabled until a container is selected) | ✅ | A-S1.3, J-22 |
| 4 | Enter quantities and concentrations (modes: solid / solution / liquid / gas; units mol, mmol, g, mg, kg; concentration M or mM; volume mL or L) | ✅ | A-S1.4–5, U (`phase7-audit.test.ts`) |
| 5 | Add substances (capacity guard, negative/empty rejection, unit-aware merge into existing contents) | ✅ | A-S1.4–5, A-S6, U |
| 6 | Transfer between containers with conservation (volume, mass and moles): a chosen volume, all that fits, or everything combined | ✅ | A-S1.6, A-S1.6b (0.005 mol + 0.005 mol → 0.005 mol NaCl) |
| 7 | Mix substances (stirrer homogenises contents) | ✅ | A-S1.7 |
| 8 | Execute supported reactions (15 curated reactions; rule-engine precipitation; honest "no reaction modeled" otherwise) | ✅ | A-S1.8, J-04/05/14/15 |
| 9 | Calculate scientific outcomes (balanced equation, pH, species moles, temperature bounds, `validationStatus`, engine provenance `chem-sim/1.1.0`) | ✅ | A-S1.8–9, A-S9, U |
| 10 | Display visual results (liquid fill, colour, precipitate, bubbles, pH strip, particle mini-view, exothermic cue, titration curve) | ✅ | A-S1.10, J-05/17/18/20/23 |
| 11 | Save session → clear → reload with byte-identical contents (IndexedDB; name, timestamp, item count) | ✅ | A-S1.11, A-S7, J-07, U |
| 12 | Open dialog lists saved sessions and restores workspace | ✅ | A-S1.11, J-07 |

## 2. Bench tools & advanced flows

| Feature | Status | Evidence |
|---|---|---|
| Undo / redo (one undo entry per drag and per burner session) | ✅ | A-S7, J-06, U |
| Temperature control (set, ±10 °C; a value outside 0–100 °C or an empty field is refused with the reason) | ✅ | A-S6, J-12/17 |
| Burner gradual heating + evaporation/crystallisation | ✅ | J-17/18 |
| Filtration (funnel → residue + filtrate) | ✅ | J-19 |
| Titration (burette deliver → engine pH points → curve) | ✅ | J-20, U |
| Dropper draw/dispense | ✅ | J-21 |
| Tools: balance, measuring cylinder, thermometer readings | ✅ | J-12 |

## 3. Content & pages

| Feature | Status | Evidence |
|---|---|---|
| Home (hero, experiment links, honest physics/biology "planned" cards) | ✅ | A (S2/S5), J-01 |
| Experiment library (`/experiments`, 7 seeds, 6 reaction families) | ✅ | A-S2/S5, J-03 |
| Experiment detail (full guided flow: objectives, steps, run) — unknown id → **real HTTP 404** | ✅ | A-S6, J-03 |
| Periodic table (118 elements, search, category filter, detail panel, legend) | ✅ | A-S2/S5, J-08 |
| Chemical explorer (68 compounds, search, hazard/GHS info) | ✅ | A-S2/S5 |
| Calculators (7 scientific calculators with formula display) | ✅ | A-S2/S5, J-09 |
| Learning hub | ✅ | A-S2/S5 |
| My Experiments (list, validation badges, open/export/delete) | ✅ | A-S9, J-07 |
| Report page (`/report/[id]`: equation, pH, provenance, print styles) — malformed ids → **real HTTP 404**, well-formed unknown → honest in-page state | ✅ | A-S6, A-S9 |
| 404 page (friendly, noindex, real status for app routes) | ✅ | A-S6 |
| About page | ✅ | A-S2/S5 |
| i18n English/Bangla (178/178 keys parity; locale persists) | ✅ | J-11, U |

## 4. Quality attributes

| Attribute | Status | Evidence |
|---|---|---|
| Responsive layout (320/390/768/1024/1440/1920 px × 9 routes, no horizontal overflow) | ✅ | A-S2 (54/54) |
| Mobile navigation (hamburger → all destinations) | ✅ | A-S2, J-10/13 |
| Touch controls (tap select, drag move, sheet backdrop dismissal) | ✅ | A-S3 (CDP touch emulation) |
| Performance (load ≤ 8 s, ≤ 2 MB; measured 103–475 ms, 310–346 KB) | ✅ | A-S4 |
| Accessibility — WCAG 2.0/2.1 A+AA axe-core: **0 serious/critical, 0 minor** on 9 routes + active-lab state | ✅ | A-S5 |
| Keyboard: skip link first tab stop + jump, Enter activates bench item, arrow-key grid navigation on the periodic table (roving tabindex) | ✅ | A-S5, J-08, U-periodic |
| Error handling (404s, capacity/negative/empty-input/temperature rejection) | ✅ | A-S6 |
| Data consistency (undo/redo equality, save/reload byte equality, conservation) | ✅ | A-S1.6/6b, A-S7, U |
| Security headers (CSP, nosniff, XFO DENY, referrer, permissions, COOP/CORP) | ✅ | A-S8 |
| XSS resistance (save name, search field render inert) | ✅ | A-S8 |
| No secrets/tokens in delivered HTML | ✅ | A-S8 |
| Console/page errors across full audit | ✅ | 0 / 0 |
| Build & deployment (`next build` 14 routes, `next start`, proxy registered) | ✅ | T |
| Dependency vulnerabilities | ✅ | `npm audit` → 0 |
| Unit/integration regression suite | ✅ | U → 612/612 |

## 5. Not implemented (honest)

| Feature | Status | Notes |
|---|---|---|
| Physics engine (kinematics, mechanics, waves, optics, electricity, thermodynamics, fluids) | ❌ | Home cards state "Planned — not implemented yet"; no results are faked. See `REMAINING_LIMITATIONS.md`. |
| Biology engine (cells, genetics, ecology) | ❌ | Same honest treatment. |
| Backend / multi-user sync / accounts | ❌ | Local-first by design (IndexedDB only). |
| Real PDF export engine | ⚠️ | Print stylesheet verified; "Export (PDF)" relies on the browser's print-to-PDF. |
| Arrow-key grid navigation on the periodic table | ✅ | Roving tabindex (one tab stop), arrows/Home/End/Ctrl+Home/End per APG grid pattern — unit tests + J-08 e2e. |

**Overall:** every feature required by the Phase-7 acceptance workflow (open →
place → select → quantify → add → transfer → mix → react → calculate →
visualise → save/reload) is implemented and verified end-to-end, plus all
responsive, touch, performance, accessibility, error, consistency, security,
and build checks pass. Remaining gaps are the documented, intentional ones
above — **100% completion is not claimed.**
