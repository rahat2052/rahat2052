import { useMemo, useState } from 'react';
import { ArrowRight, Atom, Check, ChevronRight, FlaskConical, Info, Scale, Search, ShieldCheck, X } from 'lucide-react';
import { elements } from '../chemistry/calculations';
import { elementSafety, elementUses } from '../data/elementMeta';
import { useApp } from '../lib/AppContext';
import { makeReagent } from '../lib/reagents';
import type { ElementData } from '../types/chemistry';
import { Modal, SectionTitle } from '../components/ui';

type ColorMode = 'category' | 'phase' | 'electronegativity' | 'atomicMass';
const categoryColors: Record<string, string> = {
  'Alkali Metal': '#f2c7b8', 'Alkaline Earth Metal': '#f1dfb7', 'Transition Metal': '#c8dbe8',
  'Post-Transition Metal': '#d8dce9', Metalloid: '#cde0d2', 'Reactive Nonmetal': '#c7e5d3',
  'Noble Gas': '#ded3eb', Lanthanide: '#efd2e2', Actinide: '#e7d2ca',
};
const modeLabels: Record<ColorMode, string> = { category: 'Chemical category', phase: 'State at 25 °C', electronegativity: 'Electronegativity trend', atomicMass: 'Atomic mass trend' };
const supportedElements: Record<string, string> = { Zn: 'zn', Mg: 'mg', Fe: 'fe', Cu: 'cu' };

function trendColor(element: ElementData, mode: ColorMode) {
  if (mode === 'category') return categoryColors[element.category] ?? '#e1e7e5';
  if (mode === 'phase') return element.phase === 'Gas' ? '#ded3eb' : element.phase === 'Liquid' ? '#c5dfef' : '#cde2d5';
  const value = mode === 'electronegativity' ? element.electronegativity : element.atomicMass;
  if (value == null) return '#e5e9e7';
  const t = mode === 'electronegativity' ? Math.max(0, Math.min(1, (value - 0.7) / 3.3)) : Math.max(0, Math.min(1, Math.log10(value) / 2.5));
  const low = [239, 244, 217], high = [42, 112, 103];
  return `rgb(${low.map((channel, index) => Math.round(channel + (high[index] - channel) * t)).join(',')})`;
}

function BohrModel({ element }: { element: ElementData }) {
  return <div className="bohr-model"><svg viewBox="0 0 140 140" role="img" aria-label={`Electron shell schematic for ${element.name}`}>
    <circle cx="70" cy="70" r="8" fill="#1f6f64" /><text x="70" y="73" textAnchor="middle" fontSize="8" fill="#fff">{element.symbol}</text>
    {element.shells.map((shell, shellIndex) => {
      const radius = 17 + shellIndex * 8.2;
      return <g key={shellIndex}><circle cx="70" cy="70" r={radius} fill="none" stroke="#b8cdc7" strokeWidth=".8" />{Array.from({ length: Math.min(shell, 12) }, (_, electronIndex) => {
        const angle = (electronIndex / Math.min(shell, 12)) * Math.PI * 2 + shellIndex * 0.45;
        return <circle key={electronIndex} cx={70 + Math.cos(angle) * radius} cy={70 + Math.sin(angle) * radius} r="2.2" fill="#d59b45" />;
      })}</g>;
    })}
  </svg><span>Shell schematic · not an orbital model</span></div>;
}

export function PeriodicPage() {
  const { selectedElementNumber, showElement, addOrUpdateReagent, navigate, notify } = useApp();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [mode, setMode] = useState<ColorMode>('category');
  const [detailTab, setDetailTab] = useState<'overview' | 'properties' | 'safety'>('overview');
  const [compare, setCompare] = useState<number[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const selected = elements.find((element) => element.number === selectedElementNumber) ?? elements[0];
  const categories = ['All', ...new Set(elements.map((element) => element.category))];
  const matches = (element: ElementData) => {
    const q = query.trim().toLowerCase();
    return (category === 'All' || element.category === category) && (!q || element.name.toLowerCase().includes(q) || element.symbol.toLowerCase().includes(q) || String(element.number) === q);
  };
  const matchCount = useMemo(() => elements.filter(matches).length, [query, category]);
  const toggleCompare = (atomicNumber: number) => {
    setCompare((old) => old.includes(atomicNumber) ? old.filter((number) => number !== atomicNumber) : old.length >= 3 ? (notify('You can compare up to three elements at a time.', 'info'), old) : [...old, atomicNumber]);
  };
  const addToLab = () => {
    const id = supportedElements[selected.symbol];
    if (!id) return;
    if (addOrUpdateReagent(makeReagent(id))) navigate('lab');
  };
  const oxidation = selected.oxidationStates;
  const comparedElements = compare.map((number) => elements.find((element) => element.number === number)!).filter(Boolean);
  return (
    <div className="periodic-page page-content">
      <SectionTitle eyebrow="ELEMENT EXPLORER · 118 KNOWN ELEMENTS" title="The periodic table, made explorable." description="Inspect atomic structure, physical properties, uses, safety, and periodic trends."
        actions={<button className="button button-secondary" disabled={!compare.length} onClick={() => setCompareOpen(true)}><Scale size={17} />Compare {compare.length ? `(${compare.length})` : ''}</button>} />
      <div className="periodic-toolbar panel">
        <div className="periodic-search"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, symbol, or atomic number…" />{query && <button onClick={() => setQuery('')}><X size={14} /></button>}</div>
        <label><span>Category</span><select value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label><span>Colour by</span><select value={mode} onChange={(event) => setMode(event.target.value as ColorMode)}>{Object.entries(modeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <div className="periodic-match-count"><strong>{matchCount}</strong><span>of 118 match</span></div>
      </div>
      <div className="periodic-layout">
        <section className="panel periodic-table-panel">
          <div className="periodic-table-header"><div><h2>Periodic table of elements</h2><p>Select any tile for its detailed reference panel</p></div><div className="trend-legend">{mode === 'category' ? <><span className="legend-gradient category-gradient" /><small>Element families</small></> : mode === 'phase' ? <><span className="phase-legend"><i />Solid<i />Liquid<i />Gas</span></> : <><span className="legend-gradient trend-gradient" /><small>{mode === 'electronegativity' ? 'Lower → higher χ' : 'Lower → higher mass'}</small></>}</div></div>
          <div className="periodic-scroll"><div className="periodic-grid">
            {elements.map((element) => {
              const isMatch = matches(element);
              const isSelected = selected.number === element.number;
              const inCompare = compare.includes(element.number);
              return <button key={element.number} className={`element-tile ${isMatch ? '' : 'dimmed'} ${isSelected ? 'selected' : ''} ${inCompare ? 'in-compare' : ''}`}
                style={{ gridColumn: element.xpos, gridRow: element.ypos, background: trendColor(element, mode), color: mode !== 'category' && mode !== 'phase' && ((mode === 'electronegativity' ? element.electronegativity ?? 0 : Math.log10(element.atomicMass)) > 2.1) ? '#fff' : '#173c38' }}
                onClick={() => showElement(element.number)} title={`${element.name} · ${element.symbol} · ${element.category}`}>
                <span className="element-number">{element.number}</span>{inCompare && <Check className="element-compare-check" size={11} />}<strong>{element.symbol}</strong><small>{element.name}</small>
              </button>;
            })}
            <button className="series-placeholder" style={{ gridColumn: 3, gridRow: 6 }} onClick={() => showElement(57)}><span>57–71</span><small>Lanthanides</small></button>
            <button className="series-placeholder" style={{ gridColumn: 3, gridRow: 7 }} onClick={() => showElement(89)}><span>89–103</span><small>Actinides</small></button>
            <div className="series-label" style={{ gridColumn: '1 / span 2', gridRow: 9 }}>Lanthanides</div><div className="series-label" style={{ gridColumn: '1 / span 2', gridRow: 10 }}>Actinides</div>
          </div></div>
          <div className="periodic-table-footer"><span><Info size={13} />Blank values are unavailable or not established; superheavy predictions are not measurements.</span><span>Layout: 18 groups · 7 periods + f-block</span></div>
        </section>
        <aside className="panel element-detail-panel">
          <div className="element-detail-hero" style={{ background: `linear-gradient(145deg, ${trendColor(selected, 'category')}88, transparent)` }}>
            <div className="element-detail-top"><span>ATOMIC NUMBER {selected.number}</span><button className={compare.includes(selected.number) ? 'active' : ''} onClick={() => toggleCompare(selected.number)}>{compare.includes(selected.number) ? <Check size={14} /> : <Scale size={14} />}{compare.includes(selected.number) ? 'Comparing' : 'Compare'}</button></div>
            <div className="element-symbol-large">{selected.symbol}</div><h2>{selected.name}</h2><p>{selected.category}</p><div className="element-mass">{selected.atomicMass} <span>u · {selected.atomicMassBasis === 'standard-weight' ? 'standard atomic weight · source edition' : 'isotope/mass-number reference · not a standard atomic weight'}</span></div>
          </div>
          <div className="element-detail-tabs">{(['overview', 'properties', 'safety'] as const).map((tab) => <button key={tab} className={detailTab === tab ? 'active' : ''} onClick={() => setDetailTab(tab)}>{tab === 'overview' ? 'Overview' : tab === 'properties' ? 'Properties' : 'Safety & uses'}</button>)}</div>
          <div className="element-detail-content">
            {detailTab === 'overview' && <>
              <BohrModel element={selected} />
              <div className="shell-numbers"><span>Electrons / shell</span><strong>{selected.shells.join(' · ')}</strong></div>
              <div className="detail-block"><span>ELECTRON CONFIGURATION{selected.semanticConfiguration?.startsWith('*') ? ' · PREDICTED' : ''}</span><code>{(selected.semanticConfiguration ?? selected.electronConfiguration ?? 'Not established').replace(/^\*/, '')}</code></div>
              <div className="detail-block"><span>LISTED OXIDATION STATES · NOT EXHAUSTIVE</span><div className="oxidation-list">{oxidation.length ? oxidation.map((state) => <b key={state}>{state > 0 ? `+${state}` : state}</b>) : <small>No compound states listed in the reference data</small>}</div><small className="detail-footnote">The elemental form has oxidation state 0 by convention. Catalog coverage differs between references.</small></div>
              <p className="element-summary">{selected.summary}</p>
            </>}
            {detailTab === 'properties' && <div className="property-grid">
              {selected.propertyCaveat && <div className="property-caveat property-wide"><Info size={16} /><p>{selected.propertyCaveat}</p></div>}
              <div><span>Phase at 25 °C</span><strong>{selected.phase ?? '—'}</strong></div><div><span>Group / period</span><strong>{selected.group ?? 'f-block'} / {selected.period}</strong></div>
              <div><span>Melting point</span><strong>{selected.meltingPointC == null ? '—' : `${selected.meltingPointC.toFixed(2)} °C`}</strong></div><div><span>Boiling point</span><strong>{selected.boilingPointC == null ? '—' : `${selected.boilingPointC.toFixed(2)} °C`}</strong></div>
              <div><span>Density</span><strong>{selected.density == null ? '—' : `${selected.density} ${(selected.densityUnit ?? '').replace('cm3', 'cm³')}`}</strong></div><div><span>Electronegativity</span><strong>{selected.electronegativity ?? '—'} <small>Pauling</small></strong></div>
              <div><span>First ionization energy</span><strong>{selected.ionizationEnergies[0] ? `${selected.ionizationEnergies[0]} kJ/mol` : '—'}</strong></div><div><span>Electron affinity · source convention</span><strong>{selected.electronAffinity == null ? '—' : selected.electronAffinity < 0 ? `${selected.electronAffinity} kJ/mol · not bound` : `${selected.electronAffinity} kJ/mol`}</strong></div>
              <div><span>Block</span><strong>{selected.block ?? '—'}-block</strong></div><div><span>Discovered by</span><strong>{selected.discoveredBy ?? 'Not listed in source'}</strong></div>
              <div className="property-wide"><span>Appearance</span><strong>{selected.appearance ?? 'Not established / not available'}</strong></div>
            </div>}
            {detailTab === 'safety' && <><div className="detail-block"><span>IMPORTANT USES</span><p>{elementUses(selected)}</p></div><div className="element-safety-card"><ShieldCheck size={20} /><div><strong>Safety classification</strong><p>{elementSafety(selected)}</p></div></div><div className="sds-note"><Info size={15} /><p>Uses and hazard prompts are concise editorial summaries, not exhaustive or individually source-certified. This is not a Safety Data Sheet; consult current institutional SDS documentation before real handling.</p></div></>}
          </div>
          <div className="element-detail-footer">{supportedElements[selected.symbol] ? <button className="button button-primary" onClick={addToLab}><FlaskConical size={16} />Add {selected.symbol} to lab<ArrowRight size={15} /></button> : <span><FlaskConical size={14} />Reference element · not a validated bench reagent</span>}{selected.source && <a href={selected.source} target="_blank" rel="noreferrer">Reference<ChevronRight size={13} /></a>}</div>
        </aside>
      </div>
      {compare.length > 0 && <div className="compare-tray"><span>Compare up to 3 elements</span><div>{comparedElements.map((element) => <button key={element.number} onClick={() => showElement(element.number)}><b>{element.symbol}</b>{element.name}<X size={12} onClick={(event) => { event.stopPropagation(); toggleCompare(element.number); }} /></button>)}</div><button className="button button-primary" onClick={() => setCompareOpen(true)}>Compare now<ArrowRight size={15} /></button></div>}
      {compareOpen && <Modal title="Element comparison" subtitle="Values use the same reference dataset; unavailable values are shown as —" onClose={() => setCompareOpen(false)} wide><div className="comparison-table"><div className="comparison-row comparison-head"><span>Property</span>{comparedElements.map((element) => <strong key={element.number}><b>{element.symbol}</b>{element.name}</strong>)}</div>{[
        ['Atomic number', (e: ElementData) => e.number], ['Atomic mass (u)', (e: ElementData) => e.atomicMass], ['Category', (e: ElementData) => e.category],
        ['Phase', (e: ElementData) => e.phase ?? '—'], ['Melting point (°C)', (e: ElementData) => e.meltingPointC ?? '—'], ['Boiling point (°C)', (e: ElementData) => e.boilingPointC ?? '—'],
        ['Electronegativity', (e: ElementData) => e.electronegativity ?? '—'], ['Electron configuration', (e: ElementData) => e.semanticConfiguration ?? '—'],
      ].map(([label, getter]) => <div className="comparison-row" key={String(label)}><span>{String(label)}</span>{comparedElements.map((element) => <div key={element.number}>{(getter as (e: ElementData) => unknown)(element) as React.ReactNode}</div>)}</div>)}</div><div className="modal-actions"><button className="button button-secondary" onClick={() => setCompareOpen(false)}>Close</button></div></Modal>}
    </div>
  );
}
