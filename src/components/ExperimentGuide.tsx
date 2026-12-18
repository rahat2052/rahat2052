import { useState } from 'react';
import { ArrowRight, BookOpen, Check, CheckCircle2, Clock3, FlaskConical, Lightbulb, ShieldCheck, Target, TriangleAlert } from 'lucide-react';
import { getChemical } from '../data/chemicals';
import { useApp } from '../lib/AppContext';
import type { ExperimentDefinition } from '../types/chemistry';
import { Modal } from './ui';

export function ExperimentGuide({ experiment, onClose, initialTab = 'procedure', challenge = false }: { experiment: ExperimentDefinition; onClose: () => void; initialTab?: 'procedure' | 'quiz'; challenge?: boolean }) {
  const { language, loadExperiment, progress, recordQuiz } = useApp();
  const [tab, setTab] = useState<'procedure' | 'quiz'>(initialTab);
  const [selected, setSelected] = useState<number | null>(null);
  const bn = language === 'bn';
  const completed = progress.completedExperiments.includes(experiment.id);
  const chooseAnswer = (index: number) => {
    setSelected(index);
    recordQuiz(experiment.id, index === experiment.quiz.answer ? 100 : 0);
  };
  return (
    <Modal title={bn ? experiment.titleBn : experiment.title} subtitle={`${challenge ? 'Concept challenge · ' : ''}${experiment.category} · ${experiment.level} · ${experiment.duration}`} onClose={onClose} wide className="experiment-guide-modal">
      <div className="guide-modal-badges"><span className="level-badge">{experiment.level}</span>{completed && <span className="completed-badge"><CheckCircle2 size={14} />Completed</span>}<span className="guide-language">{bn ? 'বাংলা learning view' : 'English learning view'}</span></div>
      <div className="guide-tabs"><button className={tab === 'procedure' ? 'active' : ''} onClick={() => setTab('procedure')}><BookOpen size={15} />Procedure & science</button><button className={tab === 'quiz' ? 'active' : ''} onClick={() => setTab('quiz')}><Lightbulb size={15} />Knowledge check</button></div>
      {tab === 'procedure' ? <div className="guide-procedure">
        <div className="guide-objective"><Target size={20} /><div><span>OBJECTIVE</span><p>{bn ? experiment.objectiveBn : experiment.objective}</p></div></div>
        <div className="guide-materials"><div><h3>Chemicals</h3><div className="material-chips">{experiment.chemicals.map((id) => { const chemical = getChemical(id); return <span key={id}><b>{chemical.formula}</b>{chemical.name}</span>; })}</div></div><div><h3>Equipment</h3><p>{experiment.equipment.join(' · ')}</p></div></div>
        <div className="procedure-steps"><h3>Virtual procedure · not a real-world handling protocol</h3>{(bn && experiment.procedureBn ? experiment.procedureBn : experiment.procedure).map((step, index) => <div key={index}><span>{index + 1}</span><p>{step}</p></div>)}</div>
        <div className="guide-science-grid"><div><span>EXPECTED OBSERVATION</span><p>{experiment.observation}</p></div><div><span>SCIENTIFIC EXPLANATION</span><p>{bn && experiment.explanationBn ? experiment.explanationBn : experiment.explanation}</p></div></div>
        <div className="guide-calculation"><FlaskConical size={18} /><div><span>RELEVANT CALCULATION</span><code>{experiment.calculation}</code></div></div>
        <div className="safety-callout"><ShieldCheck size={19} /><div><strong>Safety & model boundary</strong><p>{experiment.safety}</p></div></div>
      </div> : <div className="guide-quiz">
        <div className="quiz-icon"><Lightbulb size={25} /></div><span>KNOWLEDGE CHECK</span><h3>{bn && experiment.quiz.questionBn ? experiment.quiz.questionBn : experiment.quiz.question}</h3>
        <div className="quiz-options">{experiment.quiz.options.map((option, index) => {
          const label = bn && experiment.quiz.optionsBn ? experiment.quiz.optionsBn[index] : option;
          const answered = selected !== null;
          const correct = index === experiment.quiz.answer;
          return <button key={index} disabled={answered} className={`${selected === index ? 'selected' : ''} ${answered && correct ? 'correct' : ''} ${answered && selected === index && !correct ? 'incorrect' : ''}`} onClick={() => chooseAnswer(index)}><span>{String.fromCharCode(65 + index)}</span>{label}{answered && correct && <Check size={17} />}</button>;
        })}</div>
        {selected !== null && <div className={`quiz-feedback ${selected === experiment.quiz.answer ? 'correct' : 'incorrect'}`}><strong>{selected === experiment.quiz.answer ? 'Correct — well reasoned.' : 'Not quite — review the explanation.'}</strong><p>{bn && experiment.quiz.explanationBn ? experiment.quiz.explanationBn : experiment.quiz.explanation}</p><button onClick={() => setSelected(null)}>Try again</button></div>}
      </div>}
      <div className="modal-actions guide-actions"><span><Clock3 size={14} />{challenge ? 'Concept check · explanation after your answer' : `${experiment.duration} guided activity`}</span><button className="button button-primary" onClick={() => { loadExperiment(experiment.id); onClose(); }}>{challenge ? 'Practice in laboratory' : 'Open in laboratory'}<ArrowRight size={17} /></button></div>
    </Modal>
  );
}
