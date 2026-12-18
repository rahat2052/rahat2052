import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import { ArrowLeftRight, ArrowRight, Atom, Beaker, BookOpen, Box, Check, ChevronRight, Copy, Cylinder, Database, Droplets, Flame, FlaskConical, Gauge, Info, Play, Plus, RotateCcw, RotateCw, Save, Scale, ShieldCheck, Thermometer, TestTube, Pipette, Trash2, X } from 'lucide-react';
import { experiments } from '../data/experiments';
import { getChemical } from '../data/chemicals';
import { chemistryEngine } from '../engines/registry';
import { useApp } from '../lib/AppContext';
import { vesselCapacities } from '../lib/reagents';
import type { EquipmentId } from '../types/chemistry';
import { AnalysisPanel, type AnalysisTab } from './AnalysisPanel';
import { ChemicalInventory } from './ChemicalInventory';
import { ExperimentGuide } from './ExperimentGuide';
import { LabVessel } from './LabVessel';
import { TwoVesselPanel } from './TwoVesselPanel';
import { SectionTitle } from './ui';

const Laboratory3D = lazy(() => import('./Laboratory3D'));

const tools: Array<{ id: EquipmentId; label: string; icon: ComponentType<{ size?: number; strokeWidth?: number }> }> = [
  { id: 'beaker', label: 'Beaker', icon: Beaker }, { id: 'flask', label: 'Conical flask', icon: FlaskConical },
  { id: 'test-tube', label: 'Test tube', icon: TestTube }, { id: 'cylinder', label: 'Measuring cylinder', icon: Cylinder },
  { id: 'dropper', label: 'Dropper / indicators', icon: Pipette }, { id: 'thermometer', label: 'Thermometer', icon: Thermometer },
  { id: 'ph-meter', label: 'pH meter', icon: Gauge }, { id: 'balance', label: 'Electronic balance', icon: Scale },
  { id: 'burner', label: 'Bunsen burner', icon: Flame }, { id: 'stirrer', label: 'Glass stirrer', icon: RotateCw },
];

export function LabPage({ onHelp }: { onHelp: () => void }) {
  const {
    reagents, removeReagent, result, isMixing, runReaction, resetLab, vessel, changeVessel,
    initialTemperatureC, changeTemperature, experimentTitle, setExperimentTitle, currentExperiment,
    loadExperiment, guideVisible, setGuideVisible, saveCurrentExperiment, duplicateCurrentExperiment, navigate, t,
  } = useApp();
  const [activeTool, setActiveTool] = useState<EquipmentId>('beaker');
  const [stirring, setStirring] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [workspaceView, setWorkspaceView] = useState<'laboratory' | 'molecules' | 'analysis'>('laboratory');
  const [analysisTab, setAnalysisTab] = useState<AnalysisTab>('reaction');
  const [show3D, setShow3D] = useState(false);
  const threeToggleRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (['beaker', 'flask', 'test-tube', 'cylinder'].includes(vessel)) setActiveTool(vessel); }, [vessel]);
  useLayoutEffect(() => {
    if (typeof performance === 'undefined' || !performance.getEntriesByName('lumen-view-start', 'mark').length) return;
    performance.mark('lumen-view-end');
    performance.measure('lumen-view-render', 'lumen-view-start', 'lumen-view-end');
  }, [workspaceView, analysisTab]);
  const toggle3D = () => {
    if (!show3D && typeof performance !== 'undefined') {
      performance.clearMarks('lumen-3d-start');
      performance.clearMarks('lumen-3d-ready');
      performance.clearMeasures('lumen-3d-load');
      performance.mark('lumen-3d-start');
    }
    setShow3D((old) => !old);
  };
  const close3D = () => {
    setShow3D(false);
    requestAnimationFrame(() => threeToggleRef.current?.focus());
  };
  const activateTool = (id: EquipmentId) => {
    if (['beaker', 'flask', 'test-tube', 'cylinder'].includes(id)) changeVessel(id);
    if (id === 'burner') changeTemperature(initialTemperatureC > 25 ? 25 : 80);
    if (id === 'stirrer') setStirring((old) => !old);
    setActiveTool(id);
  };
  const markViewStart = () => {
    if (typeof performance === 'undefined') return;
    performance.clearMarks('lumen-view-start');
    performance.clearMarks('lumen-view-end');
    performance.clearMeasures('lumen-view-render');
    performance.mark('lumen-view-start');
  };
  const selectWorkspaceView = (view: 'laboratory' | 'molecules' | 'analysis') => {
    const nextTab = view === 'molecules' ? 'molecules' : 'reaction';
    if (view !== workspaceView || nextTab !== analysisTab) markViewStart();
    setWorkspaceView(view);
    setAnalysisTab(nextTab);
    if (window.matchMedia('(max-width: 1200px)').matches) {
      const selector = view === 'laboratory' ? '.bench-panel' : '.analysis-panel';
      document.querySelector(selector)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }
  };
  const selectAnalysisTab = (tab: AnalysisTab) => {
    const nextView = tab === 'molecules' ? 'molecules' : 'analysis';
    if (tab !== analysisTab || nextView !== workspaceView) markViewStart();
    setAnalysisTab(tab);
    setWorkspaceView(nextView);
  };
  const capacity = vesselCapacities[vessel] ?? 250;
  return (
    <div className="lab-page page-content">
      <SectionTitle eyebrow="CHEMISTRY · VIRTUAL BENCH 01" title="Chemistry Laboratory" description="Measure. Mix. Observe. Understand the science behind every change."
        actions={<><button className="button button-secondary" onClick={() => navigate('experiments')}><BookOpen size={17} />{t('guided')}</button><button className="button button-secondary" onClick={duplicateCurrentExperiment}><Copy size={16} />Duplicate</button><button className="button button-primary" onClick={saveCurrentExperiment}><Save size={16} />{t('save')}</button></>} />
      <div className="experiment-identity-bar">
        <div className="experiment-identity-icon"><FlaskConical size={19} /></div>
        <div className="experiment-title-field"><span>EXPERIMENT TITLE</span><input value={experimentTitle} onChange={(event) => setExperimentTitle(event.target.value)} aria-label="Experiment title" /></div>
        {currentExperiment && <button className="guided-badge" onClick={() => setGuideOpen(true)}><BookOpen size={13} />Guided<ChevronRight size={13} /></button>}
        <div className="engine-status"><span><i />Reaction engine v{chemistryEngine.modelVersion}</span><button onClick={onHelp}>Ideal-solution model<Info size={13} /></button></div>
      </div>
      {currentExperiment && guideVisible && <div className="guide-strip"><div><BookOpen size={18} /><span><strong>Guided experiment loaded</strong><small>{currentExperiment.objective}</small></span></div><button onClick={() => setGuideOpen(true)}>View procedure<ArrowRight size={14} /></button><button className="icon-button" onClick={() => setGuideVisible(false)} aria-label="Dismiss guide"><X size={16} /></button></div>}
      <div className="workspace-view-switch" role="tablist" aria-label="Experiment visualization views">
        <button id="workspace-tab-laboratory" role="tab" aria-selected={workspaceView === 'laboratory'} aria-controls="lab-workspace" className={workspaceView === 'laboratory' ? 'active' : ''} onClick={() => selectWorkspaceView('laboratory')}><Beaker size={15} />Laboratory</button>
        <button id="workspace-tab-molecules" role="tab" aria-selected={workspaceView === 'molecules'} aria-controls="lab-workspace" className={workspaceView === 'molecules' ? 'active' : ''} onClick={() => selectWorkspaceView('molecules')}><Atom size={15} />Molecules</button>
        <button id="workspace-tab-analysis" role="tab" aria-selected={workspaceView === 'analysis'} aria-controls="lab-workspace" className={workspaceView === 'analysis' ? 'active' : ''} onClick={() => selectWorkspaceView('analysis')}><Database size={15} />Analysis</button>
      </div>
      <div className="lab-grid" id="lab-workspace" role="tabpanel" aria-labelledby={`workspace-tab-${workspaceView}`} data-workspace-view={workspaceView}>
        <ChemicalInventory />
        <section className="panel bench-panel">
          <div className="panel-header bench-header"><div><h2>Primary reaction vessel</h2><p>{tools.find((tool) => tool.id === vessel)?.label ?? 'Beaker'} · borosilicate glass</p></div><div><span className="capacity-badge">{capacity} mL</span><button ref={threeToggleRef} className="button button-secondary three-toggle" onClick={toggle3D} aria-pressed={show3D} aria-controls={show3D ? 'laboratory-3d-panel' : undefined}><Box size={15} />{show3D ? 'Hide 3D' : '3D lab'}</button><button className="icon-button" onClick={resetLab} title="Reset bench" aria-label="Reset bench"><RotateCcw size={16} /></button></div></div>
          <div className="equipment-toolbar" role="group" aria-label="Laboratory equipment">{tools.map((tool) => {
            const Icon = tool.icon;
            const selected = activeTool === tool.id || (tool.id === 'stirrer' && stirring);
            return <button key={tool.id} className={selected ? 'active' : ''} onClick={() => activateTool(tool.id)} title={tool.label} aria-label={tool.label} aria-pressed={selected}><Icon size={18} strokeWidth={1.7} /><span>{tool.label.split(' ')[0]}</span></button>;
          })}</div>
          <div className="reagent-tray">
            {reagents.length ? reagents.map((reagent, index) => {
              const chemical = getChemical(reagent.chemicalId);
              return <div className="reagent-chip" key={reagent.uid}><span className="reagent-index">{String.fromCharCode(65 + index)}</span><div><strong>{chemical.formula}</strong><span>{reagent.amount} {reagent.unit}{chemical.form === 'solution' ? ` · ${reagent.concentration.toFixed(2)} M` : ''}</span></div><button onClick={() => removeReagent(reagent.uid)} aria-label={`Remove ${chemical.name}`}><X size={13} /></button></div>;
            }) : <button className="empty-reagent-tray" onClick={() => document.querySelector<HTMLInputElement>('.inventory-search input')?.focus()}><Plus size={15} />Select a chemical from the inventory to measure and add it</button>}
          </div>
          <LabVessel vessel={vessel} reagents={reagents} result={result} isMixing={isMixing} stirring={stirring} activeTool={activeTool} initialTemperatureC={initialTemperatureC} />
          <div className="bench-controls">
            <div className="temperature-control"><div><span><Thermometer size={14} />Initial temperature</span><output>{initialTemperatureC.toFixed(0)} °C</output></div><input type="range" min="5" max="95" step="1" value={initialTemperatureC} onChange={(event) => changeTemperature(Number(event.target.value))} aria-label="Initial temperature" /><div className="range-labels"><span>5 °C</span><span>25 °C</span><span>95 °C</span></div></div>
            <div className="bench-control-buttons"><button className={`stir-button ${stirring ? 'active' : ''}`} onClick={() => { setStirring((old) => !old); setActiveTool('stirrer'); }} aria-pressed={stirring}><RotateCw size={16} className={stirring ? 'spin' : ''} /><span>Stir<small>Visual mixing</small></span><i>{stirring ? 'ON' : 'OFF'}</i></button><button className="run-button" onClick={runReaction} disabled={isMixing || !reagents.length}>{isMixing ? <span className="spinner" /> : result ? <RotateCw size={17} /> : <Play size={17} fill="currentColor" />}<span>{isMixing ? 'Simulating…' : result ? 'Run again' : t('mix')}</span>{!isMixing && <ChevronRight size={16} />}</button></div>
          </div>
          <div className="bench-footnote"><ShieldCheck size={13} /><span>Virtual training only · Real laboratory work requires training, PPE, and supervision.</span></div>
        </section>
        <AnalysisPanel activeTab={analysisTab} onTabChange={selectAnalysisTab} />
      </div>
      {show3D && <Suspense fallback={<div className="three-loading panel" id="laboratory-3d-panel" role="status"><Box size={20} /><span>Loading the opt-in 3D renderer…</span><small>The synchronized 2D laboratory above remains available.</small></div>}><Laboratory3D reagents={reagents} result={result} capacity={capacity} vessel={vessel} stirring={stirring} isMixing={isMixing} initialTemperatureC={initialTemperatureC} onClose={close3D} /></Suspense>}
      <TwoVesselPanel />
      <div className="lab-model-footer"><button onClick={onHelp}><Info size={14} />What this simulation does—and does not—model</button><span>pH reference: 25 °C · Pressure: 101.325 kPa · Local storage enabled</span></div>
      <section className="quick-experiments"><div className="subsection-title"><div><span className="eyebrow">CONTINUE EXPLORING</span><h2>Start with a guided investigation</h2></div><button onClick={() => navigate('experiments')}>View all experiments<ArrowRight size={15} /></button></div><div className="quick-experiment-grid">{[experiments[2], experiments[3], experiments[6]].map((experiment) => <button key={experiment.id} className="quick-experiment-card" onClick={() => loadExperiment(experiment.id)}><div className="quick-experiment-accent" style={{ background: experiment.accent }} /><div className="quick-experiment-top"><span>{experiment.category}</span><small>{experiment.duration}</small></div><h3>{experiment.title}</h3><div><span className="level-badge">{experiment.level}</span><span className="round-arrow"><ArrowRight size={16} /></span></div></button>)}</div></section>
      {guideOpen && currentExperiment && <ExperimentGuide experiment={currentExperiment} onClose={() => setGuideOpen(false)} />}
    </div>
  );
}
