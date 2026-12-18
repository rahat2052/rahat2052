# Architecture

## System shape

Lumen is a local-first React 19 + strict TypeScript + Vite single-page application. The initial discipline is Chemistry. There is no backend, account system, database server, or runtime API dependency. Non-lab pages and PDF export are lazy-loaded.

```text
UI pages / accessible shared components
                |
        AppContext session state
                |
     versioned discipline engine registry
                |
     Chemistry engine + curated versioned data
                |
  Laboratory SVG / conceptual molecules / analysis / reports
                |
       IndexedDB with localStorage fallback
```

## Source map

- `src/types/chemistry.ts`: chemical, reaction, experiment, result, and saved-session contracts.
- `src/chemistry/`: deterministic formula, equilibrium, stoichiometry, reaction, and two-vessel aliquot calculations independent of rendering.
- `src/data/`: curated chemicals, explicit reaction rules, experiments, lessons, organic structures, element JSON, and editorial notes.
- `src/lib/AppContext.tsx`: primary/secondary vessel session state, navigation, progress, reports, and persistence coordination.
- `src/lib/database.ts`: native IndexedDB schema and atomic saved-snapshot transactions.
- `src/lib/savedExperiments.ts`: runtime record validation, cache filtering, and IDB/cache migration merge rules.
- `src/components/`: laboratory, inventory, analysis, conceptual molecular view, dialogs, and reports.
- `src/pages/`: lazy-loaded periodic table, experiments, calculators, learning, chemical reference, and saved reports.
- `src/engines/`: common engine descriptors/registry; only disciplines with real implementations are registered as runnable.
- `scripts/`: reproducible data/font maintenance and real-Chromium verification.

## State and synchronization

The primary reagent measurements, vessel, initial temperature, and latest `SimulationResult` form the main bench session. A versioned secondary `VesselState` independently stores its own reagents, equipment, initial temperature, and result. Laboratory colors, fill, bubbles, precipitates, tool readouts, molecular schematics, analysis values, and reports consume the primary state; renderers do not choose scientific outcomes. Editing a measurement or condition invalidates the previous result. View switching does not reset the session.

Transfers use a pure calculator that scales every source reagent by the same volume fraction, combines identical solutions by amount-weighted concentration, rejects excess volume/capacity, and leaves inputs unchanged on failure. Both results are invalidated after transfer. Swapping exchanges contents, equipment, temperature, and result together. The model does not reconstruct reaction products back into reactants and does not simulate settling or phase separation.

Saved sessions are versioned records. Legacy records without newer optional fields remain readable as primary-vessel sessions. Missing scientific values are `null`/unavailable rather than zero. Duplication creates new record and reagent IDs and deep-copies results.

## Scientific boundaries

- Reaction products come only from explicit structured rules. Unsupported mixtures receive no invented products.
- Stoichiometry is deterministic; pH, temperature, gas, indicator, and precipitation outputs use disclosed educational approximations and limited domains.
- Molecular drawings are explanatory schematics, not quantum calculations, molecular dynamics, or quantitative particle counts.
- Physics and Biology require discipline-appropriate future engines. They are not routed through the Chemistry solver.

## Persistence and privacy

Experiment sessions and progress remain on the user's device. IndexedDB is the preferred session store when available, with localStorage migration/fallback for private or unsupported contexts. Records are runtime-validated before use; valid cached records survive malformed neighbors. Startup merges database and cache records by ID, and snapshot writes are serialized in invocation order. The UI reports whether IndexedDB or fallback storage actually activated. No personal account, analytics service, or cloud sync is claimed. PDF export is generated locally.

## Rendering and devices

The default laboratory is lightweight SVG and remains usable without WebGL. Any optional 3D scene must be lazy-loaded, disposed correctly, reduced on mobile/reduced-motion devices, and fall back to the same 2D session view. Dialogs portal to `document.body`, trap focus, restore focus, and use viewport-bounded mobile sizing.

## Deployment shape

The production artifact is static HTML/CSS/JavaScript/fonts/data. It can be hosted on a static CDN with SPA fallback. No environment variable is required for the local demo. External hosting, custom domains, accounts, and paid services require separate authorization.
