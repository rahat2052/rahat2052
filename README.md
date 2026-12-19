# Universal Virtual Science Lab (UVSL)

An interactive hybrid virtual laboratory for science education. The initial discipline is
**Chemistry**, with a deterministic engine that calculates real results — never mockups.
Physics and Biology are honest "coming later" stubs (no simulated behavior is faked).

> **This is a virtual educational environment. Nothing here is a real laboratory measurement.**

## Features

- **Virtual Lab workspace** with three synchronized views over one versioned experiment state:
  - **Laboratory** — 2D SVG bench (glassware, liquid levels, bubbles, precipitate, thermometer)
  - **Molecules** — curated 2D structural diagrams + optional 3D ball-and-stick viewer (WebGL)
  - **Analysis** — balanced equations, quantities with derivations, pH, temperature, warnings,
    limitations, provenance
- **Chemistry Engine** (`chem-sim/1.0.0`): exact rational equation balancing, stoichiometry,
  limiting reagent, pH models, ideal gas law, enthalpy-based temperature rise — every result
  carries assumptions, validity range, and source provenance. Unsupported combinations are
  reported as `not-modeled`, never guessed.
- **Experiment Library** — 4 validated demonstration experiments:
  1. HCl + NaOH neutralization
  2. H₂SO₄ + 2NaOH neutralization
  3. AgNO₃ + NaCl → AgCl(s) precipitation
  4. Zn + 2HCl → ZnCl₂ + H₂ (gas evolution)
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
npm test           # vitest unit suite (106 scientific + behavior tests)
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
npm run build      # production build (next build)
```

## Documentation

| Document | Contents |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Layers, data flow, state, rendering decisions |
| [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) | Milestones and acceptance criteria |
| [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) | What is done / in progress / deferred |
| [docs/SCIENTIFIC_VALIDATION.md](docs/SCIENTIFIC_VALIDATION.md) | Equations, assumptions, test-verified reference values |
| [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) | Dataset provenance and licenses |
| [docs/SECURITY.md](docs/SECURITY.md) | Data handling, privacy, threat notes |
| [docs/TESTING.md](docs/TESTING.md) | Test strategy and how to run |
| [CHANGELOG.md](CHANGELOG.md) | Release history |

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · zustand ·
three + @react-three/fiber (optional 3D) · vitest.

## License & attribution

Element data derived from the Bowserinator Periodic-Table-JSON dataset (CC BY-SA 3.0) —
see [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md). Reaction data follows standard textbook
references listed there.
