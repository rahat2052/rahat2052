# Implementation Plan

Master blueprint: build a web-based Hybrid Virtual Science Lab autonomously —
audit → document → implement → test → fix → deploy.

## Milestones

| # | Milestone | Acceptance criteria | Status |
| --- | --- | --- | --- |
| M1 | Audit & scaffold | Repo audited; Next.js 16 + TS + Tailwind + vitest scaffolded; deps installed | ✅ done |
| M2 | Chemistry engine core | Formula parser, molar mass, rational equation balancer, stoichiometry, pH, gas laws — unit-tested | ✅ done |
| M3 | Curated datasets | 118 elements, 8 compounds w/ safety, 9 equipment, 4 reactions, 4 experiment templates | ✅ done |
| M4 | Simulation service | `validateInput` + `runSimulation`, curated matching, `not-modeled` honesty path, provenance | ✅ done |
| M5 | Scientific test suite | 106 tests: formula/equation/stoichiometry/ph-gas + 4 required experiment regressions | ✅ done |
| M6 | UI shell & state | Layout/nav (9 sections), i18n, design tokens, zustand store, IndexedDB storage | ✅ done |
| M7 | 3-view lab workspace | Laboratory + Molecules + Analysis on one versioned state; guided/free/challenge modes; quiz | ✅ done |
| M8 | Supporting pages | Home, Experiment Library + detail, Periodic Table, Chemical Explorer, Calculators (7), Learning, My Experiments, About | ✅ done |
| M9 | Save + report | Save/reopen sessions (IndexedDB); printable/PDF virtual report | ✅ done |
| M10 | Quality gates | `tsc` clean, `eslint` 0 errors, 106/106 tests, `next build` succeeds | ✅ done |
| M11 | Documentation set | README, ARCHITECTURE, PLAN, STATUS, VALIDATION, DATA_SOURCES, SECURITY, TESTING, CHANGELOG, .env.example | ✅ done |
| M12 | Deployment | Deploy via available integration (Vercel); verify live URL honestly | in progress |
| M13 | Pull request | PR of the branch to `main` | pending |

## Scope decisions (consequential)

1. **Chemistry only.** Physics/Biology are registry-declared `planned` engines rendered as
   "coming later" — required by the blueprint; nothing is faked.
2. **Four required demo experiments** exactly as specified: HCl+NaOH; H₂SO₄+2NaOH;
   AgNO₃+NaCl→AgCl(s); Zn+2HCl→ZnCl₂+H₂. Each has a tested reference input.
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
- E2E browser tests (no browser binary in the build sandbox; unit + build + HTTP smoke
  checks instead — see TESTING.md).
- Kinetics/equilibrium/activity models (stated in `limitations` everywhere they apply).
