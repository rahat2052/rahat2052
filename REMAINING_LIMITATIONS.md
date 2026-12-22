# REMAINING LIMITATIONS — UVSL after Phase 7

Honest inventory of what is **not** fully implemented or not fully verifiable
after the Phase-7 audit. Nothing here is hidden from users of the app where it
affects them; the app states these boundaries in-product (honest status cards,
"not modeled" outcomes, engine badge).

## 1. Scope gaps (intentional, not bugs)

1. **No physics engine.** Kinematics, mechanics, waves, optics, electricity,
   thermodynamics, and fluids are listed as extension points only. Home and
   library cards say *"Planned — not implemented yet"*; nothing is faked.
2. **No biology engine.** Cells/genetics/ecology cards carry the same honest
   treatment.
3. **Chemistry model boundaries** (see `SCIENTIFIC_VALIDATION.md`): curated
   reactions only for `validated` status; no kinetics/equilibrium solver; ideal
   gases; additive dilution without activity coefficients; temperature-bounded
   aqueous model (0–100 °C). Non-curated combinations report
   `educational-approximation` or "no reaction modeled" instead of inventing
   results.
4. **Local-first, single user.** Sessions live in browser IndexedDB only —
   no accounts, no cloud sync, no cross-device recovery. Clearing site data
   deletes sessions (the export/report flow is the manual backup).

## 2. Technical limitations

5. **Unknown `/report/[id]` cannot return a server-side 404.** Report data
   exists only in the visitor's browser, so the server cannot know which ids
   are valid; the route streams its shell with HTTP 200 and renders an honest
   in-page "report not found" state (Phase-7 tests assert this). Unknown
   *experiment* ids (server-enumerable) **do** return real 404s via
   `src/proxy.ts`.
6. **CSP still allows `'unsafe-inline'`** for scripts/styles (Next.js app
   router emits inline bootstrap scripts; a nonce-based CSP would require
   deeper integration). `'unsafe-eval'` is confined to non-production builds.
   No `dangerouslySetInnerHTML` exists anywhere in `src/`, and XSS probes are
   regression-tested.
7. **Periodic table keyboard model is Tab-through, not arrow-key grid
   navigation.** All 118 cells are focusable buttons with full accessible
   names and correct grid/row/cell ARIA structure, but roving-tabindex
   arrow-key movement (APG grid pattern) is not implemented.
8. **Bundle size.** First load ≈ 310–346 KB wire (gzip) / ~1.2 MB raw across
   ~35–45 requests; within the audit's 2 MB budget but not tiny — no route-level
   code-splitting optimisation pass was in scope for Phase 7.
9. **Print-to-PDF only.** The report has a verified print stylesheet; the
   "Export report (PDF)" action relies on the browser's print dialog — there
   is no server-side PDF generator.

## 3. Verification boundaries

10. **Chromium-only testing.** All browser verification (41 journeys + 51
    audit checks) runs headless Chromium (`@sparticuz/chromium`). Safari,
    Firefox, and physical Android/iOS devices were not exercised; CSS uses
    standard features but cross-browser QA remains outstanding. Touch checks
    use CDP touch emulation (real-gesture physics like palm rejection are out
    of scope).
11. **WCAG 2 A/AA, not AAA.** axe-core runs with `wcag2a/aa` + `wcag21a/aa`
    tags on 9 static routes plus one rich dynamic state (`/lab` with an active
    reaction). Not covered: every transient UI state (dialogs mid-animation,
    every locale's every screen), screen-reader listening tests, AAA rules,
    and cognitive-audit guidelines.
12. **Performance measured in-sandbox.** Numbers reflect this container's
    loopback production server; real-world latency, CDN behaviour, and
    low-end Android device performance are not measured. Headless Chrome's
    Resource Timing reported zero byte sizes here, so transfer sizes come from
    CDP counters (documented in the audit script).
13. **Security review is automated, not a pentest.** Headers, dependency
    audit (`npm audit` → 0), XSS probes, and a secret-scan of delivered HTML
    pass; no manual penetration testing or third-party review was performed.
14. **Audit fixtures leave residue.** Running the audit saves demo sessions
    (e.g. "Phase7 workflow …") into the test browser profile's IndexedDB —
    harmless, but reruns accumulate entries.

## 4. Not claimed

Per the Phase-7 acceptance rule, **100% completion is not claimed.** Every
feature required by the specified workflow is implemented and verified
end-to-end, and every defect found in Phase 7 is fixed and re-tested — but the
genuine limitations above remain and are the reason the completion matrix
marks physics/biology ❌ and several rows ⚠️.
