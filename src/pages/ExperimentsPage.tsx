import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Check, CheckCircle2, Clock3, FlaskConical, Lightbulb, Play, Search, ShieldCheck, Sparkles, X } from 'lucide-react';
import { ExperimentGuide } from '../components/ExperimentGuide';
import { ProgressRing, SectionTitle } from '../components/ui';
import { getChemical } from '../data/chemicals';
import { experimentCategories, experiments } from '../data/experiments';
import { totalExperiments, useApp } from '../lib/AppContext';
import type { ExperimentDefinition } from '../types/chemistry';

export function ExperimentsPage() {
  const { loadExperiment, progress, language, navigate, notify } = useApp();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [level, setLevel] = useState('All levels');
  const [selected, setSelected] = useState<ExperimentDefinition | null>(null);
  const [selectedInitialTab, setSelectedInitialTab] = useState<'procedure' | 'quiz'>('procedure');
  const [mode, setMode] = useState<'guided' | 'challenge'>('guided');
  const filtered = useMemo(() => experiments.filter((experiment) => {
    const q = query.toLowerCase().trim();
    return (category === 'All' || experiment.category === category) && (level === 'All levels' || experiment.level === level) && (!q || `${experiment.title} ${experiment.titleBn} ${experiment.objective} ${experiment.category}`.toLowerCase().includes(q));
  }), [query, category, level]);
  const featured = experiments[0];
  const openExperiment = (experiment: ExperimentDefinition, initialTab: 'procedure' | 'quiz' = 'procedure') => {
    setSelected(experiment);
    setSelectedInitialTab(initialTab);
  };
  const startExperiment = (experiment: ExperimentDefinition) => {
    if (mode === 'challenge') openExperiment(experiment, 'quiz');
    else loadExperiment(experiment.id);
  };
  return <div className="experiments-page page-content">
    <SectionTitle eyebrow="GUIDED INQUIRY · SSC / HSC / UNIVERSITY" title="Experiment Library" description="Follow a procedure, then change the variables and test what you predicted."
      actions={<div className="library-progress"><ProgressRing value={progress.completedExperiments.length / totalExperiments} size={48}><span>{progress.completedExperiments.length}</span></ProgressRing><div><strong>Your progress</strong><span>{progress.completedExperiments.length} of {totalExperiments} completed</span></div></div>} />
    <div className="learning-mode-bar panel"><span>{mode === 'challenge' ? 'Challenge mode assesses the concept question; it does not reward random clicking.' : 'Choose a guided activity, open the bench, or try a concept challenge.'}</span><div role="group" aria-label="Learning mode"><button className={mode === 'guided' ? 'active' : ''} aria-pressed={mode === 'guided'} onClick={() => setMode('guided')}><BookOpen size={14} />Guided mode</button><button onClick={() => { navigate('lab'); notify('Free exploration opened. Choose supported bench chemicals; unsupported mixtures remain unassigned.', 'info'); }}><FlaskConical size={14} />Free exploration</button><button className={mode === 'challenge' ? 'active' : ''} aria-pressed={mode === 'challenge'} onClick={() => setMode('challenge')}><Lightbulb size={14} />Challenge mode</button></div></div>
    {mode === 'challenge' && <div className="challenge-note" role="status">Select Start challenge on any experiment. Answer its conceptual question, read the explanation, then continue to the same measured lab preset for practice.</div>}
    <section className="featured-experiment">
      <div className="featured-copy"><span className="featured-label"><Sparkles size={14} />FEATURED INVESTIGATION</span><h2>{language === 'bn' ? featured.titleBn : featured.title}</h2><p>{language === 'bn' ? featured.objectiveBn : featured.objective}</p><div className="featured-meta"><span><Clock3 size={14} />{featured.duration}</span><span><BookOpen size={14} />{featured.level}</span><span><FlaskConical size={14} />{featured.chemicals.map((id) => getChemical(id).formula).join(' + ')}</span></div><div className="featured-actions"><button className="button button-lime" onClick={() => startExperiment(featured)}><Play size={16} fill="currentColor" />{mode === 'challenge' ? 'Start challenge' : 'Start experiment'}</button><button className="button button-ghost-light" onClick={() => openExperiment(featured)}>View procedure<ArrowRight size={16} /></button></div></div>
      <div className="featured-visual"><div className="featured-orbit orbit-one" /><div className="featured-orbit orbit-two" /><FlaskConical size={92} strokeWidth={1} /><span className="featured-molecule molecule-a">H⁺</span><span className="featured-molecule molecule-b">OH⁻</span><span className="featured-molecule molecule-c">H₂O</span><div className="featured-equation">HCl + NaOH <span>→</span> NaCl + H₂O</div></div>
    </section>
    <div className="experiment-filters panel"><div className="experiment-search"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search experiments, topics, or বাংলা titles…" aria-label="Search experiments" />{query && <button onClick={() => setQuery('')} aria-label="Clear experiment search"><X size={14} /></button>}</div><select value={level} onChange={(event) => setLevel(event.target.value)} aria-label="Filter by difficulty level"><option>All levels</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></div>
    <div className="experiment-category-tabs">{experimentCategories.map((item) => <button key={item} className={category === item ? 'active' : ''} onClick={() => setCategory(item)}>{item}</button>)}</div>
    <div className="experiment-result-count"><span>{filtered.length} {filtered.length === 1 ? 'experiment' : 'experiments'}</span><small>Every “Start” button loads measured reagents into the live reaction engine.</small></div>
    {filtered.length ? <div className="experiment-card-grid">{filtered.map((experiment) => {
      const completed = progress.completedExperiments.includes(experiment.id);
      return <article key={experiment.id} className="experiment-card panel" style={{ '--experiment-accent': experiment.accent } as React.CSSProperties}>
        <div className="experiment-card-accent" /><div className="experiment-card-top"><span className="experiment-category">{experiment.category}</span>{completed ? <span className="completed-badge"><CheckCircle2 size={13} />Completed</span> : <span className="level-badge">{experiment.level}</span>}</div>
        <button className="experiment-card-main" onClick={() => openExperiment(experiment)}><h2>{language === 'bn' ? experiment.titleBn : experiment.title}</h2><p>{language === 'bn' ? experiment.objectiveBn : experiment.objective}</p><div className="experiment-chemicals">{experiment.chemicals.map((id) => <span key={id}>{getChemical(id).formula}</span>)}</div></button>
        <div className="experiment-card-footer"><span><Clock3 size={13} />{experiment.duration}</span><div><button onClick={() => openExperiment(experiment)}>Details</button><button className="start-experiment-button" onClick={() => startExperiment(experiment)}><Play size={13} fill="currentColor" />{mode === 'challenge' ? 'Challenge' : 'Start'}<ArrowRight size={14} /></button></div></div>
      </article>;
    })}</div> : <div className="panel experiment-empty"><Search size={28} /><h3>No experiments match</h3><p>Try another topic or clear your filters.</p><button className="button button-secondary" onClick={() => { setQuery(''); setCategory('All'); setLevel('All levels'); }}>Clear filters</button></div>}
    <section className="expansion-note"><div><ShieldCheck size={20} /><span><strong>Controlled scope, honest simulations</strong><small>Only validated reactions appear as runnable experiments. Advanced modules are explicitly marked as planned.</small></span></div><div className="roadmap-chips"><span>Organic bench reactions · planned</span><span>Electrochemistry · planned</span><span>Crystallization · planned</span><span>Thermochemistry · partial</span></div></section>
    {selected && <ExperimentGuide key={`${selected.id}-${selectedInitialTab}`} experiment={selected} initialTab={selectedInitialTab} challenge={selectedInitialTab === 'quiz'} onClose={() => setSelected(null)} />}
  </div>;
}
