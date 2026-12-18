import { Atom, Calculator, ChevronRight, Database, FileText, FlaskConical, GraduationCap, HelpCircle, Leaf, NotebookTabs } from 'lucide-react';
import { totalExperiments, useApp, type PageId } from '../lib/AppContext';
import { Logo } from './Logo';
import { ProgressRing } from './ui';

const primary: Array<{ id: PageId; label: string; icon: typeof FlaskConical }> = [
  { id: 'lab', label: 'lab', icon: FlaskConical },
  { id: 'periodic', label: 'periodic', icon: Atom },
  { id: 'chemicals', label: 'chemicals', icon: Database },
  { id: 'experiments', label: 'experiments', icon: NotebookTabs },
  { id: 'calculators', label: 'calculators', icon: Calculator },
];
const secondary: Array<{ id: PageId; label: string; icon: typeof FlaskConical }> = [
  { id: 'learn', label: 'learn', icon: GraduationCap },
  { id: 'reports', label: 'reports', icon: FileText },
];

export function Sidebar({ onHelp }: { onHelp: () => void }) {
  const { page, navigate, t, progress } = useApp();
  const completion = progress.completedExperiments.length / totalExperiments;
  const navButton = (item: typeof primary[number]) => {
    const Icon = item.icon;
    return <button key={item.id} className={`nav-item ${page === item.id ? 'active' : ''}`} onClick={() => navigate(item.id)} title={t(item.label)}>
      <Icon size={19} strokeWidth={1.8} /><span>{t(item.label)}</span>{page === item.id && <ChevronRight className="nav-chevron" size={15} />}
    </button>;
  };
  return (
    <aside className="sidebar">
      <button className="brand-button" onClick={() => navigate('lab')} title="Go to laboratory home"><Logo /></button>
      <div className="module-card">
        <div className="module-orbit"><Atom size={25} /><span /></div>
        <div><small>CORE MODULE</small><strong>Chemistry</strong><span><i /> Interactive engine online</span></div>
      </div>
      <nav className="sidebar-nav" aria-label="Main navigation">
        <div className="nav-label">WORKSPACE</div>
        {primary.map(navButton)}
        <div className="nav-label nav-label-second">LEARNING</div>
        {secondary.map(navButton)}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-progress">
          <ProgressRing value={completion} size={45} stroke={4}><Leaf size={16} /></ProgressRing>
          <div><strong>Your progress</strong><span>{progress.completedExperiments.length} of {totalExperiments} experiments</span></div>
        </div>
        <button className="nav-item help-nav" onClick={onHelp}><HelpCircle size={18} /><span>{t('safety')}</span></button>
        <div className="sidebar-profile"><div className="avatar">G</div><div><strong>Guest learner</strong><span>Saved on this device</span></div><span className="online-dot" /></div>
      </div>
    </aside>
  );
}

export function MobileNav() {
  const { page, navigate, t, language } = useApp();
  const items = [...primary, ...secondary];
  return <nav className="mobile-nav" aria-label="Mobile navigation">{items.map((item) => {
    const Icon = item.icon;
    const short = { lab: 'Lab', periodic: 'Elements', chemicals: 'Chem', experiments: 'Tests', calculators: 'Calculate', learn: 'Learn', reports: 'Reports' }[item.id];
    return <button key={item.id} className={page === item.id ? 'active' : ''} onClick={() => navigate(item.id)}><Icon size={20} /><span>{language === 'en' ? short : t(item.label)}</span></button>;
  })}</nav>;
}
