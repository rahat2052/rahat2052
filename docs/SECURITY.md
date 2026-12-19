# Security & Privacy

## Data handling

- **No backend.** This release has no API, no database server, and no account system.
- **Local-only storage.** Saved experiments and preferences live in the browser's IndexedDB
  (database `uvslab`, stores `saved-experiments` and `preferences`) with an in-memory
  fallback for private-mode/test environments. Nothing is transmitted anywhere.
- **No tracking, no analytics, no cookies** set by this application.
- **No secrets in the repo.** `.env.example` documents the (empty) configuration surface;
  no credentials are committed. `.env*` files are gitignored except `.env.example`.

## Input handling

- User inputs (amounts, formulas, equations) are validated by `validateInput` and the
  formula/equation parsers before any computation. Non-finite/negative amounts, unknown
  compounds, out-of-range temperatures, and model-version mismatches are rejected with
  explicit messages — never coerced.
- Parsers are recursive-descent with bounded input handling (no `eval`, no regex backtracking
  on unbounded input, no dynamic code execution).
- All rendering is React text/attribute interpolation — no `dangerouslySetInnerHTML` anywhere
  in `src/`.

## Supply chain

- Dependencies installed from the npm registry with lockfile (`package-lock.json`).
- `npm audit` reported 0 vulnerabilities at install time.
- Build-time font fetching removed (system font stack) — no runtime calls to third-party CDNs.

## Abuse / safety posture (content)

- The app deliberately provides **no real-world synthesis instructions** for dangerous
  substances. Compound records carry `virtualOnly`/safety wording; hazard data exists to
  *teach* safety, not to enable harm.
- Gas-evolution copy explicitly warns against igniting H₂ (educational safety note).

## Reporting

If you discover a vulnerability, please open a GitHub issue on this repository (or contact
the maintainer privately via GitHub) rather than publishing exploits.
