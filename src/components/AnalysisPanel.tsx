import { useState } from 'react';
import { Atom, Check, ChevronDown, Database, Download, FlaskConical, Info, ShieldAlert, Thermometer, TriangleAlert } from 'lucide-react';
import { limitingReagentIds } from '../chemistry/engine';
import { indicatorResult, type IndicatorId } from '../chemistry/indicators';
import { getChemical } from '../data/chemicals';
import { formatEquation } from '../data/reactions';
import { useApp } from '../lib/AppContext';
import { MolecularView } from './MolecularView';
import { EmptyState } from './ui';

const indicatorIds: IndicatorId[] = ['litmus', 'phenolphthalein', 'methyl-orange', 'universal'];
const indicatorShort: Record<IndicatorId, string> = { litmus: 'Litmus', phenolphthalein: 'Phenol.', 'methyl-orange': 'Methyl O.', universal: 'Universal' };

export type AnalysisTab = 'reaction' | 'molecules' | 'data';

export function AnalysisPanel({ activeTab, onTabChange }: { activeTab?: AnalysisTab; onTabChange?: (tab: AnalysisTab) => void }) {
  const { result, isMixing, reagents, t, openCurrentReport } = useApp();
  const [internalTab, setInternalTab] = useState<AnalysisTab>('reaction');
  const tab = activeTab ?? internalTab;
  const selectTab = (next: AnalysisTab) => { setInternalTab(next); onTabChange?.(next); };
  const [level, setLevel] = useState<'molecular' | 'atomic'>('molecular');
  const [indicator, setIndicator] = useState<IndicatorId>('universal');
  const blocked = result?.message.includes('blocked') ?? false;
  const primaryRule = result?.steps[0]?.rule;
  const limiting = result?.steps[0] ? limitingReagentIds(result.steps[0]) : [];
  const limitingNames = limiting.map((id) => getChemical(id).formula).join(' + ');
  const indicatorValue = indicatorResult(indicator, result?.pH ?? null);
  const productIds = new Set(result?.products.map((product) => product.chemicalId) ?? []);
  return (
    <section className="panel analysis-panel">
      <div className="panel-header"><div><h2>{t('analysis')}</h2><p>Primary vessel · scientific interpretation</p></div><span className={`analysis-status ${result ? 'complete' : ''}`}><i />{isMixing ? 'Calculating' : result ? 'Complete' : 'Waiting'}</span></div>
      <div className="analysis-tabs" role="tablist" aria-label="Scientific analysis views">
        <button id="analysis-tab-reaction" role="tab" aria-selected={tab === 'reaction'} aria-controls="analysis-view-panel" className={tab === 'reaction' ? 'active' : ''} onClick={() => selectTab('reaction')}><FlaskConical size={14} />{t('reaction')}</button>
        <button id="analysis-tab-molecules" role="tab" aria-selected={tab === 'molecules'} aria-controls="analysis-view-panel" className={tab === 'molecules' ? 'active' : ''} onClick={() => selectTab('molecules')}><Atom size={15} />{t('molecules')}</button>
        <button id="analysis-tab-data" role="tab" aria-selected={tab === 'data'} aria-controls="analysis-view-panel" className={tab === 'data' ? 'active' : ''} onClick={() => selectTab('data')}><Database size={14} />{t('data')}</button>
      </div>
      <div className="analysis-content" id="analysis-view-panel" role="tabpanel" aria-labelledby={`analysis-tab-${tab}`} aria-live="polite">
        {isMixing && <EmptyState icon={<span className="spinner" />} title="Calculating reaction…" description="Checking safety rules, limiting reagents, conservation, and solution equilibria." />}
        {!isMixing && !result && <EmptyState icon={<FlaskConical size={28} />} title="Ready for your hypothesis" description="Measure your reagents, then select Mix & observe. Equations, products, pH, and calculations will appear here." />}
        {!isMixing && result && tab === 'reaction' && <>
          {blocked ? <div className="blocked-result"><div className="blocked-icon"><ShieldAlert size={25} /></div><h3>Simulation blocked</h3><p>{result.warnings[0]}</p><span>Safety interlock · no products generated</span></div> : result.hasReaction && primaryRule ? <>
            <div className="reaction-type-row"><span className="reaction-type-badge">{primaryRule.type}</span><span className="validated-label"><Check size={12} />Atom balanced</span></div>
            <div className="equation-card"><span>{result.overallEquation ? 'OVERALL BALANCED EQUATION' : 'BALANCED EQUATION'}</span><strong>{result.overallEquation ?? formatEquation(primaryRule)}</strong>{result.overallEquation && <small>Derived from the validated steps below</small>}</div>
            {result.steps.length > 1 && <details className="reaction-steps"><summary>View {result.steps.length} reaction steps<ChevronDown size={14} /></summary><div>{result.steps.map((step, index) => <div key={step.rule.id}><span>STEP {index + 1}</span><code>{formatEquation(step.rule)}</code><small>Extent: {step.extent.toFixed(5)} mol · Limiting: {limitingReagentIds(step).map((id) => getChemical(id).formula).join(' + ')}</small></div>)}</div></details>}
            <div className="metric-grid">
              <div className="metric-card ph-metric"><span>pH <small>25 °C ref.</small></span><strong>{result.pH == null ? '—' : result.pH.toFixed(2)}</strong><div className="ph-mini-track"><i style={{ left: `${Math.max(0, Math.min(100, (result.pH ?? 0) / 14 * 100))}%`, background: indicatorResult('universal', result.pH).color }} /></div></div>
              <div className="metric-card"><span><Thermometer size={12} />Temperature</span><strong>{result.temperatureC.toFixed(1)}<small> °C</small></strong><em className={result.temperatureChangeC >= 0 ? 'warm' : 'cool'}>{result.temperatureChangeC >= 0 ? '+' : ''}{result.temperatureChangeC.toFixed(2)} °C est.</em></div>
              <div className="metric-card limiting-metric"><span>Limiting reagent{limiting.length > 1 ? 's' : ''}</span><strong className="metric-formula">{limitingNames || '—'}</strong><em>{limiting.length > 1 ? 'Exact stoichiometric ratio · both fully consumed' : limiting.length === 1 ? getChemical(limiting[0]).name : 'No reaction'}</em></div>
              <div className="metric-card"><span>{result.gasMoles > 0 ? 'Gas produced' : result.precipitateMoles > 0 ? 'Solid formed' : 'Reaction extent'}</span><strong>{result.gasMoles > 0 ? result.gasVolumeML.toFixed(0) : result.precipitateMoles > 0 ? result.precipitateMoles.toFixed(4) : (result.steps[0]?.extent.toFixed(4) ?? '0')}<small>{result.gasMoles > 0 ? ' mL' : ' mol'}</small></strong><em>{result.gasMoles > 0 ? 'ideal gas estimate' : result.precipitateMoles > 0 ? 'precipitate / deposit' : 'per first step'}</em></div>
            </div>
            {result.products.length > 0 && <div className="products-section"><div className="subsection-title"><h3>Products formed</h3><span>{result.products.length} species</span></div><div className="product-list">{result.products.slice(0, 5).map((product) => {
              const chemical = getChemical(product.chemicalId);
              return <div className="product-item" key={product.chemicalId}><span className="product-dot" style={{ background: product.isPrecipitate || product.isDeposition ? chemical.color : result.solutionColor, borderColor: chemical.color }} /><div><strong>{chemical.name}</strong><span>{chemical.formula} · {product.state === 'aqueous' ? '(aq)' : product.state === 'gas' ? '(g)' : product.state === 'solid' ? '(s)' : '(l)'}</span></div><div><strong>{product.moles.toFixed(4)} mol</strong><span>{product.mass >= 0.01 ? `${product.mass.toFixed(3)} g` : `${(product.mass * 1000).toFixed(2)} mg`}</span></div></div>;
            })}</div></div>}
            <div className="explanation-card"><div><Info size={15} /><h3>Why this happens</h3></div><p>{primaryRule.explanation}</p><div className="observation-note"><span>OBSERVATION</span><p>{primaryRule.observation}</p></div></div>
          </> : <div className="no-reaction-result"><div className="no-reaction-icon"><FlaskConical size={25} /></div><h3>{reagents.length === 1 ? 'Baseline calculated' : 'No validated reaction'}</h3><p>{result.message}</p>{result.pH != null && <div className="baseline-ph"><span>Estimated pH</span><strong>{result.pH.toFixed(2)}</strong></div>}<div className="mixture-note">Final mixture contains {result.finalSpecies.length} tracked {result.finalSpecies.length === 1 ? 'species' : 'species'}. No new products were assigned.</div></div>}
          {!blocked && result.pH != null && <div className="indicator-section"><div className="subsection-title"><h3>Indicator bench</h3><span>pH-based colour</span></div><div className="indicator-buttons">{indicatorIds.map((id) => <button key={id} className={indicator === id ? 'active' : ''} onClick={() => setIndicator(id)}>{indicatorShort[id]}</button>)}</div><div className="indicator-result"><div className="indicator-paper" style={{ background: indicatorValue.color }}><span /></div><div><strong>{indicatorValue.name}</strong><span>{indicatorValue.label}</span><small>{indicatorValue.range}</small></div></div></div>}
          <details className="assumptions-details"><summary><span><Info size={14} />Model & assumptions</span><ChevronDown size={14} /></summary><div><p>{result.phModel}</p><ul>{result.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul></div></details>
        </>}
        {!isMixing && result && tab === 'molecules' && <>
          <div className="molecule-level-toggle"><button className={level === 'molecular' ? 'active' : ''} onClick={() => setLevel('molecular')}>Molecular</button><button className={level === 'atomic' ? 'active' : ''} onClick={() => setLevel('atomic')}>Atomic / ionic</button></div>
          {result.hasReaction ? <MolecularView result={result} level={level} /> : <EmptyState icon={<Atom size={27} />} title="No reaction particles to compare" description="The current mixture has no validated reaction step. Add a guided experiment or change the reagents." />}
          {result.hasReaction && <div className="explanation-card molecular-explanation"><div><Info size={15} /><h3>Particle-level explanation</h3></div><p>{result.steps[result.steps.length - 1].rule.explanation}</p></div>}
        </>}
        {!isMixing && result && tab === 'data' && <div className="data-view">
          <div className="data-summary"><div><span>Total mass</span><strong>{result.totalMassG.toFixed(2)} g</strong></div><div><span>Total volume</span><strong>{result.totalVolumeML.toFixed(1)} mL</strong></div><div><span>Energy change</span><strong>{result.steps.reduce((sum, step) => sum + step.energyKJ, 0).toFixed(3)} kJ</strong></div><div><span>Gas at 101.325 kPa</span><strong>{result.gasVolumeML.toFixed(1)} mL</strong></div></div>
          <div className="subsection-title"><h3>Species balance</h3><span>moles</span></div>
          <div className="species-table"><div className="species-row species-head"><span>Species</span><span>Initial</span><span>Final</span></div>{result.finalSpecies.slice(0, 12).map((species) => {
            const chemical = getChemical(species.chemicalId);
            return <div className="species-row" key={species.chemicalId}><span><i style={{ background: chemical.color }} /><b>{chemical.formula}</b><small>{chemical.name}</small></span><span>{species.initialMoles.toFixed(5)}</span><span className={productIds.has(species.chemicalId) ? 'product-value' : ''}>{species.moles.toFixed(5)}</span></div>;
          })}</div>
          {result.steps.length > 0 && <div className="stoichiometry-list"><div className="subsection-title"><h3>Stoichiometry</h3><span>extent ξ</span></div>{result.steps.map((step, index) => <div key={step.rule.id}><span>Step {index + 1}</span><code>ξ = {step.extent.toFixed(6)} mol</code><small>ΔH = {step.energyKJ.toFixed(4)} kJ</small></div>)}</div>}
          <div className="data-model-note"><TriangleAlert size={15} /><p>{result.phModel}</p></div>
        </div>}
      </div>
      {result && !isMixing && <div className="analysis-footer"><button className="button button-report" onClick={openCurrentReport}><Download size={16} />{t('report')}</button><span>PDF · actual bench data</span></div>}
    </section>
  );
}
