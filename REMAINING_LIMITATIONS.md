# REMAINING LIMITATIONS — UVSL after Phase 7

Honest inventory of what is **not** fully implemented or not fully verifiable
after the Phase-7 audit and the post-merge hardening round (arrow-key grid
navigation, real404s for malformed report ids, share-link restore). Nothing
here is hidden from users of the app where it affects them; the app states
these boundaries in-product (honest status cards, "not modeled" outcomes,
engine badge).

## 1. Scope gaps (intentional, not bugs)

1. **No physics engine.** Kinematics, mechanics, waves, optics, electricity,
   thermodynamics, and fluids are listed as extension points only. Home and
   library cards say *"Planned — not implemented yet"*; nothing is faked.
2. **No biology engine.** Cells/genetics/ecology cards carry the same honest
   treatment.
3. **Chemistry model boundaries** (see `SCIENTIFIC_VALIDATION.md`): curated
   reactions only for `validated` status; no kinetics (item 4) and equilibrium only
   through the pH/Ksp models that are pinned by tests; ideal
   gases; additive dilution without activity coefficients; temperature-bounded
   aqueous model (0–100 °C). Non-curated combinations report
   `educational-approximation` or "no reaction modeled" instead of inventing
   results.
4. **No kinetics.** A reaction is still settled in one engine step: no rate law,
   no rate constant, no concentration–time curve. The bench *plays* the change out
   over 0.9–4.2 s so it can be seen, but that window is a display pace between two
   engine answers, not a model of how fast the reaction is. The panel says so
   while it plays ([docs/REACTION_PROGRESS.md](docs/REACTION_PROGRESS.md)).
5. **Local-first, single user.** Sessions live in browser IndexedDB only —
   no accounts, no cloud sync, no cross-device recovery. Clearing site data
   deletes sessions (the export/report flow is the manual backup).

## 2. Technical limitations

6. **Unknown *well-formed* `/report/[id]` cannot return a server-side 404.**
   Report data exists only in the visitor's browser, so the server cannot
   know which ids are valid; the route streams its shell with HTTP 200 and
   renders an honest in-page "report not found" state (Phase-7 tests assert
   this). *Malformed* report ids (anything that is not an `exp-`/`ws-` id)
   now return a real HTTP 404 from `src/proxy.ts`, as do unknown
   *experiment* ids (server-enumerable).
7. **CSP still allows `'unsafe-inline'`** for scripts/styles (Next.js app
   router emits inline bootstrap scripts). A nonce-based CSP was evaluated
   after Phase 7 and rejected for now: Next.js can only apply nonces during
   **dynamic** rendering (`next/dist/docs/app/guides/content-security-policy.md`),
   while every route here is statically rendered for the performance
   budgets — enabling nonces would mean giving up static generation.
   `'unsafe-eval'` is confined to non-production builds.
   No `dangerouslySetInnerHTML` exists anywhere in `src/`, and XSS probes are
   regression-tested.
8. **Bundle size.** First load ≈ 310–346 KB wire (gzip) / ~1.2 MB raw across
   ~35–45 requests; within the audit's 2 MB budget but not tiny — no route-level
   code-splitting optimisation pass was in scope for Phase 7.
9. **Print-to-PDF only.** The report has a verified print stylesheet; the
   "Export report (PDF)" action relies on the browser's print dialog — there
   is no server-side PDF generator.

## 3. Verification boundaries

10. **Chromium-only testing.** All browser verification (42 journeys + 52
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
14. **Audit sessions live in an ephemeral per-run browser profile.** The
    headless Chromium started by the test scripts gets a fresh
    `--user-data-dir` on every run (verified: a marker written in one run is
    absent in the next), so demo saves (e.g. "Phase7 workflow …") are
    visible during a run by design — S9 reads them — and disappear with the
    profile. Nothing accumulates across runs and nothing touches the user's
    real browser profile.

## 4. Not claimed

Per the Phase-7 acceptance rule, **100% completion is not claimed.** Every
feature required by the specified workflow is implemented and verified
end-to-end, and every defect found in Phase 7 is fixed and re-tested — but the
genuine limitations above remain and are the reason the completion matrix
marks physics/biology ❌ and several rows ⚠️.
