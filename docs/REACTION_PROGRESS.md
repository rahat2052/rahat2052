# Watching a reaction happen

The chemistry engine settles a mixture in one step. Equilibrium is what it
models, not time, so as soon as two substances that react meet, the products,
the heat and the escaped gas are all decided at once — and that is exactly what
is written into the container, the notebook and any save.

A bench that jumped straight to the answer hid the reaction itself. So the bench
now **plays the change out over a couple of seconds**: the solution takes on the
products' colour, a precipitate settles, gas rises and leaves, and the
temperature climbs from the reactants' reading to the products'. Then the panels
take over again with the engine's settled numbers.

> **The seconds are not a measurement.** This release still computes no rate
> law, no rate constant and no kinetics. The bench says so on the strip itself,
> in both languages, while the change plays.

## What is actually shown

Every frame is a straight line between **exactly two engine answers**:

| End of the window | Where it comes from |
| --- | --- |
| Start | `container.run.input` and `run.startTemperatureC` — the mixture as the engine received it |
| End | `container.contents` and `container.temperatureC` — the engine's own result, already in the store |

Between them, each substance's amount is interpolated:

```
mol(key, t) = mol_before(key) + (mol_after(key) − mol_before(key)) · eased(t)
eased(t)    = 1 − (1 − t)^2.4          // quick at first, slowing as it settles
```

- Nothing is invented: a substance appears only if one of the two engine answers
  contains it, and the amount is never outside the line between them.
- The last frame **is** the engine's result — the store already holds it, so the
  bench cannot end somewhere the engine did not.
- Phase, volume carried by the water, concentration and the "solid formed by a
  reaction" flag are carried over from the endpoints.
- Colour is blended from the reagents' own recorded colour to the engine's final
  solution colour, both of which come from the compound records.
- The temperature is interpolated between the two engine temperatures, which is
  the heat the engine itself calculated (ΔH × extent).

`src/engines/bench/progress.ts` holds all of this, with no React and no clock of
its own: `progressAt(step, now)` is a pure function of the two answers and a
timestamp.

## The pace

The window is a **reading pace**, chosen so a reaction is visible without being
waited on. `reactionDurationMs` in `progress.ts`:

| Input | Effect on the window |
| --- | --- |
| Moles of the reactant used up | √ scaling, clamped 0.55×–1.9× (5 mmol = base) |
| Temperature of the mixture | colder is slower, hotter is quicker, clamped 0.55×–1.6× |
| A solid reactant eaten away (metal, carbonate) | ×1.35 |
| Gas escaping | up to ×1.35, so the fizz can be seen |
| Overall | clamped to **0.9 s – 4.2 s** |

None of the factors is a rate constant; they only decide how long the display
takes. `RATE_IS_MODELED = false` in the same module is what the panel quotes.

## When it does not play

- **`prefers-reduced-motion: reduce`** — no window at all. The container shows the
  engine's result immediately, exactly as before this feature.
- **A bench that already exists** — a save, a share link, a tutorial seed, undo or
  redo sets the result and is not replayed.
- **Containers that were changed afterwards** — a run marked `closed` (poured out,
  heated, filtered) is history, not something to animate.

## Where it lives

| Piece | File |
| --- | --- |
| Interpolation, pace, frames, colour blend | `src/engines/bench/progress.ts` |
| The step handed over when a reaction lands | `src/engines/bench/react.ts` (`reactionStepFor`) |
| Display state (never saved, shared or undone) | `src/state/workspace-store.ts` (`progress`) |
| The clock (16 fps while playing, off for reduced motion) | `src/components/lab/use-reaction-progress.ts` |
| Fill, colour, bubbles, settling, glow | `src/components/lab/visuals.ts` (`withReactionFrames`) |
| Temperature badges and readings | `src/components/lab/{LabBench,AnalysisPanel,PropertiesPanel}.tsx` |
| The strip and its honesty note | `src/components/lab/AnalysisPanel.tsx` |

## Tests

| Layer | File | What it pins |
| --- | --- | --- |
| Pure | `tests/unit/reaction-progress.test.ts` | endpoints are the engine's, conservation along the line, pace bounds and direction, colour blending, no gas → no fizz |
| Clock | `tests/unit/reaction-progress-hook.test.tsx` | a window starts, the temperature climbs, it ends, reduced motion and history are not replayed |
| Panel | `tests/unit/reaction-progress-strip.test.tsx` | the strip's progress, its temperature, its honesty note, and that it disappears |
| Real browser | `scripts/reaction-animation-e2e.mjs` | sampled every 100 ms in Chromium: bar fills (22 → 100), badge climbs (25.1 → 25.7 °C), CO₂ bubbles rise and stop, reduced motion settles at once |

Run the browser checks against a production build:

```bash
npm run build
npx next start -p 3100
node scripts/reaction-animation-e2e.mjs     # or: npm run test:animation
```
