# Data Sources

Every dataset in this repository records its provenance. Values shown in the app are
never fabricated; missing values render as "—".

## 1. Element data (periodic table)

| Field | Value |
| --- | --- |
| Dataset | **Bowserinator / Periodic-Table-JSON** |
| File | `data/raw/PeriodicTableJSON.json` (source of truth; 119 records, element 119 "Uue" excluded) |
| Generator | `scripts/generate-elements.mjs` → `src/data/elements.ts` |
| License | **CC BY-SA 3.0** (aggregates Wikipedia data) |
| Retrieved | 2026-12-18 |
| Coverage | All 118 elements (Z = 1–118): symbol, names (en/bn), standard atomic weight (or mass number), category, group/period, grid position (`wxpos/wypos` — 32-column layout with inline f-block), phase, electronegativity, melting/boiling point, density, electron configuration, shells, CPK color |
| Known gaps | Values absent in the source are stored as `null` and displayed as "—" (e.g. some densities, melt/boil points of unstable elements). `atomicMassDisplay` preserves source notation such as `[98]`. |

**License obligations:** CC BY-SA 3.0 requires attribution (this file) and share-alike for
derived databases. `src/data/elements.ts` is a generated transformation of the source and
remains under CC BY-SA 3.0.

## 2. Chemical compounds (curated inventory)

File: `src/data/compounds.ts` (68 records: names in English and Bangla, synonyms,
Hill formula, molar mass, physical state at ~25 °C, density and solubility where
recorded, GHS-inspired safety data, and per-record source ids)

| Field | Source basis |
| --- | --- |
| Molar masses | Computed by the engine formula parser from standard atomic weights; stored values cross-checked in tests (< 0.011 g/mol tolerance) |
| Density (g/cm³) | Pure solids/liquids from CRC physical-constants data (`s1-crc-handbook`); strong liquid reagents record the **concentrated reagent** density — HCl 1.19 (37 %, 12.1 M), HNO₃ 1.42 (70 %, 15.9 M), H₂SO₄ 1.84 (96–98 %, 18 M), HF 1.19 (49 %, 28.9 M), H₃PO₄ 1.71 (85 %, 14.8 M), HBr 1.49 (48 %, 8.8 M), NH₃(aq) 0.90 (14.5 M as NH₃), acetic acid 1.049 (17.4 M glacial). Gas-phase records (HCl) refer to their concentrated aqueous reagent. `null` where not recorded — e.g. dilute indicator solutions and brine of unstated strength, whose neat-liquid mole amounts cannot be derived honestly. Fills added 2026-12-22 (anhydrous basis, CRC-consistent reference values via Wikipedia infoboxes and matmake): KOH 2.044, BaCl₂ 3.856, CuSO₄ 3.60, FeCl₃ 2.90, ZnCl₂ 2.907, MgCl₂ 2.32, FeSO₄ 3.65, glucose 1.54, sucrose 1.587, urea 1.32. Ba(OH)₂ stays `null`: the commonly listed 3.743 is the monohydrate, not the anhydrous record |
| Acid/base class, Ka/Kb | Standard textbook values (strong acids/bases = complete dissociation; acetic Ka = 1.8×10⁻⁵) |
| Solubility (g/100 g water) | Standard solubility tables at ~20–25 °C; `null` where not recorded. Deliberately still `null` for CO₂, CaO, SiO₂ and urea, and for miscible liquids (solubility not applicable) |
| Solubility added 2026-12-22, all at 20 °C | KBr 65.85, KI 144.51, AlCl₃ 45.6, Al₂(SO₄)₃ 36.4, FeCl₂ 62.4, Pb(NO₃)₂ 52.22, NiCl₂ 55.3, ZnSO₄ 53.8 (`s6-solubility-table`, BOC Sciences table); Ba(OH)₂ 3.89 (Wikipedia table) |
| Solubility added 2026-12-22 (later pass) | NaBr 94.32 (25 °C), SnCl₂ 83.9 (hydrolyses in hot water), Mg(OH)₂ 0.0009 (18 °C) — Wikipedia infoboxes / CRC via PubChem (`s6-solubility-table`) |
| Strongest solution (`maxMolarity`, mol/L) | HCl 12.1, HNO₃ 15.9, H₂SO₄ 18, H₃PO₄ 14.8, CH₃COOH 17.4, NH₃ 14.5, HF 28.9, HBr 8.8 (`s7-reagent-strengths`); CO₂ 0.034 at 1 atm (`s8-henry-constants`: 3.4×10⁻⁴ mol/(m³·Pa) × 101 325 Pa) |
| Liquid range (`liquidRangeC`) | Water 0–100 °C, ethanol −114.1–78.2 °C, acetic acid 16.6–117.9 °C (CRC values as listed by PubChem and organicchemistrydata.org) |
| `insoluble` | Mg(OH)₂ (consistent with its Ksp in `rules/data.ts`) and SiO₂. A recorded solubility below 0.01 counts as insoluble too, such as Al(OH)₃ with 2.262×10⁻⁸ |
| GHS pictograms / hazard statements | GHS-inspired educational wording derived from public SDS hazard classes — **not** a substitute for an official SDS; placeholder pictograms are never shown as hazards |
| Source ids | `s1-crc-handbook`, `s2-iupac-goldbook`, `s3-rsc-chemedu`, `s4-solubility-products`, `s4-crc-activity-series`, `s5` to `s8` (see §4) |

## 3. Reactions & experiment templates

Files: `src/data/reactions.ts`, `src/data/experiments.ts`

| Reaction | ΔH (kJ/mol as written) | Basis |
| --- | --- | --- |
| HCl + NaOH → NaCl + H₂O | −57.1 | Standard enthalpy of neutralization of strong acid/strong base (textbook consensus) |
| H₂SO₄ + 2NaOH → Na₂SO₄ + 2H₂O | −114.6 | 2 × −57.3 (per mole of water; textbook) |
| AgNO₃ + NaCl → AgCl(s) + NaNO₃ | −65.5 | Enthalpy of precipitation (textbook) |
| Zn + 2HCl → ZnCl₂ + H₂ | −153.9 | Standard enthalpy of Zn dissolution in acid (textbook) |

The four original stoichiometry demonstrations listed above are marked
`validated: true` and `virtualOnly: true`. The experiment library now has seven guided
seeds across six modeled reaction families:

- `exp-na2co3-hcl` uses the curated carbonate gas-evolution record
  `na2co3-hcl-gas` (CO2 volume is an ideal-gas estimate; dissolved gas is not modeled).
- `exp-ni-cuso4` has no curated `reactionId`: the activity-series rule derives
  `rule-disp-ni-cuso4` from the seeded inputs and reports an educational approximation;
  rate, deposit growth, final solution color, and heat are not modeled.
- `exp-ca-water` has no curated `reactionId`: the chemistry rule engine derives
  `rule-water-ca` from the seeded inputs. No calcium-water enthalpy or temperature rise is
  claimed.

Expected observations, conditions, and limitations are data-driven — the runtime never
invents products or physical effects. Reference values enforced by
`tests/unit/experiments.test.ts` are pinned against engine output and independent
stoichiometry in [SCIENTIFIC_VALIDATION.md](SCIENTIFIC_VALIDATION.md).

## 4. Reference source ids

| Id | Reference |
| --- | --- |
| `s1-crc-handbook` | CRC Handbook of Chemistry and Physics (standard atomic weights, physical constants) |
| `s2-iupac-goldbook` | IUPAC Gold Book (chemical terminology) |
| `s3-rsc-chemedu` | Royal Society of Chemistry educational resources |
| `s4-solubility-products` | CRC solubility-product data and reference tables |
| `s4-crc-activity-series` | CRC standard-potential / activity-series reference data |
| `s5-nist-webbook` | NIST Chemistry WebBook (thermochemical data) |
| `s6-solubility-table` | Solubility in water by temperature: [BOC Sciences](https://www.bocsci.com/support-documents/water-solubility-table-at-temperatures.html) and [Wikipedia](https://en.wikipedia.org/wiki/Solubility_table) |
| `s6-solubility-25c` | Solubility of salts and hydroxides at 25 °C, g per 100 g of water: table of the CKE (Polish Central Examination Board) booklet of formulas and constants, read at tutall.app/en/tools/chemistry/solubility-table on 2026-12-22. Used for `SOLUBILITY_25C` in `rules/data.ts`: which salts are insoluble, and the solubility of products that are not on the shelf |
| `s7-reagent-strengths` | Concentrated reagents: [Ricca Chemical](http://www.riccachemical.com/Ricca/media/Documents/Technical%20Reference%20Documents/Ricca_Acids_Bases.pdf), [Avantor](https://www.avantorsciences.com/pages/en/ask-avantor); 48% HBr from [Wikipedia](https://en.wikipedia.org/wiki/Hydrobromic_acid) |
| `s8-henry-constants` | R. Sander, Compilation of Henry's law constants (version 5.0.0), [CO₂](https://henrys-law.org/henry/casrn/124-38-9) |

## 5. Code & assets

- Periodic table dataset © Bowserinator contributors, **CC BY-SA 3.0** (above).
- No stock photos and no third-party icon sets. The Bangla typeface is Noto Sans Bengali
  (SIL Open Font License 1.1), served with the app from `@fontsource-variable/noto-sans-bengali`.
- All diagrams (2D molecular structures, SVG glassware) are original, hand-curated drawings
  for this project; 3D molecular geometries are idealized/curated coordinates, labeled
  "conceptual" in the UI.
- Software dependencies (Next.js, React, Tailwind, three.js, zustand, vitest) are under their
  respective OSS licenses (MIT / ISC / Apache-2.0 / MIT).
