import { useMemo, useState } from 'react';
import { FlaskConical, Plus, Search, ShieldCheck, TriangleAlert, X } from 'lucide-react';
import { molesForReagent } from '../chemistry/engine';
import { chemicals, getChemical } from '../data/chemicals';
import { useApp } from '../lib/AppContext';
import { makeReagent } from '../lib/reagents';
import type { ChemicalCategory, Reagent } from '../types/chemistry';
import { HazardBadge, Modal } from './ui';

const categories: Array<'All' | ChemicalCategory> = ['All', 'Acid', 'Base', 'Salt', 'Element', 'Organic', 'Solvent'];
const formulaSizeClass = (formula: string) => formula.length >= 7 ? 'long-formula' : formula.length >= 5 ? 'medium-formula' : '';

function ChemicalEditor({ reagent, onClose }: { reagent: Reagent; onClose: () => void }) {
  const { addOrUpdateReagent, reagents } = useApp();
  const chemical = getChemical(reagent.chemicalId);
  const [amount, setAmount] = useState(reagent.amount);
  const [concentration, setConcentration] = useState(reagent.concentration || chemical.defaultConcentration || 0.1);
  const exists = reagents.some((item) => item.chemicalId === chemical.id);
  const draft = { ...reagent, amount, concentration, unit: chemical.form === 'solid' ? 'g' as const : 'mL' as const };
  let moles = 0;
  try { moles = molesForReagent(draft); } catch { moles = 0; }
  const presets = chemical.form === 'solid' ? [0.5, 1, 2, 5] : [10, 25, 50, 100];
  const submit = () => {
    if (amount <= 0 || (chemical.form === 'solution' && concentration <= 0)) return;
    if (addOrUpdateReagent(draft)) onClose();
  };
  return (
    <Modal title={chemical.name} subtitle={`${chemical.formula} · ${chemical.molarMass.toFixed(3)} g/mol`} onClose={onClose} className="chemical-modal">
      <div className="chemical-dialog-intro">
        <div className={`chemical-formula-tile category-${chemical.category.toLowerCase()} ${formulaSizeClass(chemical.formula)}`}>{chemical.formula}</div>
        <div><HazardBadge level={chemical.hazardLevel} /><p>{chemical.description}</p></div>
      </div>
      {chemical.id === 'naocl' && <div className="danger-callout"><TriangleAlert size={18} /><div><strong>Incompatibility interlock</strong><p>Acids and ammonia are blocked with this reagent. No hazardous gas procedure is provided.</p></div></div>}
      <div className="form-grid">
        <label className="field"><span>Amount <small>({chemical.form === 'solid' ? 'grams' : 'millilitres'})</small></span><div className="input-with-unit"><input type="number" min="0.01" step={chemical.form === 'solid' ? '0.1' : '1'} value={amount} onChange={(event) => setAmount(Number(event.target.value))} /><b>{chemical.form === 'solid' ? 'g' : 'mL'}</b></div></label>
        {chemical.form === 'solution' && <label className="field"><span>Concentration <small>(mol/L)</small></span><div className="input-with-unit"><input type="number" min="0.01" max={chemical.maxConcentration ?? 2} step="0.05" value={concentration} onChange={(event) => setConcentration(Number(event.target.value))} /><b>M</b></div></label>}
      </div>
      <div className="preset-row"><span>Quick measure</span><div>{presets.map((preset) => <button key={preset} className={amount === preset ? 'active' : ''} onClick={() => setAmount(preset)}>{preset} {chemical.form === 'solid' ? 'g' : 'mL'}</button>)}</div></div>
      {chemical.form === 'solution' && <label className="range-field"><span>Concentration <output>{concentration.toFixed(2)} mol/L</output></span><input type="range" min="0.01" max={chemical.maxConcentration ?? 2} step="0.01" value={Math.min(concentration, chemical.maxConcentration ?? 2)} onChange={(event) => setConcentration(Number(event.target.value))} /><div><small>0.01 M</small><small>{chemical.maxConcentration ?? 2} M model limit</small></div></label>}
      <div className="calculation-preview"><div><span>Amount of substance</span><strong>{moles.toFixed(5)} <small>mol</small></strong></div><code>{chemical.form === 'solution' ? 'n = C × V' : chemical.form === 'solid' ? 'n = m ÷ M' : 'n = ρV ÷ M'}</code></div>
      <div className="chemical-facts"><div><span>Physical form</span><strong>{chemical.form === 'solution' ? 'Aqueous solution' : chemical.form}</strong></div><div><span>Density used</span><strong>{chemical.density} g/mL</strong></div>{chemical.solubility && <div><span>Solubility</span><strong>{chemical.solubility}</strong></div>}</div>
      <div className="safety-callout"><ShieldCheck size={18} /><p>{chemical.hazard}</p></div>
      <div className="modal-actions"><button className="button button-secondary" onClick={onClose}>Cancel</button><button className="button button-primary" onClick={submit} disabled={amount <= 0 || (chemical.form === 'solution' && concentration <= 0)}><Plus size={17} />{exists ? 'Update in vessel' : 'Add to vessel'}</button></div>
    </Modal>
  );
}

export function ChemicalInventory() {
  const { reagents, t } = useApp();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<typeof categories[number]>('All');
  const [editing, setEditing] = useState<Reagent | null>(null);
  const filtered = useMemo(() => chemicals.filter((chemical) => {
    const matchesCategory = category === 'All' || chemical.category === category;
    const q = query.trim().toLowerCase();
    return matchesCategory && (!q || `${chemical.name} ${chemical.formula} ${chemical.id}`.toLowerCase().includes(q));
  }), [query, category]);
  const openChemical = (chemicalId: string) => {
    const existing = reagents.find((item) => item.chemicalId === chemicalId);
    setEditing(existing ? { ...existing } : makeReagent(chemicalId));
  };
  return (
    <section className="panel inventory-panel">
      <div className="panel-header"><div><h2>{t('inventory')}</h2><p>Validated bench substances</p></div><span className="count-badge">{chemicals.length}</span></div>
      <div className="inventory-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a chemical…" aria-label="Search chemical inventory" />{query && <button onClick={() => setQuery('')}><X size={14} /></button>}</div>
      <div className="category-tabs">{categories.map((item) => <button key={item} className={category === item ? 'active' : ''} onClick={() => setCategory(item)}>{item === 'All' ? 'All' : item === 'Organic' ? 'Organic' : `${item}s`}</button>)}</div>
      <div className="chemical-list">
        {filtered.map((chemical) => {
          const added = reagents.some((item) => item.chemicalId === chemical.id);
          return <button key={chemical.id} className={`chemical-item ${added ? 'added' : ''}`} onClick={() => openChemical(chemical.id)}>
            <div className={`chemical-mini-tile category-${chemical.category.toLowerCase()} ${formulaSizeClass(chemical.formula)}`}>{chemical.formula}</div>
            <div className="chemical-item-copy"><strong>{chemical.name}</strong><span>{chemical.form === 'solution' ? `${chemical.defaultConcentration?.toFixed(2) ?? ''} M solution` : chemical.form === 'solid' ? 'Solid reagent' : 'Pure liquid'}<i className={`hazard-dot hazard-bg-${chemical.hazardLevel}`} title={chemical.hazardLevel} /></span></div>
            <span className="chemical-add">{added ? <span className="added-check">✓</span> : <Plus size={16} />}</span>
          </button>;
        })}
        {!filtered.length && <div className="list-empty"><FlaskConical size={25} /><p>No chemicals match “{query}”.</p><button onClick={() => { setQuery(''); setCategory('All'); }}>Clear filters</button></div>}
      </div>
      <div className="inventory-footer"><ShieldCheck size={16} /><div><strong>Safety-first simulation</strong><span>Unsupported mixtures are never assigned invented products.</span></div></div>
      {editing && <ChemicalEditor key={`${editing.uid}-${editing.amount}-${editing.concentration}`} reagent={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}
