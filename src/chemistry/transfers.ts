import { getChemical } from '../data/chemicals';
import type { Reagent } from '../types/chemistry';
import { massForReagent, molesForReagent, volumeForReagent } from './engine';

const EPSILON = 1e-9;

export interface TransferOutcome {
  source: Reagent[];
  destination: Reagent[];
  aliquot: Reagent[];
  sourceVolumeBeforeML: number;
  sourceVolumeAfterML: number;
  destinationVolumeAfterML: number;
  transferredVolumeML: number;
}

export interface TransferInput {
  source: Reagent[];
  destination: Reagent[];
  amountML: number;
  destinationCapacityML: number;
  createUid: () => string;
}

const volumeOf = (reagents: Reagent[]) => reagents.reduce((sum, reagent) => sum + volumeForReagent(reagent), 0);

/** Combine identical substances without losing amount of substance or additive volume. */
export function combineReagentLists(destination: Reagent[], incoming: Reagent[]): Reagent[] {
  const combined = destination.map((reagent) => ({ ...reagent }));
  for (const reagent of incoming) {
    const index = combined.findIndex((item) => item.chemicalId === reagent.chemicalId);
    if (index < 0) { combined.push({ ...reagent }); continue; }
    const current = combined[index];
    const chemical = getChemical(reagent.chemicalId);
    const amount = current.amount + reagent.amount;
    const concentration = chemical.form === 'solution' && amount > 0
      ? (current.concentration * current.amount + reagent.concentration * reagent.amount) / amount
      : current.concentration;
    combined[index] = { ...current, amount, concentration };
  }
  return combined;
}

/**
 * Split a uniform, unreacted mixture into two vessels. No reaction, settling,
 * separation, or post-reaction species reconstruction is performed here.
 */
export function transferBetweenVessels({ source, destination, amountML, destinationCapacityML, createUid }: TransferInput): TransferOutcome {
  if (!Number.isFinite(amountML) || amountML <= 0) throw new Error('Transfer amount must be greater than zero.');
  if (!Number.isFinite(destinationCapacityML) || destinationCapacityML <= 0) throw new Error('Destination capacity must be greater than zero.');
  const sourceVolumeBeforeML = volumeOf(source);
  if (sourceVolumeBeforeML <= 0) throw new Error('The source vessel is empty.');
  if (amountML > sourceVolumeBeforeML + EPSILON) throw new Error(`Transfer amount exceeds the ${sourceVolumeBeforeML.toFixed(2)} mL source volume.`);
  const transferredVolumeML = Math.min(amountML, sourceVolumeBeforeML);
  const fraction = transferredVolumeML / sourceVolumeBeforeML;
  const aliquot = source.map((reagent) => ({ ...reagent, uid: createUid(), amount: reagent.amount * fraction }));
  const remaining = fraction >= 1 - EPSILON ? [] : source.map((reagent) => ({ ...reagent, amount: reagent.amount * (1 - fraction) })).filter((reagent) => reagent.amount > EPSILON);
  const combined = combineReagentLists(destination, aliquot);
  const destinationVolumeAfterML = volumeOf(combined);
  if (destinationVolumeAfterML > destinationCapacityML + EPSILON) {
    throw new Error(`The destination would contain ${destinationVolumeAfterML.toFixed(2)} mL, exceeding its ${destinationCapacityML.toFixed(2)} mL capacity.`);
  }
  return {
    source: remaining,
    destination: combined,
    aliquot,
    sourceVolumeBeforeML,
    sourceVolumeAfterML: volumeOf(remaining),
    destinationVolumeAfterML,
    transferredVolumeML,
  };
}

/** Independent conservation invariant used by tests and session-level validation. */
export function transferConservationDelta(beforeSource: Reagent[], beforeDestination: Reagent[], afterSource: Reagent[], afterDestination: Reagent[]) {
  const totals = (reagents: Reagent[]) => ({
    mass: reagents.reduce((sum, reagent) => sum + massForReagent(reagent), 0),
    volume: volumeOf(reagents),
    moles: reagents.reduce((sum, reagent) => sum + molesForReagent(reagent), 0),
  });
  const before = totals([...beforeSource, ...beforeDestination]);
  const after = totals([...afterSource, ...afterDestination]);
  return { massG: after.mass - before.mass, volumeML: after.volume - before.volume, moles: after.moles - before.moles };
}
