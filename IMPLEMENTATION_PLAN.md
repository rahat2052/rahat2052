# Implementation Plan

Updated: 2026-12-18

Branch: `arena/6c10c705-rahat2052`

## Governing constraints

The attached Universal Virtual Science Lab blueprint is the product and quality baseline. Preserve the working React + strict TypeScript + Vite stack and the validated chemistry rules. Scientific correctness, honest model boundaries, Android usability, and working existing workflows take priority over visual effects. Physics, Biology, arbitrary reaction prediction, and molecular dynamics remain future work unless genuinely implemented and tested.

## Baseline audit

- Dependency tree, strict TypeScript, 76 Vitest tests, and production build pass.
- No lint script or deployment configuration exists.
- Existing strengths: deterministic curated chemistry engine, nine guided experiments, ten calculators, 118-element reference, bilingual learning content, organic structure explorer, local save/reopen, PDF/print reports, responsive dialogs, local fonts, and desktop/Android browser coverage.
- Gaps: Chemical Explorer page, explicit two-container transfers, duplicate action, IndexedDB persistence, application error boundary, common engine registry, explicit synchronized workspace views, formal challenge/free modes, optional 3D scene, accessibility/performance reports, required handoff documents, and hosting configuration.

## Milestones

### M1 — Audit and documentation baseline

- [x] Read the complete blueprint and inspect the repository.
- [x] Run dependency, type, unit, and build baselines; record missing lint/deployment tooling.
- [ ] Create all required documentation and safe environment placeholders.
- [ ] Keep this plan and `IMPLEMENTATION_STATUS.md` current after every increment.

### M2 — Application shell and learning workflows

- [x] Add a common versioned engine registry with Chemistry implemented and Physics/Biology explicitly planned.
- [ ] Add an application error boundary and useful recovery UI; recovery-browser verification remains.
- [x] Add a real Chemical Explorer backed by the existing chemical, reaction, and experiment records.
- [x] Add explicit Laboratory / Molecules / Analysis workspace controls without resetting session state.
- [x] Formalize guided, free-exploration, and conceptual challenge workflows using real experiment content and quizzes.
- [x] Add unit and real-browser regression coverage.

### M3 — Equipment and local session persistence

- [x] Implement tap-based two-vessel aliquot transfer with capacity checks, concentration/mass conservation, and explicit pre-reaction/uniform-mixture limits.
- [x] Preserve both vessel snapshots when switching, saving, reopening, and duplicating sessions.
- [x] Add saved-experiment duplication.
- [x] Add versioned IndexedDB persistence with localStorage migration/fallback.
- [x] Include secondary-vessel contents and transfer limitations in reports.
- [x] Add conservation, validation, persistence, and browser tests.

### M4 — Hybrid visualization, accessibility, and performance

- [ ] Keep the existing lightweight 2D laboratory as default.
- [ ] Add a lazily loaded, disposable Three.js scene only if it can be integrated without weakening the 2D fallback; otherwise record the blocker precisely.
- [ ] Drive every visual property from the same experiment result and provide reduced-motion/mobile quality controls.
- [ ] Run accessibility and performance audits, fix feasible regressions, and record measured outcomes honestly.
- [ ] Re-run desktop, tablet, and Android workflows.

### M5 — Final verification and delivery

- [ ] Run all unit, integration, browser, scientific, font/data, type, build, audit, PDF, accessibility, and performance checks feasible in the sandbox.
- [ ] Complete architecture, scientific validation, security, testing, changelog, status, and deployment documentation.
- [ ] Add static-hosting configuration and CI without disabling security protections.
- [ ] Verify a local production preview. Deploy externally only if an authorized integration already exists; otherwise document the exact external permission required and do not invent a live URL.

## Reversible technical decisions

- Preserve Vite rather than migrating to Next.js; the existing stack is sound and a migration would add risk without scientific benefit.
- Use native IndexedDB rather than adding a persistence dependency.
- Use SVG for conceptual molecular diagrams; do not label them molecular dynamics.
- Use local/demo functionality without accounts or a paid backend.
- Prepare static hosting for a conventional CDN/static host; no cloud credentials are present in the repository audit.
