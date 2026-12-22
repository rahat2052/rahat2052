# Implementation Plan

Master blueprint: build a web-based Hybrid Virtual Science Lab autonomously —
audit → document → implement → test → fix → deploy.

## Milestones

| # | Milestone | Acceptance criteria | Status |
| --- | --- | --- | --- |
| M1 | Audit & scaffold | Repo audited; Next.js 16 + TS + Tailwind + vitest scaffolded; deps installed | ✅ done |
| M2 | Chemistry engine core | Formula parser, molar mass, rational equation balancer, stoichiometry, pH, gas laws — unit-tested | ✅ done |
| M3 | Curated datasets | 118 elements, 68 compounds, 15 equipment, 15 curated reactions, 7 guided tutorial templates | ✅ done |
| M4 | Simulation service | `validateInput` + `runSimulation`, curated matching, `not-modeled` honesty path, provenance | ✅ done |
| M5 | Scientific test suite | 612/612 Vitest tests across 26 files, including seven tutorial seeds, deterministic engine outputs, conservation under random operations, and fallback honesty; 41 browser journeys run separately | ✅ done |
| M6 | UI shell & state | Layout/nav (9 sections), i18n, design tokens, zustand store, IndexedDB storage | ✅ done |
| M7 | 3-view lab workspace | Laboratory + Molecules + Analysis on one versioned state; guided/free/challenge modes; quiz | ✅ done |
| M8 | Supporting pages | Home, Experiment Library + detail, Periodic Table, Chemical Explorer, Calculators (7), Learning, My Experiments, About | ✅ done |
| M9 | Save + report | Save/reopen sessions (IndexedDB); printable/PDF virtual report | ✅ done |
| M10 | Quality gates | `tsc` clean, eslint 0, 612/612 tests, `next build`, and 41/41 real-browser journeys | ✅ done |
| M11 | Documentation set | README, ARCHITECTURE, PLAN, STATUS, VALIDATION, DATA_SOURCES, SECURITY, TESTING, CHANGELOG, .env.example | ✅ done |
| M12 | Deployment | Phase-5 baseline promoted to Vercel; production deploys follow the `main`-branch PR workflow | ✅ baseline promoted |
| M13 | Pull request | PR #15 opened from the active branch to `main` after branch QA | ✅ opened |
| M14 | Tutorial + particle follow-up | Engine-derived 2D particle schematic + three Start-seeded tutorials for carbonate gas, metal + water, and generated single displacement | ✅ implemented + QA passed |
| M15 | Laboratory operations | Pour, combine, stir, measure, heat, cool, set temperature, empty and repeat; every operation updates the bench, impossible ones are refused, mass and amounts are conserved; two containers prepared independently and combined end to end; no reaction results invented | ✅ implemented + QA passed |

## Scope decisions (consequential)

1. **Chemistry only.** Physics/Biology are registry-declared `planned` engines rendered as
   "coming later" — required by the blueprint; nothing is faked.
2. **Seven tutorial seeds across six modeled reaction families.** The original four
   demonstrations remain; three new seeds cover carbonate gas evolution, the generated
   Ca + water rule, and the generated Ni + CuSO₄ single-displacement rule. The Ni path stays
   explicitly educational-approximation; every Start uses the shared workbench seed helper.
3. **Deterministic engine, no LLM/numeric guessing** at runtime. Unmatched inputs → `not-modeled`.
4. **Local-only persistence** (IndexedDB) — no backend, no accounts, no tracking.
5. **PDF = browser print** (report page + `@media print`) — no paid export service.
6. **Bangla/English** i18n infrastructure with per-key fallback (full en, partial bn, extensible).
7. **Mobile-usable**: responsive down to ~360 px; periodic table scrolls horizontally with a
   search/filter path so tiny cells are never the only interaction.
8. **3D is optional**: 2D SVG bench is the default (accessibility + low-end devices);
   R3F ball-and-stick loads on demand with WebGL probing.

## Deferred (honestly)

- Physics/Biology engines (registry-ready, not implemented).
- Full Bangla translation of every dynamic engine string (infrastructure present; key
  strings translated; engine messages are English with i18n hooks documented).
- Kinetics/equilibrium/activity models (stated in `limitations` everywhere they apply).
