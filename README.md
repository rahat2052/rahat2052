# Universal Virtual Science Lab (UVSL)

An interactive hybrid virtual laboratory for science education. The initial discipline is
**Chemistry**, with a deterministic engine that calculates real results — never mockups.
Physics and Biology are honest "coming later" stubs (no simulated behavior is faked).

> **This is a virtual educational environment. Nothing here is a real laboratory measurement.**

## Features

- **ONE open-ended 2D laboratory workbench** (the whole app is the lab):
  - Place, select and **drag** 15 reusable equipment items; per-container
    contents, temperature and volume
  - **Searchable chemical inventory** (68 sourced compounds: acids, bases, salts,
    metals, indicators, solvents, oxides and organics) with formula, molar mass, state,
    solubility, safety and model data
  - **Add** solids (g/mol), solutions (M × mL) or liquids (mL)
  - **Laboratory operations**: pour a chosen volume, combine containers, stir and
    dissolve, read volumes off each vessel's own scale, heat, cool, set a temperature,
    filter, titrate, empty, and **repeat** any of them. Impossible operations are refused
    with the reason, mass and amounts are conserved, and every step is written in a lab
    notebook ([docs/LAB_OPERATIONS.md](docs/LAB_OPERATIONS.md))
  - Substances **react when they meet**: products replace reactants in the
    container, gas escapes, the temperature changes — and the change is **played
    out over a couple of seconds** on the bench (colour, precipitate settling,
    rising gas, climbing temperature) before the settled numbers take over.
    The pace is a display pace, not a rate law: the panel says so in both
    languages ([docs/REACTION_PROGRESS.md](docs/REACTION_PROGRESS.md))
  - **Undo/redo**; save & reopen locally
  - **Right properties panel** + **bottom analysis panel** (live volume,
    temperature, pH, color chips + observations, calculated quantities,
    warnings, limitations); a particle mini-view uses engine product/unreacted moles and
    phase data for schematic scaled dots, with a bilingual note (never a literal particle
    count); mobile uses collapsible bottom sheets
- **Chemistry Engine** (`chem-sim/1.1.0`): exact rational equation balancing,
  stoichiometry, limiting reagent, concentration/dilution, pH models (incl.
  weak acids/bases, buffers and salt hydrolysis), ideal gas law, enthalpy-based
  temperature rise, Ksp precipitation, acid–base indicator colors — the engine
  evaluates **actual container contents** (subset matching). Unsupported
  combinations are reported as `no-reaction`/`not-modeled` with explicit
  warnings — **never guessed, never fabricated**.
- **Experiment Library** — 7 guided seeds across 6 modeled reaction families. Starts seed
  actual inputs into the workbench; results are recomputed from container contents:
  1. HCl + NaOH neutralization (curated, validated)
  2. H₂SO₄ + 2NaOH neutralization (curated, validated)
  3. AgNO₃ + NaCl → AgCl(s) precipitation (curated, validated)
  4. Zn + 2HCl → ZnCl₂ + H₂ (curated, validated)
  5. Na₂CO₃ + HCl → CO₂ (curated, validated gas evolution)
  6. Ni + CuSO₄ (generated `rule-disp-ni-cuso4`, educational approximation)
  7. Ca + H₂O (generated `rule-water-ca`, validated rule; no temperature rise claimed)
- **118-element periodic table** (search, category filter, detail panel)
- **Chemical Explorer** — curated inventory with GHS-style safety data and sources
- **7 scientific calculators** — molar mass, moles, molarity, dilution, pH, stoichiometry,
  ideal gas law (all delegate to the same engine modules the simulation uses)
- **Learning Center** — concept notes, verified worked examples, glossary
- **Save & reopen** experiments (IndexedDB, local-only) and **printable/PDF virtual reports**
- **Bangla/English i18n** infrastructure (English source of truth, fallback per key)
- **Mobile-usable** — responsive layout tested against ordinary Android phone viewports

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
```

Other commands:

```bash
npm test           # 675 unit tests
npx vitest run      # full suite: 760 tests (675 unit + 85 integration; 40 files)
npm run test:browser  # 42 real-Chromium journeys (needs `npm run build` + start)
npm run test:workflow # the lab workflow with real clicks and taps (same server)
npm run test:animation # the reaction being played out, sampled every 100 ms (same server)
node scripts/phase7-audit.mjs  # 52 checks: layout, touch, accessibility, security (same server)
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
npm run build      # production build (next build)
```

## Documentation

| Document | Contents |
| --- | --- |
| [PROJECT_PROGRESS.md](PROJECT_PROGRESS.md) | Latest work: root causes, what works now, test results, limitations |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Layers, data flow, state, rendering decisions |
| [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) | Milestones and acceptance criteria |
| [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) | What is done / in progress / deferred |
| [docs/LAB_OPERATIONS.md](docs/LAB_OPERATIONS.md) | Every bench operation: effect, limits, model assumptions and their error |
| [docs/REACTION_PROGRESS.md](docs/REACTION_PROGRESS.md) | How a reaction is played out in real time: the two engine answers, the pace, reduced motion |
| [docs/SCIENTIFIC_VALIDATION.md](docs/SCIENTIFIC_VALIDATION.md) | Equations, assumptions, test-verified reference values |
| [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) | Dataset provenance and licenses |
| [docs/SECURITY.md](docs/SECURITY.md) | Data handling, privacy, threat notes |
| [docs/TESTING.md](docs/TESTING.md) | Test strategy and how to run |
| [CHANGELOG.md](CHANGELOG.md) | Release history |

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · zustand · vitest
(puppeteer-core + @sparticuz/chromium for real-browser journeys).

## License & attribution

Element data derived from the Bowserinator Periodic-Table-JSON dataset (CC BY-SA 3.0) —
see [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md). Reaction data follows standard textbook
references listed there.
