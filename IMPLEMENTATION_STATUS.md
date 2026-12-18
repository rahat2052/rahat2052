# Implementation Status

Updated: 2026-12-18, after M2/M3 integrated verification

Branch: `arena/6c10c705-rahat2052`

## Status legend

- **Implemented and tested:** UI, logic, and relevant automated checks pass.
- **Implemented, validation limited:** working code exists but independent scientific, recovery, accessibility, or device validation is incomplete.
- **In progress:** active implementation increment.
- **Planned:** not implemented; no functional claim is made.
- **Blocked:** requires an external resource or permission not currently available.

## Current release

| Area | Status | Evidence / boundary |
|---|---|---|
| Curated chemistry calculations and reaction rules | Implemented and tested | 65 engine tests plus calculation tests; explicit rule scope and ideal-dilute assumptions |
| Four required demonstration reaction families | Implemented and tested | HCl/NaOH, H₂SO₄/NaOH, AgNO₃/NaCl, Zn/HCl browser and scientific coverage |
| Periodic table | Implemented, validation limited | All 118 elements appear; property coverage is incomplete and superheavy predictions are caveated |
| Guided experiments and calculators | Implemented and tested | Nine experiments and ten calculators; not general-purpose chemistry |
| Bilingual lessons and organic structure explorer | Implemented, validation limited | Seven lessons and eight recognition-only structures; sole linked experiment is `indicator-buffer`; disabled-answer visual polish and independent review remain |
| Laboratory / Molecules / Analysis views | Implemented and tested | Explicit shared-state controls preserve reagents/results; molecular graphics are conceptual SVG schematics, not dynamics |
| Guided, free, and conceptual challenge entry modes | Implemented and tested | Real experiment presets and conceptual quizzes; challenge mode is not an adaptive assessor |
| Chemical Explorer | Implemented and tested | 25 curated bench records, synonym/formula search, hazards, source-status labels, real reaction/experiment links, and add-to-lab; not a complete compound database |
| Versioned engine registry | Implemented and tested | Chemistry is runnable; Physics/Biology descriptors are explicitly planned and are not routed through the Chemistry solver |
| Application error boundary | Implemented, validation limited | Recovery UI exists; deliberate render-failure/recovery browser verification remains |
| Two-vessel transfers and independent results | Implemented and tested | Conservation/capacity/unit tests and Chromium workflows; uniform-mixture aliquots only, with no settling, phase separation, or post-reaction reconstruction |
| Save, reopen, reset, duplicate, PDF and print | Implemented and tested | Independent record/reagent IDs; legacy records remain readable; primary and secondary conditions/results are reported separately |
| IndexedDB session persistence | Implemented and tested | Native IndexedDB snapshot store, validated records, localStorage migration/cache, ordered writes, and forced-unavailable fallback verified in Chromium; no cloud sync |
| Android dialogs and touch workflows | Implemented and tested | Real Chromium touch context at 360×800, seven-item navigation, Explorer and transfer overflow checks |
| Optional 3D laboratory | Planned | Existing default is lightweight 2D SVG; no WebGL dependency has been added |
| Physics and Biology engines | Planned | No functional claim; no empty placeholder engines |
| Accessibility and performance audits | In progress | Manual keyboard/focus checks exist; comprehensive audit and measured performance report remain |
| Required handoff/security/testing documents | In progress | Plan, status, and architecture exist; validation, security, testing, changelog, environment, and deployment documents remain |
| External deployment | Blocked pending integration | No hosting credential or authorized deployment configuration found; no deployment attempted |

## Latest verification evidence

- `npx tsc --noEmit`: passed after the integrated M2/M3 changes.
- `npm test`: **91/91 passed** in 7 files (engine 65, transfers 5, calculations 6, learning 5, registry 4, Chemical Explorer 3, saved-record validation 3).
- `npm run test:browser`: passed in **233.057 s**, including original desktop/Android workflows plus Explorer, synchronized views, learning modes, transfers, duplication, IndexedDB/fallback, secondary PDF, fonts, Bangla, and overflow checks.
- `npm run build`: passed; **1,884 modules** transformed in **7.33 s**.
- `npm audit` and `npm audit --omit=dev`: **0 vulnerabilities** each.
- Direct neutralization PDF: one nonblank page, 2,875 extracted characters. Print PDF: two nonblank pages, 1,343 and 900 characters. Two-vessel PDF: one nonblank page, 2,485 characters; rendered and visually reviewed with separate primary/secondary quantities and no result claimed after transfer.
- Lint: no script configured; do not report lint as passing.

## Next action

Verify error-boundary recovery, finish Organic recognition polish, run accessibility/performance audits, decide whether optional 3D can be added without weakening the 2D fallback, complete required documents/static-hosting preparation, and verify a local production preview. External deployment remains unauthorized.
