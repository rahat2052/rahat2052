# Laboratory operations

What a user can do with containers on the bench, what each operation changes, when it is
refused, and what the model assumes. This is the reference for the "laboratory operations"
phase of the project brief. (Older entries in the changelog use a different phase numbering.)

**Scope.** Operations move matter and heat. They do not run reactions themselves: after an
operation that brings substances together (add, pour, combine, stir, filter, deliver),
`performAndReact` in `src/engines/bench/react.ts` lets the contents react. The chemistry engine says
what happens, and products replace reactants in the container. The operation and its reaction are
one undo step and one notebook line.

## The operations

Every operation is applied by one pure function, `performOperation(bench, operation)` in
`src/engines/bench/operations.ts`. It returns the new bench, or a refusal that says what the
limit is. A refused operation changes nothing: no contents, no undo step, no notebook line.

| Operation | What changes | Refused when |
| --- | --- | --- |
| **Add** a chemical | Contents gain the substance; temperature averages with the 25 °C stock | The form does not exist (solid HCl, zinc solution), the solution is stronger than can be made, no chemical is chosen, the amount is not a positive number, it does not fit, or a solid would go into a burette, pipette or dropper |
| **Pour** (`transfer`) | A chosen volume, or all that fits, moves with its share of every dissolved substance. Undissolved solids stay behind. Temperatures average | No liquid, more than is available, more than fits, below 0.01 mL, same container |
| **Combine** | Everything moves: liquid, solids and filter residue | The source is empty, or it does not all fit (nothing is moved), or solids would go into a narrow vessel |
| **Stir** | The liquid is evened out, solids dissolve up to their recorded solubility, and the mixture is marked as even | No liquid, or the vessel is too narrow to stir in |
| **Read volume** (`measure`) | A reading with its uncertainty is written in the notebook | The vessel has no scale, is empty, or the liquid is below the first mark |
| **Heat / cool** | Temperature changes in steps; an open dish loses liquid | Measuring glassware, an empty vessel, or already at the limit |
| **Set temperature** | Same as heating or cooling by the difference | Outside the supported range |
| **Filter** | Liquid passes with everything dissolved in it; undissolved solids and precipitates stay | No liquid, or receiver full |
| **Deliver** (titration) | A measured volume leaves the burette; the flask's engine pH is logged | Not a burette, too little titrant, or it does not fit |
| **Empty** | Contents, residue and titration log are discarded; the vessel is clean at 25 °C | Already empty |
| **Repeat** | Any earlier operation is performed again with the same amounts | The same rules as the first time |

Every operation except a refusal writes one line in the **lab notebook** and can be undone.
A burner left on is one line and one undo step however long it runs. The notebook is saved with
the bench; benches saved before it existed load normally.

Masses are entered in g, mg, kg, mol or mmol, concentrations in M or mM, volumes in mL or L. The
receiving container of a pour is chosen from the list or by tapping it on the bench. After a pour
or a combine the receiving container is selected, with the result and its analysis.

### Strength of a solution

- **Acids, ammonia, CO₂ and liquids that mix with water** stop at the strongest solution that
  exists, such as 12.1 M for hydrochloric acid.
- **Salts and other solids** have a recorded solubility. A stock above it is accepted with a
  warning, because warm and supersaturated solutions exist, up to 30 M.
- **No solubility on record**: the lab stops at 10 M and says so.

Two stocks of different strength of one chemical are listed on separate lines until the liquid is
stirred, and as one line afterwards. Boiling in an open dish and filtering off a precipitate mix the
liquid too. The analysis counts both stocks together all along, because it assumes an even mixture. A
reaction evens the liquid out as well.

### Opening a saved bench

An intact save comes back exactly. From a damaged one, whatever the lab cannot represent is left
out (unknown chemicals or equipment, amounts that are not positive numbers) or brought within its
limits (volume to the vessel's capacity, temperature to the supported range, position to the
bench). Nothing is guessed.

### What each container supports

| Container | Capacity | Scale division | Heat / cool | Stir | Solids |
| --- | --- | --- | --- | --- | --- |
| Beaker | 250 mL | 25 mL | yes | yes | yes |
| Conical flask | 250 mL | 25 mL | yes | yes | yes |
| Test tube | 30 mL | none | yes | yes | yes |
| Evaporating dish | 50 mL | none | yes, loses liquid | yes | yes |
| Watch glass | 60 mL | none | yes, loses liquid | yes | yes |
| Measuring cylinder | 100 mL | 1 mL | no | yes | yes |
| Burette | 50 mL | 0.1 mL, numbered downwards | no | no | no |
| Pipette | 10 mL | 0.1 mL | no | no | no |
| Dropper | 10 mL | none | no | no | no |

A reading is rounded to the nearest mark and quoted as ± half a division, so the true volume
always lies inside the stated range. The marks drawn on the glass use the same function as the
liquid level.

### Supported conditions

Temperature is adjustable from 0 to 100 °C, narrower for a pure liquid that is only liquid in
part of that range (ethanol up to 78.2 °C, glacial acetic acid down to 16.6 °C). Concentration
changes by diluting or combining. Pressure is fixed at 1 atm because the chemistry engine takes
no other value.

## The model

| # | Assumption | How far off it can be |
| --- | --- | --- |
| 1 | Volumes add up exactly | 50 mL ethanol + 50 mL water is 100 mL here and about 96.5 mL in reality [1]. Dilute aqueous solutions are close |
| 2 | A solution is water (1 g/mL) plus solute; the solute adds mass, not volume | 5% NaCl: 1.7% too heavy [2]. Concentrated acids are far off: 12.1 M HCl by 22%, 18 M H₂SO₄ by 50% [3] |
| 3 | Pouring takes the same share of every dissolved substance | Exact for a stirred solution. An unstirred container is flagged, not modelled as layers |
| 4 | Mixing temperature is the average weighted by liquid volume; nothing is lost to the vessel or the room; solids are ignored when liquid is present | Same heat capacity (4.18 J/g·K) for every liquid, as in the chemistry engine. Mixtures with ethanol are approximate |
| 5 | Heat of dissolving and heat of mixing are not included | Diluting strong acids really releases a lot of heat |
| 6 | Solids dissolve only when stirred, at once, up to one recorded solubility at 20–25 °C, each independently of the others | Real solubility depends on temperature: KNO₃ goes from 31.7 g to 109.9 g per 100 g water between 20 and 60 °C [4] |
| 7 | Nothing dissolves without a recorded solubility | Currently NaBr, SnCl₂, CaO and urea. The lab says so instead of guessing |
| 8 | An open dish loses 0.2 mL per °C of heating applied; other vessels lose nothing | A teaching rate, not a measured one. Boiling is not modelled |
| 9 | When water leaves, solids crystallise beyond their solubility; dissolved gases and volatile liquids leave beyond their strongest solution; sulfuric and phosphoric acid stay as concentrated acid | Azeotropes are not modelled |
| 10 | Solids take up mass ÷ density of the vessel's room (1 g/mL when no density is recorded) | Overstates the room for unrecorded salts, so it never allows an overfill |
| 11 | Everything from the shelf is at 25 °C; indicators are 1% (w/v) solutions | |
| 12 | Substances react as soon as they meet, until one of them is used up | Real reactions take time, and some stop before they are complete |
| 13 | Water formed by a reaction adds its mass but no volume | 0.09 mL for 0.005 mol |
| 14 | A precipitate does not dissolve again when stirred | Its solution is saturated with it |

The short form of this list is shown in the app under **Lab notebook → Show all**
(`MODEL_ASSUMPTIONS` in `src/engines/bench/describe.ts`).

### What is conserved

For every operation except add, empty and evaporation, the total mass and the amount of every
substance on the bench are unchanged. Evaporation removes exactly the mass it reports. This is
checked after each of 16,000 random operations in `tests/unit/operations.test.ts`.

A reaction changes the substances but conserves every element, and the mass falls only by the gas
that escapes (`tests/unit/execute-invariants.test.ts`, `tests/unit/bench-reactions.test.ts`).
Filtering 0.001 mol AgNO₃ + 0.001 mol NaCl leaves 0.1433 g AgCl in the source; the 0.085 g of NaNO₃
formed passes with the water.

## Worked example: two containers

| Step | Beaker A | Beaker B |
| --- | --- | --- |
| Prepare A: 50 mL of 1 M NaCl | 50 mL, 25 °C, 0.05 mol NaCl, 52.922 g | |
| Prepare B: 100 mL water, set to 70 °C | unchanged | 100 mL, 70 °C, 100 g |
| Combine A into B | empty, 25 °C | 150 mL, 55 °C, 0.05 mol NaCl, 152.922 g |

- Temperature: (50 × 25 + 100 × 70) / 150 = 55 °C
- Mass: 150 g water + 0.05 mol × 58.443 g/mol = 152.922 g
- Strength: 0.05 mol / 0.150 L = 0.333 M

The same steps run in the unit tests, through the page, and in a real browser (journey 34).

## Where the code is

| File | Holds |
| --- | --- |
| `src/domain/chemical-management.ts` | Units, amounts in mol and g, the solubility warning |
| `src/engines/bench/contents.ts` | Mass, volume, merging, splitting, mixing temperature, dissolving, evaporation |
| `src/engines/bench/limits.ts` | Forms, strongest solutions, supported actions, temperature range, scale readings |
| `src/engines/bench/operations.ts` | `performOperation`: one function per operation |
| `src/engines/bench/react.ts` | `performAndReact`: the operation, then the reaction of what met |
| `src/engines/bench/describe.ts` | English and Bangla text for results and notebook lines |
| `src/engines/bench/engine-input.ts` | `buildWorkspaceInput`: contents → chemistry engine |
| `src/engines/bench/restore.ts` | `restoreBench`: reading a saved bench |
| `src/engines/bench/placement.ts` | Where a new item goes on the bench |
| `src/state/workspace-store.ts` | `operate`, `repeatOperation`, undo, notebook, saving |
| `src/components/lab/ContainerOperations.tsx`, `OperationLog.tsx` | Controls and notebook |

To add an operation: add a variant to `LabOperation` in `src/domain/types.ts`, handle it in
`performOperation` and in `describeOperation`. TypeScript reports every place that is missing.

## Sources

1. Ethanol–water contraction: <https://ptcalc.net/about-alcohol-dilution>
2. Density of 5% NaCl, 1.034 g/cm³:
   <https://www.engineeringtoolbox.com/density-aqueous-solution-inorganic-sodium-salt-concentration-d_1957.html>
3. Strength and density of concentrated reagents:
   <https://www.avantorsciences.com/pages/en/ask-avantor>
4. Solubility by temperature:
   <https://www.bocsci.com/support-documents/water-solubility-table-at-temperatures.html>
5. Scale divisions: 250 mL beaker
   <https://shop.midsci.com/item/ASGLASGIFBEAK/Griffin-Beakers/>, 250 mL flask (Corning 4980-250),
   100 mL cylinder (ASTM E1272), 50 mL burette and 10 mL graduated pipette
   <https://www.thelabstockroom.com/pages/class-a-vs-class-b-glassware>

Values stored in the chemical records are listed with their sources in
[DATA_SOURCES.md](DATA_SOURCES.md).
