# Lumen — Virtual Science Lab

Lumen is a responsive React + TypeScript chemistry learning app. It combines a rule-based virtual reaction bench, a 118-element reference, guided investigations, bilingual lessons, scientific calculators, and locally saved reports.

**Lumen is an educational simulation, not a real-world handling guide or a general chemistry predictor.** Real laboratory work requires institutional risk assessment, current Safety Data Sheets (SDS), training, suitable PPE, ventilation, and supervision.

## Included

- Virtual bench with an explicitly limited chemical inventory, vessel-capacity checks, balanced reaction rules, limiting-reagent ties, selected safety interlocks, pH/indicator estimates, ideal-gas volumes, and adiabatic temperature estimates.
- Nine guided experiments with virtual-only procedures and knowledge checks.
- Searchable 118-element periodic reference with atomic-mass basis labels, predicted-property caveats, and editorial uses/hazard prompts.
- Ten calculators for quantities, stoichiometry, solutions, gases, equation balancing, and related topics.
- Seven English/Bangla lessons and a draft HSC topic map. Bangla coverage is partial outside lessons and guided content; much of the laboratory, periodic reference, calculators, and reports remains English.
- An organic foundations explorer with eight condensed structures, bilingual recognition notes, and self-checks. It teaches structure recognition, not organic reaction or mechanism prediction.
- Browser-local experiment storage and learning progress, light/dark themes, responsive navigation, accessible dialogs, Unicode print reports, and on-demand jsPDF export.
- Local font assets; the running app does not require Google Fonts or another third-party font service.

## Run locally

Requirements: Node.js 22 (recommended), npm, and a modern browser. Python is needed only for the optional data/font maintenance scripts.

```bash
npm ci
npm run dev
```

Vite listens on `0.0.0.0`; open the local URL printed by the server. For a production build:

```bash
npm run build
npm run preview
```

Non-lab pages and the PDF exporter are lazy-loaded. No backend, account, API key, or runtime data download is required.

## Verification

```bash
npm test                 # Vitest unit/conservation tests
npx tsc --noEmit         # strict TypeScript check
npm run build            # TypeScript + optimized Vite build
npm audit                # dependency advisory review
```

With the development server running on port 5173:

```bash
npm run test:browser
```

The real-Chromium smoke test covers bench construction, equimolar limiting-reagent ties, a guided zinc–hydrogen investigation, a blocked hypochlorite/acid mixture, save/reopen, PDF download, print-media output, all 118 element tiles, calculators, lesson progress, local fonts, Bangla rendering, dark theme, and dialog focus. It also exercises both organic lessons, the eight-compound explorer, answer revelation, saved explorer scores, the acetate-buffer link, and English/Bangla explorer interactions. An Android 360×800 touch context also checks every navigation destination, viewport-bound chemical/procedure/lesson/organic dialogs, focus restoration, mobile report and explorer layouts without horizontal overflow, and page-level overflow/disclosures. Set `BASE_URL` or `CHROMIUM_PATH` to override the defaults. Screenshots and test PDFs are written to the ignored `screenshots/` directory.

The browser test uses `playwright-core` directly and the development-only `@sparticuz/chromium` package; it does not require a separate Playwright test runner.

## Reproducible element data

The generated files are committed, so normal development does not need Python or network access. To verify them against the pinned public sources:

```bash
npm run data:check
```

To regenerate `src/data/elements.json` and copy the source licenses:

```bash
npm run data:generate
```

Both generators use only the Python standard library. Offline verification can use existing source checkouts and the pinned Mendeleev wheel:

```bash
python3 scripts/validate_elements.py \
  --primary-dir /path/to/Periodic-Table-JSON \
  --oxidation-dir /path/to/periodic-table \
  --mendeleev-wheel /path/to/mendeleev-1.4.0-py3-none-any.whl \
  --check
```

The validator checks structure and reproducibility, compares selected values with Mendeleev, enforces the wheel SHA-256 online and offline, and writes a deterministic `DATA_VALIDATION.json`. Numeric disagreements are reported for review; they are **not** automatically overwritten or certified as errors. See [DATA_SOURCES.md](DATA_SOURCES.md) for pins, transformations, licenses, and the current review summary.

## Rebuild science-font subsets

The generated WOFF2 files and their licenses are already in `public/fonts/`; this step is optional. It requires Python 3.11+, `fonttools`, and `brotli`:

```bash
python3 -m pip install fonttools brotli
npm run fonts:build
```

Without `--source-dir`, the builder downloads the pinned Noto sources from `api.github.com`. For an offline rebuild, provide a directory containing the two upstream TTF files and two OFL files named in `scripts/build_science_fonts.py`:

```bash
npm run fonts:build -- --source-dir /path/to/font-sources
```

The builder asserts required equation arrows, triple-bond and subscript notation, superscripts, and Greek glyphs. Browser smoke tests also check that the science and Bangla fonts actually load; a successful `document.fonts.check()` alone is not treated as proof of glyph coverage.

## Project map

- `src/chemistry/` — calculation engine, reaction simulation, indicators, and tests.
- `src/data/` — element JSON, bench chemicals, reaction rules, experiments, bilingual lessons, organic structures, and editorial element notes.
- `src/components/` — laboratory, analysis, vessel, report, navigation, and shared accessible UI.
- `src/pages/` — lazy-loaded periodic, experiment, calculator, learning, and report pages.
- `src/lib/` — application state, local persistence, translation, reagents, and PDF reporting.
- `scripts/` — deterministic data validation/generation, font building, and browser smoke tests.
- `public/` — favicon, local science-font subsets, and third-party data/font license notices.

## Scientific and privacy scope

- Reaction coverage is limited to explicit structured rules. Unsupported mixtures receive no invented products; this does not prove that no real reaction can occur.
- Solution behavior assumes ideal-dilute chemistry and additive volumes. pH estimates use a 25 °C reference; selected equilibria are simplified.
- Temperature estimates ignore heat loss, reaction kinetics, boiling, and phase changes. Gas volumes use the ideal-gas approximation.
- Conservation tests check the bundled rules; they do not certify the underlying editorial reaction data against primary literature.
- Element values come from the pinned secondary sources documented in `DATA_SOURCES.md`. Missing values remain unavailable, and superheavy predictions are caveated rather than presented as direct measurements.
- Element uses and hazard prompts are concise editorial summaries, not exhaustive or individually source-certified SDS guidance.
- The HSC pathway is a draft educational topic map, not an official NCTB publication or endorsement. Verify it against the current syllabus and textbook edition.
- The organic explorer is a structure-recognition reference; it does not predict organic reactions, rates, or mechanisms. Its acetate link uses the separately disclosed ideal buffer model.
- Direct PDF download uses English/ASCII scientific notation for built-in font compatibility. Browser Print preserves the on-screen Unicode notation.
- Experiments, settings, and progress stay in this browser's `localStorage`; there is no cloud sync. Clearing site data removes them.
