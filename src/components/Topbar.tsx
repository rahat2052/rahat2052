import { useEffect, useMemo, useRef, useState } from 'react';
import { Atom, Calculator, ChevronRight, Database, FileText, FlaskConical, GraduationCap, HelpCircle, Moon, NotebookTabs, Search, Sun } from 'lucide-react';
import { elements } from '../chemistry/calculations';
import { chemicalExplorerEntries, chemicalMatches } from '../data/chemicalExplorer';
import { experiments } from '../data/experiments';
import { useApp, type PageId } from '../lib/AppContext';

const pageNames: Record<PageId, string> = { lab: 'Chemistry Laboratory', periodic: 'Periodic Table', chemicals: 'Chemical Explorer', experiments: 'Experiment Library', calculators: 'Scientific Calculators', learn: 'Learning Mode', reports: 'Laboratory Reports' };
const pageIcons = { lab: FlaskConical, periodic: Atom, chemicals: Database, experiments: NotebookTabs, calculators: Calculator, learn: GraduationCap, reports: FileText };

export function Topbar({ onHelp }: { onHelp: () => void }) {
  const { page, navigate, language, setLanguage, theme, toggleTheme, showElement, showChemical, loadExperiment, t } = useApp();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        event.preventDefault(); inputRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const elementResults = elements.filter((element) => element.name.toLowerCase().includes(q) || element.symbol.toLowerCase() === q || String(element.number) === q)
      .slice(0, 4).map((element) => ({ id: `element-${element.number}`, title: element.name, meta: `${element.symbol} · Atomic number ${element.number}`, type: 'Element', icon: Atom, action: () => showElement(element.number) }));
    const chemicalResults = chemicalExplorerEntries.filter((chemical) => chemicalMatches(chemical, q))
      .slice(0, 3).map((chemical) => ({ id: `chemical-${chemical.id}`, title: chemical.name, meta: `${chemical.formula} · ${chemical.category}`, type: 'Chemical', icon: Database, action: () => showChemical(chemical.id) }));
    const experimentResults = experiments.filter((experiment) => `${experiment.title} ${experiment.category}`.toLowerCase().includes(q))
      .slice(0, 3).map((experiment) => ({ id: `experiment-${experiment.id}`, title: experiment.title, meta: experiment.category, type: 'Experiment', icon: FlaskConical, action: () => loadExperiment(experiment.id) }));
    const pageResults = (Object.keys(pageNames) as PageId[]).filter((id) => pageNames[id].toLowerCase().includes(q)).slice(0, 2)
      .map((id) => ({ id: `page-${id}`, title: pageNames[id], meta: 'Open module', type: 'Page', icon: pageIcons[id], action: () => navigate(id) }));
    return [...elementResults, ...chemicalResults, ...experimentResults, ...pageResults].slice(0, 8);
  }, [query]);
  const choose = (action: () => void) => { action(); setQuery(''); setFocused(false); inputRef.current?.blur(); };
  return (
    <header className="topbar">
      <div className="breadcrumb"><span>Workspace</span><ChevronRight size={13} /><strong>{pageNames[page]}</strong></div>
      <div className="global-search">
        <Search size={17} /><input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)} onFocus={() => setFocused(true)} onBlur={() => window.setTimeout(() => setFocused(false), 150)}
          placeholder={t('search')} aria-label="Search Lumen" />
        {query ? <button onClick={() => setQuery('')} className="search-clear">Clear</button> : <kbd>/</kbd>}
        {focused && query && <div className="search-results">
          {results.length ? results.map((result) => { const Icon = result.icon; return <button key={result.id} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(result.action)}>
            <div className="search-result-icon"><Icon size={17} /></div><div><strong>{result.title}</strong><span>{result.meta}</span></div><small>{result.type}</small>
          </button>; }) : <div className="search-no-results">No matching elements, chemicals, experiments, or modules.</div>}
        </div>}
      </div>
      <div className="topbar-actions">
        <span className="local-status"><i /> {t('workspace')}</span>
        <button className="language-button" onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')} title="Switch language">{language === 'en' ? 'EN' : 'বাং'}<span>/ {language === 'en' ? 'বাং' : 'EN'}</span></button>
        <button className="icon-button" onClick={toggleTheme} aria-label="Toggle color theme">{theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}</button>
        <button className="icon-button help-button" onClick={onHelp} aria-label="Help and model notes"><HelpCircle size={19} /></button>
        <div className="avatar topbar-avatar" title="Guest learner · local storage">G</div>
      </div>
    </header>
  );
}
