import { useState } from 'react';
import { ArrowLeftRight, Beaker, FlaskConical, Trash2 } from 'lucide-react';
import { volumeForReagent } from '../chemistry/engine';
import { getChemical } from '../data/chemicals';
import { useApp } from '../lib/AppContext';
import { vesselCapacities } from '../lib/reagents';
import type { EquipmentId, VesselState } from '../types/chemistry';

const vesselOptions: Array<{ id: EquipmentId; label: string }> = [
  { id: 'beaker', label: 'Beaker · 250 mL' },
  { id: 'flask', label: 'Conical flask · 250 mL' },
  { id: 'test-tube', label: 'Test tube · 20 mL' },
  { id: 'cylinder', label: 'Measuring cylinder · 100 mL' },
];

function VesselSummary({ title, state, capacity }: { title: string; state: VesselState; capacity: number }) {
  const volume = state.reagents.reduce((sum, reagent) => sum + volumeForReagent(reagent), 0);
  return <div className="transfer-vessel-summary">
    <div className="transfer-vessel-heading"><Beaker size={17} /><strong>{title}</strong><span>{volume.toFixed(1)} / {capacity} mL</span></div>
    <div className="transfer-vessel-contents">{state.reagents.length ? state.reagents.map((reagent) => <span key={reagent.uid}>{getChemical(reagent.chemicalId).formula} · {reagent.amount.toFixed(2)} {reagent.unit}</span>) : <span>Empty</span>}</div>
    <small>Initial condition: {state.initialTemperatureC ?? 25} °C · {state.result ? `Last result: pH ${state.result.pH?.toFixed(2) ?? 'not calculated'} · ${state.result.temperatureC.toFixed(1)} °C · ${state.result.hasReaction ? 'reaction recorded' : 'no validated reaction'}` : 'No current result. Changes require recalculation.'}</small>
  </div>;
}

export function TwoVesselPanel() {
  const {
    reagents, vessel, result, initialTemperatureC, secondaryVessel, changeSecondaryVessel,
    transferToSecondary, transferToPrimary, switchPrimaryAndSecondary, clearSecondaryVessel,
  } = useApp();
  const [source, setSource] = useState<'primary' | 'secondary'>('primary');
  const [amount, setAmount] = useState('10');
  const sourceState = source === 'primary' ? { reagents, vessel, initialTemperatureC, result } : secondaryVessel;
  const destinationState = source === 'primary' ? secondaryVessel : { reagents, vessel, initialTemperatureC, result };
  const sourceVolume = sourceState.reagents.reduce((sum, reagent) => sum + volumeForReagent(reagent), 0);
  const numericAmount = Number(amount);
  const submit = () => {
    if (source === 'primary') transferToSecondary(numericAmount);
    else transferToPrimary(numericAmount);
  };
  return <section className="panel two-vessel-panel" aria-labelledby="two-vessel-title">
    <div className="panel-header"><div><h2 id="two-vessel-title">Two-vessel transfers</h2><p>Move a measured aliquot between independently saved vessel states.</p></div><FlaskConical size={20} /></div>
    <div className="transfer-model-note">Uniform-mixture approximation: every reagent is transferred in the same proportion as the source volume. No settling, phase separation, or post-reaction species reconstruction is simulated. Both results are invalidated after a transfer.</div>
    <div className="transfer-vessel-grid">
      <VesselSummary title="Primary vessel · main bench" state={{ reagents, vessel, initialTemperatureC, result }} capacity={vesselCapacities[vessel] ?? 250} />
      <VesselSummary title="Receiving vessel" state={secondaryVessel} capacity={vesselCapacities[secondaryVessel.vessel] ?? 250} />
    </div>
    <div className="transfer-controls">
      <label>Source<select value={source} onChange={(event) => setSource(event.target.value as 'primary' | 'secondary')}><option value="primary">Primary vessel</option><option value="secondary">Receiving vessel</option></select></label>
      <label>Aliquot (mL)<input type="number" min="0.1" max={Math.max(sourceVolume, 0.1)} step="0.1" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
      <label>Secondary vessel type<select value={secondaryVessel.vessel} onChange={(event) => changeSecondaryVessel(event.target.value as EquipmentId)}>{vesselOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
      <button className="button button-primary" onClick={submit} disabled={!sourceState.reagents.length || !Number.isFinite(numericAmount) || numericAmount <= 0}>Transfer to {source === 'primary' ? 'receiving vessel' : 'primary vessel'}<ArrowLeftRight size={15} /></button>
    </div>
    <div className="transfer-secondary-actions"><span>Destination now: <strong>{source === 'primary' ? 'Receiving vessel' : 'Primary vessel'}</strong> · Source available: {sourceVolume.toFixed(1)} mL</span><div><button className="button button-secondary" onClick={switchPrimaryAndSecondary}><ArrowLeftRight size={14} />Swap vessel contents</button><button className="button button-quiet" onClick={clearSecondaryVessel} disabled={!secondaryVessel.reagents.length}><Trash2 size={14} />Clear receiving vessel</button></div></div>
    <p className="transfer-destination-note">Current destination contents: {destinationState.reagents.length ? `${destinationState.reagents.reduce((sum, reagent) => sum + volumeForReagent(reagent), 0).toFixed(1)} mL` : 'empty'}. Swap contents to bring the receiving mixture onto the main bench, then use Run to calculate it.</p>
  </section>;
}
