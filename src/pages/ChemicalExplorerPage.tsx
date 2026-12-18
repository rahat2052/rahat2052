import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, ExternalLink, FlaskConical, Info, Plus, Search, ShieldCheck, X } from 'lucide-react';
import { parseFormula } from '../chemistry/calculations';
import { HazardBadge, SectionTitle } from '../components/ui';
import { chemicalExplorerEntries, chemicalMatches, experimentsForChemical, reactionsForChemical } from '../data/chemicalExplorer';
import { formatEquation } from '../data/reactions';
import { useApp } from '../lib/AppContext';
import { makeReagent } from '../lib/reagents';
import type { ChemicalCategory } from '../types/chemistry';

const categories: Array<'All' | ChemicalCategory> = ['All', 'Acid', 'Base', 'Salt', 'Element', 'Oxide', 'Organic', 'Solvent', 'Indicator'];

function Composition({ formula }: { formula: string }) {
  let composition: Array<[string, number]> = [];
  try { composition = Object.entries(parseFormula(formula)); } catch { /* Show unavailable rather than inventing a composition. */ }
  if (!composition.length) return <p className="explorer-unavailable">Composition unavailable for this notation.</p>;
  return <div className="composition-list">{composition.map(([symbol, count]) => <div key={symbol}><strong>{symbol}</strong><span>{count} {count === 1 ? 'atom' : 'atoms'} per formula unit</span></div>)}</div>;
}

export function ChemicalExplorerPage() {
  const {
    language, selectedChemicalId, reagents, addOrUpdateReagent, loadExperiment, navigate,
  } = useApp();
  const [selectedId, setSelectedId] = useState(selectedChemicalId);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<typeof categories[number]>('All');
  const [tab, setTab] = useState<'overview' | 'reactions' | 'safety'>('overview');
  const bn = language === 'bn';
  const selected = chemicalExplorerEntries.find((chemical) => chemical.id === selectedId) ?? chemicalExplorerEntries[0];
  const filtered = useMemo(() => chemicalExplorerEntries.filter((chemical) =>
    (category === 'All' || chemical.category === category) && chemicalMatches(chemical, query)), [query, category]);
  const reactions = reactionsForChemical(selected.id);
  const compatibleExperiments = experimentsForChemical(selected.id);
  const alreadyAdded = reagents.some((reagent) => reagent.chemicalId === selected.id);

  useEffect(() => {
    setSelectedId(selectedChemicalId);
    setQuery('');
    setCategory('All');
    setTab('overview');
  }, [selectedChemicalId]);
  useEffect(() => {
    if (filtered.length && !filtered.some((chemical) => chemical.id === selectedId)) {
      setSelectedId(filtered[0].id);
      setTab('overview');
    }
  }, [filtered, selectedId]);

  const addToLab = () => {
    if (alreadyAdded) { navigate('lab'); return; }
    if (addOrUpdateReagent(makeReagent(selected.id))) navigate('lab');
  };

  return <div className="chemical-explorer-page page-content">
    <SectionTitle
      eyebrow={bn ? 'রাসায়নিক এক্সপ্লোরার · সীমিত বেঞ্চ তালিকা' : 'CHEMICAL EXPLORER · CURATED BENCH SCOPE'}
      title={bn ? 'বিক্রিয়ার আগে পদার্থটি জানুন।' : 'Know the substance before the reaction.'}
      description={bn ? 'নাম, সূত্র ও প্রচলিত নামে খুঁজুন; ধর্ম, বিপদ এবং স্পষ্টভাবে সমর্থিত বিক্রিয়া দেখুন।' : 'Search names, formulae, and common names; inspect properties, hazards, and explicitly supported reactions.'}
      actions={<button className="button button-secondary" onClick={() => navigate('experiments')}><BookOpen size={16} />{bn ? 'পরীক্ষার তালিকা' : 'Experiment library'}</button>}
    />

    <div className="explorer-scope-note"><Info size={17} /><p>{bn ? 'তালিকাটি সম্পূর্ণ রাসায়নিক ডাটাবেস নয়। উৎস ও মডেলের সীমাবদ্ধতা প্রতিটি রেকর্ডে দেখানো হয়।' : 'This is not a complete chemical database. Source status and model limits are shown on every record; unsupported combinations are never implied.'}</p></div>

    <div className="chemical-explorer-toolbar panel">
      <div className="periodic-search"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={bn ? 'নাম, সূত্র বা প্রচলিত নাম…' : 'Name, formula, or common name…'} aria-label="Search chemicals" />{query && <button onClick={() => setQuery('')} aria-label="Clear chemical search"><X size={14} /></button>}</div>
      <label><span>{bn ? 'শ্রেণি' : 'Category'}</span><select value={category} onChange={(event) => setCategory(event.target.value as typeof categories[number])}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
      <div className="periodic-match-count"><strong>{filtered.length}</strong><span>of {chemicalExplorerEntries.length} bench substances</span></div>
    </div>

    <div className="chemical-explorer-layout">
      <section className="panel chemical-explorer-list-panel">
        <div className="panel-header"><div><h2>{bn ? 'রাসায়নিক রেকর্ড' : 'Chemical records'}</h2><p>{bn ? 'বিস্তারিত দেখতে নির্বাচন করো' : 'Select a record for details'}</p></div></div>
        <div className="chemical-explorer-list">{filtered.map((chemical) => <button key={chemical.id} className={selected.id === chemical.id ? 'active' : ''} aria-pressed={selected.id === chemical.id} onClick={() => { setSelectedId(chemical.id); setTab('overview'); }}>
          <span className={`chemical-mini-tile category-${chemical.category.toLowerCase()}`}>{chemical.formula}</span>
          <span><strong>{chemical.name}</strong><small>{chemical.synonyms[0] ?? chemical.category}</small></span>
          <i className={`hazard-dot hazard-bg-${chemical.hazardLevel}`} title={chemical.hazardLevel} />
        </button>)}{!filtered.length && <div className="list-empty"><Search size={24} /><p>No chemicals match “{query}”.</p><button onClick={() => { setQuery(''); setCategory('All'); }}>Clear filters</button></div>}</div>
      </section>

      <aside className="panel chemical-detail-panel">
        <div className="chemical-detail-hero">
          <div className={`chemical-detail-formula category-${selected.category.toLowerCase()}`}>{selected.formula}</div>
          <div><span className="eyebrow">{selected.category} · BENCH RECORD</span><h2>{selected.name}</h2><p>{selected.description}</p><div className="chemical-detail-badges"><HazardBadge level={selected.hazardLevel} />{selected.synonyms.map((synonym) => <span key={synonym}>{synonym}</span>)}</div></div>
        </div>
        <div className="chemical-detail-actions"><button className="button button-primary" onClick={addToLab}>{alreadyAdded ? <ArrowRight size={16} /> : <Plus size={16} />}{alreadyAdded ? (bn ? 'মাপা রিএজেন্ট খোলো' : 'Open measured reagent') : (bn ? 'ল্যাবে যোগ করো' : 'Add to lab')}</button>{compatibleExperiments[0] && <button className="button button-secondary" onClick={() => loadExperiment(compatibleExperiments[0].id)}><FlaskConical size={16} />{bn ? 'সামঞ্জস্যপূর্ণ পরীক্ষা' : 'Compatible experiment'}</button>}</div>
        <div className="element-detail-tabs chemical-detail-tabs" role="tablist" aria-label="Chemical detail views">{(['overview', 'reactions', 'safety'] as const).map((item) => <button key={item} role="tab" aria-selected={tab === item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>{item === 'overview' ? (bn ? 'সংক্ষেপ' : 'Overview') : item === 'reactions' ? (bn ? 'বিক্রিয়া' : 'Reactions & experiments') : (bn ? 'নিরাপত্তা ও উৎস' : 'Safety & sources')}</button>)}
        </div>

        <div className="chemical-detail-content">
          {tab === 'overview' && <>
            <div className="property-grid chemical-property-grid">
              <div><span>Molar mass</span><strong>{selected.molarMass.toFixed(3)} g/mol</strong></div>
              <div><span>Physical form / state</span><strong>{selected.form} · {selected.state}</strong></div>
              <div><span>Density used by model</span><strong>{selected.density} g/mL</strong></div>
              <div><span>Default measurement</span><strong>{selected.defaultAmount} {selected.form === 'solid' ? 'g' : 'mL'}{selected.defaultConcentration ? ` · ${selected.defaultConcentration} M` : ''}</strong></div>
              <div className="property-wide"><span>Solubility / conditions stated in record</span><strong>{selected.solubility ?? 'Not available'}</strong></div>
              <div className="property-wide"><span>Structure identifier</span><strong>Not imported — no identifier is fabricated</strong></div>
            </div>
            <section className="explorer-detail-section"><h3>Composition from the displayed neutral formula</h3><Composition formula={selected.formula} /></section>
            <section className="explorer-detail-section"><h3>Uses in this learning environment</h3><p>{selected.uses}</p></section>
            <div className="model-disclaimer">Density, concentration limits, solubility text, and property values are teaching-model inputs, not a complete certified compound datasheet.</div>
          </>}

          {tab === 'reactions' && <>
            <section className="explorer-detail-section"><div className="subsection-title"><h3>Explicit reaction rules</h3><span>{reactions.length} linked</span></div>{reactions.length ? <div className="explorer-reaction-list">{reactions.map(({ rule, role }) => <article key={`${rule.id}-${role}`}><div><span className="reaction-type-badge">{rule.type}</span><span className="level-badge">{role}</span></div><code>{formatEquation(rule)}</code><p>{rule.conditions}</p>{rule.modelNote && <small>{rule.modelNote}</small>}</article>)}</div> : <p className="explorer-unavailable">No explicit rule lists this substance. This does not prove that it is chemically inactive.</p>}</section>
            <section className="explorer-detail-section"><div className="subsection-title"><h3>Compatible experiment templates</h3><span>{compatibleExperiments.length} linked</span></div>{compatibleExperiments.length ? <div className="explorer-experiment-list">{compatibleExperiments.map((experiment) => <button key={experiment.id} onClick={() => loadExperiment(experiment.id)}><FlaskConical size={17} /><span><strong>{bn ? experiment.titleBn : experiment.title}</strong><small>{experiment.objective}</small></span><ArrowRight size={15} /></button>)}</div> : <p className="explorer-unavailable">No guided template directly lists this substance. It may still appear as a calculated product in a linked rule.</p>}</section>
          </>}

          {tab === 'safety' && <>
            <div className="safety-callout"><ShieldCheck size={19} /><div><strong>Hazard prompt · not an SDS</strong><p>{selected.hazard}</p></div></div>
            <section className="explorer-detail-section"><h3>Source and validation status</h3><div className="explorer-source-list">{selected.sources.map((source) => <article key={source.id}><div><strong>{source.label}</strong><span className={`source-status source-${source.status}`}>{source.status === 'editorial-review-required' ? 'Editorial · review required' : 'External link · not imported'}</span></div><p>{source.detail}</p>{source.url && <a href={source.url} target="_blank" rel="noreferrer">Open external reference<ExternalLink size={13} /></a>}</article>)}</div></section>
            <p className="model-disclaimer">Never use this page as a real-world handling protocol. Consult current institutional Safety Data Sheets, risk assessments, training, PPE, ventilation, and supervision.</p>
          </>}
        </div>
      </aside>
    </div>
  </div>;
}
