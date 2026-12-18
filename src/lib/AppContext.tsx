import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { volumeForReagent } from '../chemistry/engine';
import { transferBetweenVessels } from '../chemistry/transfers';
import { getExperiment, experiments } from '../data/experiments';
import { chemicalExplorerEntries } from '../data/chemicalExplorer';
import { chemistryEngine } from '../engines/registry';
import type { EquipmentId, ExperimentDefinition, Reagent, SavedExperiment, SimulationResult } from '../types/chemistry';
import type { VesselState } from '../types/chemistry';
import { translate, type Language } from './i18n';
import { makeReagent, reagentsFromExperiment, vesselCapacities } from './reagents';
import { loadStored, makeId, usePersistentState } from './storage';
import { listSavedExperiments, replaceSavedExperiments } from './database';
import { filterValidSavedExperiments, mergeSavedExperiments } from './savedExperiments';

export type PageId = 'lab' | 'periodic' | 'chemicals' | 'experiments' | 'calculators' | 'learn' | 'reports';
export type Theme = 'light' | 'dark';
export type StorageStatus = 'loading' | 'indexeddb' | 'local-storage';
interface Progress { completedExperiments: string[]; completedLessons: string[]; quizScores: Record<string, number> }
interface Toast { id: string; message: string; type: 'success' | 'info' | 'error' }

interface AppContextValue {
  page: PageId;
  navigate: (page: PageId) => void;
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: string) => string;
  theme: Theme;
  toggleTheme: () => void;
  reagents: Reagent[];
  updateReagents: (reagents: Reagent[]) => void;
  addOrUpdateReagent: (reagent: Reagent) => boolean;
  removeReagent: (uid: string) => void;
  result: SimulationResult | null;
  isMixing: boolean;
  runReaction: () => void;
  resetLab: () => void;
  secondaryVessel: VesselState;
  transferToSecondary: (amountML: number) => boolean;
  transferToPrimary: (amountML: number) => boolean;
  changeSecondaryVessel: (vessel: EquipmentId) => void;
  switchPrimaryAndSecondary: () => boolean;
  clearSecondaryVessel: () => void;
  vessel: EquipmentId;
  changeVessel: (vessel: EquipmentId) => void;
  initialTemperatureC: number;
  changeTemperature: (temperature: number) => void;
  experimentTitle: string;
  setExperimentTitle: (title: string) => void;
  currentExperiment: ExperimentDefinition | null;
  loadExperiment: (id: string) => void;
  guideVisible: boolean;
  setGuideVisible: (visible: boolean) => void;
  savedExperiments: SavedExperiment[];
  storageStatus: StorageStatus;
  saveCurrentExperiment: () => void;
  loadSavedExperiment: (saved: SavedExperiment) => void;
  deleteSavedExperiment: (id: string) => void;
  duplicateSavedExperiment: (id: string) => void;
  duplicateCurrentExperiment: () => void;
  progress: Progress;
  completeLesson: (id: string) => void;
  recordQuiz: (id: string, score: number) => void;
  resetProgress: () => void;
  selectedElementNumber: number;
  showElement: (atomicNumber: number) => void;
  selectedChemicalId: string;
  showChemical: (chemicalId: string) => void;
  reportExperiment: SavedExperiment | null;
  setReportExperiment: (experiment: SavedExperiment | null) => void;
  openCurrentReport: () => void;
  toast: Toast | null;
  notify: (message: string, type?: Toast['type']) => void;
  dismissToast: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);
const emptyProgress: Progress = { completedExperiments: [], completedLessons: [], quizScores: {} };
const starter = [makeReagent('hcl', 50, 0.5), makeReagent('naoh', 50, 0.5)];

export function AppProvider({ children }: { children: ReactNode }) {
  const [page, setPage] = useState<PageId>('lab');
  const [language, setLanguage] = usePersistentState<Language>('lumen.language', 'en');
  const [theme, setTheme] = usePersistentState<Theme>('lumen.theme', 'light');
  const [reagents, setReagents] = useState<Reagent[]>(starter);
  const [result, setResult] = useState<SimulationResult | null>(() => chemistryEngine.simulate({ reagents: starter }));
  const [secondaryVessel, setSecondaryVessel] = useState<VesselState>({ reagents: [], vessel: 'beaker', initialTemperatureC: 25, result: null });
  const [isMixing, setIsMixing] = useState(false);
  const [vessel, setVessel] = useState<EquipmentId>('beaker');
  const [initialTemperatureC, setInitialTemperatureC] = useState(25);
  const [experimentTitle, setExperimentTitle] = useState('Neutralization: acid meets base');
  const [currentExperiment, setCurrentExperiment] = useState<ExperimentDefinition | null>(() => getExperiment('neutralization') ?? null);
  const [guideVisible, setGuideVisible] = useState(false);
  const [savedExperiments, setSavedExperiments] = useState<SavedExperiment[]>(() => filterValidSavedExperiments(loadStored<unknown>('lumen.saved.v1', [])));
  const [storageStatus, setStorageStatus] = useState<StorageStatus>('loading');
  const savedStorageReady = useRef(false);
  const persistenceQueue = useRef<Promise<void>>(Promise.resolve());
  const [progress, setProgress] = usePersistentState<Progress>('lumen.progress.v1', emptyProgress);
  const [selectedElementNumber, setSelectedElementNumber] = useState(6);
  const [selectedChemicalId, setSelectedChemicalId] = useState('hcl');
  const [reportExperiment, setReportExperiment] = useState<SavedExperiment | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  useEffect(() => {
    try { localStorage.setItem('lumen.saved.v1', JSON.stringify(savedExperiments)); } catch { /* IndexedDB and in-memory state remain available. */ }
  }, [savedExperiments]);
  useEffect(() => {
    let active = true;
    const hydrate = async () => {
      try {
        const databaseRecords = await listSavedExperiments();
        if (!active) return;
        setSavedExperiments((current) => mergeSavedExperiments(databaseRecords, current));
        setStorageStatus('indexeddb');
      } catch {
        if (active) setStorageStatus('local-storage');
      } finally {
        if (active) savedStorageReady.current = true;
      }
    };
    void hydrate();
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!savedStorageReady.current || storageStatus !== 'indexeddb') return;
    const snapshot = savedExperiments;
    persistenceQueue.current = persistenceQueue.current.catch(() => undefined).then(() => replaceSavedExperiments(snapshot)).catch(() => {
      setStorageStatus('local-storage');
    });
  }, [savedExperiments, storageStatus]);

  const notify = (message: string, type: Toast['type'] = 'info') => {
    const id = makeId();
    setToast({ id, message, type });
    window.setTimeout(() => setToast((current) => current?.id === id ? null : current), 3600);
  };
  const navigate = (next: PageId) => { setPage(next); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const invalidate = () => setResult(null);
  const updateReagents = (next: Reagent[]) => { setReagents(next); invalidate(); };
  const addOrUpdateReagent = (reagent: Reagent) => {
    const exists = reagents.some((item) => item.chemicalId === reagent.chemicalId);
    const next = exists
      ? reagents.map((item) => item.chemicalId === reagent.chemicalId ? { ...reagent, uid: item.uid } : item)
      : [...reagents, reagent];
    const total = next.reduce((sum, item) => sum + volumeForReagent(item), 0);
    const capacity = vesselCapacities[vessel] ?? 250;
    if (total > capacity) {
      notify(`This exceeds the ${capacity} mL vessel capacity. Reduce an amount or choose a larger vessel.`, 'error');
      return false;
    }
    updateReagents(next);
    notify(exists ? 'Reagent measurement updated. Run the reaction to recalculate.' : 'Reagent added to the vessel.', 'success');
    return true;
  };
  const removeReagent = (uid: string) => updateReagents(reagents.filter((item) => item.uid !== uid));
  const changeSecondaryVesselType = (next: EquipmentId) => {
    const capacity = vesselCapacities[next] ?? 250;
    const total = secondaryVessel.reagents.reduce((sum, item) => sum + volumeForReagent(item), 0);
    if (total > capacity) { notify(`The secondary mixture needs ${total.toFixed(1)} mL; this vessel holds ${capacity} mL.`, 'error'); return; }
    setSecondaryVessel((old) => ({ ...old, vessel: next }));
  };
  const transfer = (direction: 'toSecondary' | 'toPrimary', amountML: number) => {
    const fromPrimary = direction === 'toSecondary';
    const source = fromPrimary ? reagents : secondaryVessel.reagents;
    const destination = fromPrimary ? secondaryVessel.reagents : reagents;
    const destinationVessel = fromPrimary ? secondaryVessel.vessel : vessel;
    try {
      const outcome = transferBetweenVessels({
        source, destination, amountML,
        destinationCapacityML: vesselCapacities[destinationVessel] ?? 250,
        createUid: makeId,
      });
      if (fromPrimary) {
        setReagents(outcome.source); setResult(null);
        setSecondaryVessel((old) => ({ ...old, reagents: outcome.destination, result: null }));
      } else {
        setSecondaryVessel((old) => ({ ...old, reagents: outcome.source, result: null }));
        setReagents(outcome.destination); setResult(null);
      }
      setCurrentExperiment(null);
      notify(`Transferred ${outcome.transferredVolumeML.toFixed(1)} mL as a uniform-mixture aliquot. Both vessel results were cleared for recalculation.`, 'success');
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : 'The transfer could not be completed.', 'error');
      return false;
    }
  };
  const switchPrimaryAndSecondary = () => {
    const primaryVolume = reagents.reduce((sum, item) => sum + volumeForReagent(item), 0);
    const secondaryVolume = secondaryVessel.reagents.reduce((sum, item) => sum + volumeForReagent(item), 0);
    const primaryCapacity = vesselCapacities[secondaryVessel.vessel] ?? 250;
    const secondaryCapacity = vesselCapacities[vessel] ?? 250;
    if (secondaryVolume > primaryCapacity || primaryVolume > secondaryCapacity) {
      notify('The vessels cannot be swapped because one mixture exceeds the other vessel’s capacity.', 'error');
      return false;
    }
    const oldPrimary = { reagents, vessel, initialTemperatureC, result };
    setReagents(secondaryVessel.reagents); setVessel(secondaryVessel.vessel); setResult(secondaryVessel.result);
    setInitialTemperatureC(secondaryVessel.initialTemperatureC ?? 25);
    setSecondaryVessel(oldPrimary);
    setCurrentExperiment(null);
    notify('Vessel contents swapped. Each result remains attached to its own contents.', 'info');
    return true;
  };
  const clearSecondaryVessel = () => {
    if (!secondaryVessel.reagents.length) { notify('The receiving vessel is already empty.', 'info'); return; }
    setSecondaryVessel((old) => ({ ...old, reagents: [], result: null }));
    notify('Receiving vessel cleared. The primary bench was not changed.', 'info');
  };
  const changeVessel = (next: EquipmentId) => {
    const capacity = vesselCapacities[next];
    const total = reagents.reduce((sum, item) => sum + volumeForReagent(item), 0);
    if (capacity && total > capacity) { notify(`The current mixture needs ${total.toFixed(1)} mL; this vessel holds ${capacity} mL.`, 'error'); return; }
    setVessel(next);
  };
  const changeTemperature = (temperature: number) => { setInitialTemperatureC(temperature); invalidate(); };
  const runReaction = () => {
    if (isMixing) return;
    if (!reagents.length) { notify('Add at least one chemical before running the simulation.', 'error'); return; }
    setIsMixing(true);
    setResult(null);
    window.setTimeout(() => {
      try {
        if (typeof performance !== 'undefined') {
          performance.clearMarks('lumen-reaction-start');
          performance.clearMarks('lumen-reaction-end');
          performance.clearMeasures('lumen-reaction-calculation');
          performance.mark('lumen-reaction-start');
        }
        const next = chemistryEngine.simulate({ reagents, initialTemperatureC });
        if (typeof performance !== 'undefined') {
          performance.mark('lumen-reaction-end');
          performance.measure('lumen-reaction-calculation', 'lumen-reaction-start', 'lumen-reaction-end');
        }
        setResult(next);
        if (currentExperiment && next.hasReaction) {
          setProgress((old) => old.completedExperiments.includes(currentExperiment.id) ? old : {
            ...old, completedExperiments: [...old.completedExperiments, currentExperiment.id],
          });
          notify('Reaction complete. Experiment progress saved locally.', 'success');
        } else if (next.message.includes('blocked')) notify('Safety interlock activated. See the analysis panel.', 'error');
        else notify(next.hasReaction ? 'Reaction complete. Results are ready to inspect.' : 'Simulation complete. No validated reaction was found.', 'info');
      } catch (error) {
        notify(error instanceof Error ? error.message : 'The simulation could not be calculated.', 'error');
      } finally { setIsMixing(false); }
    }, 950);
  };
  const resetLab = () => {
    setReagents([]); setResult(null); setCurrentExperiment(null); setExperimentTitle('Untitled experiment');
    setInitialTemperatureC(25); setVessel('beaker'); setGuideVisible(false);
    setSecondaryVessel({ reagents: [], vessel: 'beaker', initialTemperatureC: 25, result: null });
    notify('Both vessels reset. Your saved experiments are unchanged.', 'info');
  };
  const loadExperiment = (id: string) => {
    const experiment = getExperiment(id);
    if (!experiment) return;
    const next = reagentsFromExperiment(experiment);
    setCurrentExperiment(experiment); setExperimentTitle(experiment.title); setReagents(next); setResult(null);
    setInitialTemperatureC(experiment.initialTemperatureC ?? 25);
    setVessel(experiment.category === 'Gas preparation' ? 'flask' : 'beaker'); setGuideVisible(true);
    setSecondaryVessel({ reagents: [], vessel: 'beaker', initialTemperatureC: 25, result: null }); navigate('lab');
  };
  const saveCurrentExperiment = () => {
    if (!reagents.length) { notify('Add a reagent before saving this experiment.', 'error'); return; }
    const saved: SavedExperiment = {
      id: makeId(), title: experimentTitle.trim() || 'Untitled experiment', createdAt: new Date().toISOString(),
      reagents, vessel, initialTemperatureC, result, experimentId: currentExperiment?.id,
      schemaVersion: 2,
      secondaryVessel: secondaryVessel.reagents.length ? {
        ...secondaryVessel,
        reagents: secondaryVessel.reagents.map((reagent) => ({ ...reagent })),
      } : undefined,
    };
    setSavedExperiments((old) => [saved, ...old].slice(0, 20));
    notify('Experiment saved in this browser.', 'success');
  };
  const loadSavedExperiment = (saved: SavedExperiment) => {
    setReagents(saved.reagents); setResult(saved.result); setVessel(saved.vessel); setInitialTemperatureC(saved.initialTemperatureC);
    setExperimentTitle(saved.title); setCurrentExperiment(getExperiment(saved.experimentId) ?? null); setGuideVisible(false);
    setSecondaryVessel(saved.secondaryVessel ? {
      ...saved.secondaryVessel,
      initialTemperatureC: saved.secondaryVessel.initialTemperatureC ?? saved.initialTemperatureC,
      reagents: saved.secondaryVessel.reagents.map((reagent) => ({ ...reagent })),
    } : { reagents: [], vessel: 'beaker', initialTemperatureC: saved.initialTemperatureC, result: null });
    navigate('lab');
  };
  const duplicateSnapshot = (snapshot: SavedExperiment, title: string) => {
    const duplicated: SavedExperiment = {
      ...snapshot,
      id: makeId(), title, createdAt: new Date().toISOString(),
      reagents: snapshot.reagents.map((reagent) => ({ ...reagent, uid: makeId() })),
      result: snapshot.result ? structuredClone(snapshot.result) : null,
      secondaryVessel: snapshot.secondaryVessel ? {
        ...snapshot.secondaryVessel,
        reagents: snapshot.secondaryVessel.reagents.map((reagent) => ({ ...reagent, uid: makeId() })),
        result: snapshot.secondaryVessel.result ? structuredClone(snapshot.secondaryVessel.result) : null,
      } : undefined,
    };
    setSavedExperiments((old) => [duplicated, ...old].slice(0, 20));
    notify('Experiment duplicated as an independent local record.', 'success');
  };
  const duplicateSavedExperiment = (id: string) => {
    const saved = savedExperiments.find((item) => item.id === id);
    if (!saved) { notify('That saved experiment is no longer available.', 'error'); return; }
    duplicateSnapshot(saved, `${saved.title} (copy)`);
  };
  const duplicateCurrentExperiment = () => {
    if (!reagents.length && !secondaryVessel.reagents.length) { notify('Add a reagent before duplicating this experiment.', 'error'); return; }
    duplicateSnapshot({
      id: makeId(), title: experimentTitle.trim() || 'Untitled experiment', createdAt: new Date().toISOString(),
      reagents, vessel, initialTemperatureC, result, experimentId: currentExperiment?.id,
      schemaVersion: 2, secondaryVessel: secondaryVessel.reagents.length ? secondaryVessel : undefined,
    }, `${experimentTitle.trim() || 'Untitled experiment'} (copy)`);
  };
  const deleteSavedExperiment = (id: string) => {
    setSavedExperiments((old) => old.filter((item) => item.id !== id));
    if (reportExperiment?.id === id) setReportExperiment(null);
    notify('Saved experiment deleted.', 'info');
  };
  const completeLesson = (id: string) => setProgress((old) => old.completedLessons.includes(id) ? old : { ...old, completedLessons: [...old.completedLessons, id] });
  const recordQuiz = (id: string, score: number) => setProgress((old) => ({ ...old, quizScores: { ...old.quizScores, [id]: Math.max(old.quizScores[id] ?? 0, score) } }));
  const resetProgress = () => { setProgress(emptyProgress); notify('Learning progress reset. Saved experiments were not changed.', 'info'); };
  const showElement = (atomicNumber: number) => { setSelectedElementNumber(atomicNumber); if (page !== 'periodic') navigate('periodic'); };
  const showChemical = (chemicalId: string) => {
    if (!chemicalExplorerEntries.some((chemical) => chemical.id === chemicalId)) return;
    setSelectedChemicalId(chemicalId);
    if (page !== 'chemicals') navigate('chemicals');
  };
  const openCurrentReport = () => {
    if (!reagents.length) { notify('Add reagents before generating a report.', 'error'); return; }
    setReportExperiment({
      id: makeId(), title: experimentTitle, createdAt: new Date().toISOString(), reagents, vessel,
      initialTemperatureC, result, experimentId: currentExperiment?.id,
      schemaVersion: 2,
      secondaryVessel: secondaryVessel.reagents.length ? {
        ...secondaryVessel,
        reagents: secondaryVessel.reagents.map((reagent) => ({ ...reagent })),
      } : undefined,
    });
  };

  const value: AppContextValue = {
    page, navigate, language, setLanguage, t: (key) => translate(language, key), theme, toggleTheme: () => setTheme((old) => old === 'light' ? 'dark' : 'light'),
    reagents, updateReagents, addOrUpdateReagent, removeReagent, result, isMixing, runReaction, resetLab,
    secondaryVessel,
    transferToSecondary: (amountML: number) => transfer('toSecondary', amountML),
    transferToPrimary: (amountML: number) => transfer('toPrimary', amountML),
    changeSecondaryVessel: changeSecondaryVesselType,
    switchPrimaryAndSecondary, clearSecondaryVessel,
    vessel, changeVessel, initialTemperatureC, changeTemperature, experimentTitle, setExperimentTitle,
    currentExperiment, loadExperiment, guideVisible, setGuideVisible, savedExperiments, storageStatus, saveCurrentExperiment,
    loadSavedExperiment, deleteSavedExperiment, duplicateSavedExperiment, duplicateCurrentExperiment, progress, completeLesson, recordQuiz, resetProgress,
    selectedElementNumber, showElement, selectedChemicalId, showChemical, reportExperiment, setReportExperiment, openCurrentReport,
    toast, notify, dismissToast: () => setToast(null),
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider.');
  return context;
}

export const totalExperiments = experiments.length;
