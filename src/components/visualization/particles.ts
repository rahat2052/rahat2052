/**
 * Phase-6 particle mini-view: a schematic,
 * deterministic dot view built ONLY from the engine's own species
 * (products + unreacted). One dot ≈ scaled engine moles — clamped,
 * never presented as a literal particle count.
 */
import type { PhaseLabel, SimulationResult } from "@/domain/types";

export interface ParticleRow {
  formula: string;
  phase: PhaseLabel;
  moles: number;
  dots: number;
}

/** Schematic dot count — deterministic scale of engine moles, clamped 2–16. */
export function particleDots(moles: number): number {
  if (!Number.isFinite(moles) || moles <= 0) return 0;
  return Math.min(16, Math.max(2, Math.round(moles * 1600) + 2));
}

/** Render order: gas (top) → liquid → aqueous → solid (settled, bottom). */
const PHASE_ORDER: Record<PhaseLabel, number> = { g: 0, l: 1, aq: 2, s: 3 };

/**
 * Species rows from the engine result only. Products and unreacted are
 * summed per formula+phase (spectators can appear on both sides); rows
 * with no drawable dots are dropped.
 */
export function particleRows(result: SimulationResult): ParticleRow[] {
  const map = new Map<string, ParticleRow>();
  for (const sp of [...result.products, ...result.unreacted]) {
    const key = `${sp.formula}|${sp.phase}`;
    const row = map.get(key);
    if (row) row.moles += sp.moles;
    else map.set(key, { formula: sp.formula, phase: sp.phase, moles: sp.moles, dots: 0 });
  }
  return [...map.values()]
    .map((r) => ({ ...r, dots: particleDots(r.moles) }))
    .filter((r) => r.dots > 0)
    .sort((a, b) => {
      const phaseDifference = PHASE_ORDER[a.phase] - PHASE_ORDER[b.phase];
      if (phaseDifference !== 0) return phaseDifference;
      return a.formula < b.formula ? -1 : a.formula > b.formula ? 1 : 0;
    });
}
