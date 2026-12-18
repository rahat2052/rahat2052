import { lazy, Suspense, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Info, ShieldCheck, TriangleAlert, X } from 'lucide-react';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { MobileNav, Sidebar } from './components/Sidebar';
import { Topbar } from './components/Topbar';
import { ReportModal } from './components/ReportModal';
import { Modal } from './components/ui';
import { AppProvider, useApp } from './lib/AppContext';
import { LabPage } from './components/LabPage';

const PeriodicPage = lazy(() => import('./pages/PeriodicPage').then((module) => ({ default: module.PeriodicPage })));
const ChemicalExplorerPage = lazy(() => import('./pages/ChemicalExplorerPage').then((module) => ({ default: module.ChemicalExplorerPage })));
const CalculatorsPage = lazy(() => import('./pages/CalculatorsPage').then((module) => ({ default: module.CalculatorsPage })));
const ExperimentsPage = lazy(() => import('./pages/ExperimentsPage').then((module) => ({ default: module.ExperimentsPage })));
const LearningPage = lazy(() => import('./pages/LearningPage').then((module) => ({ default: module.LearningPage })));
const ReportsPage = lazy(() => import('./pages/ReportsPage').then((module) => ({ default: module.ReportsPage })));

function ModelNotes({ onClose }: { onClose: () => void }) {
  const { navigate } = useApp();
  return <Modal title="Safety, evidence & model notes" subtitle="What Lumen calculates—and where the educational model stops" onClose={onClose} wide className="model-notes-modal">
    <div className="model-intro"><ShieldCheck size={25} /><div><strong>A virtual teaching laboratory, not a real-world handling guide.</strong><p>Never use this simulation as evidence that a chemical procedure is safe. Real laboratory work requires institutional risk assessment, trained supervision, suitable PPE, ventilation, and current Safety Data Sheets.</p></div></div>
    <div className="model-note-grid"><section><h3><CheckCircle2 size={18} />Implemented & tested</h3><ul><li>Structured, atom-balanced reaction rules with mole-based limiting-reagent calculations.</li><li>Mass-conservation checks across every bundled reaction rule.</li><li>Stepwise neutralization and derived overall equations.</li><li>Ideal-dilute pH, selected weak equilibria and buffer estimates at 25 °C.</li><li>Ideal-gas volumes, adiabatic temperature estimates, and indicator colours.</li><li>Local experiment storage, learning progress, and actual-data PDF reports.</li></ul></section><section><h3><TriangleAlert size={18} />Known scientific limitations</h3><ul><li>No reaction kinetics, exact molecular dynamics, surface-area effects, or stirring-rate model.</li><li>No general activity-coefficient, saturation, or multi-equilibrium solver.</li><li>Additive volumes and ideal-dilute behaviour are approximations.</li><li>Temperature estimates ignore heat loss, boiling, and phase changes.</li><li>Unsupported mixtures receive no invented products; some real reactions are therefore unavailable.</li><li>The equation balancer accepts neutral formulae, not general charged ionic equations.</li></ul></section></div>
    <div className="model-scope"><Info size={18} /><div><strong>Reference coverage ≠ bench coverage</strong><p>All 118 elements are available in the periodic reference. Only explicitly listed substances with validated rules can be used in the reaction bench. Missing physical values remain blank or marked unavailable; superheavy predictions are not presented as measurements.</p></div></div>
    <div className="model-sources"><h3>Data & curriculum sources</h3><p>Element physical data: Bowserinator/Periodic-Table-JSON (CC BY-SA 3.0), with oxidation-state data from andrejewski/periodic-table (MIT). Molar masses use the bundled atomic-mass reference, rounded for teaching calculations; elements without a standard atomic weight use a disclosed isotope/mass-number reference. Full license notices are included in <code>public/</code>.</p><div><a href="https://github.com/Bowserinator/Periodic-Table-JSON" target="_blank" rel="noreferrer">Element data source<ArrowRight size={13} /></a><a href="https://github.com/andrejewski/periodic-table" target="_blank" rel="noreferrer">Oxidation-state data<ArrowRight size={13} /></a><a href="https://nctb.gov.bd/" target="_blank" rel="noreferrer">NCTB official resources<ArrowRight size={13} /></a></div><p>The HSC pathway is an educational topic map, not official NCTB endorsement. Verify against the current syllabus and textbook edition.</p></div>
    <div className="modal-actions"><button className="button button-secondary" onClick={() => { navigate('learn'); onClose(); }}>Open learning path</button><button className="button button-primary" onClick={() => { navigate('experiments'); onClose(); }}>Browse validated experiments<ArrowRight size={16} /></button></div>
  </Modal>;
}

function Toast() {
  const { toast, dismissToast } = useApp();
  if (!toast) return null;
  return <div className={`toast toast-${toast.type}`} role="status">{toast.type === 'success' ? <Check size={18} /> : toast.type === 'error' ? <TriangleAlert size={18} /> : <Info size={18} />}<span>{toast.message}</span><button onClick={dismissToast} aria-label="Dismiss notification"><X size={15} /></button></div>;
}

function Shell() {
  const { page } = useApp();
  const [helpOpen, setHelpOpen] = useState(false);
  return <div className="app-shell"><Sidebar onHelp={() => setHelpOpen(true)} /><div className="app-main"><Topbar onHelp={() => setHelpOpen(true)} /><main className="main-content"><Suspense fallback={<div className="page-loading" role="status">Loading module…</div>}>{page === 'lab' && <LabPage onHelp={() => setHelpOpen(true)} />}{page === 'periodic' && <PeriodicPage />}{page === 'chemicals' && <ChemicalExplorerPage />}{page === 'experiments' && <ExperimentsPage />}{page === 'calculators' && <CalculatorsPage />}{page === 'learn' && <LearningPage />}{page === 'reports' && <ReportsPage />}</Suspense></main></div><MobileNav /><ReportModal />{helpOpen && <ModelNotes onClose={() => setHelpOpen(false)} />}<Toast /></div>;
}

export default function App() {
  return <AppErrorBoundary><AppProvider><Shell /></AppProvider></AppErrorBoundary>;
}
