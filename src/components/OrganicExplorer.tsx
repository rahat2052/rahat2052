import { useEffect, useRef, useState } from 'react';
import { Check, Info } from 'lucide-react';
import { getOrganicGroup, organicCompounds } from '../data/organic';
import { useApp } from '../lib/AppContext';
import { Modal } from './ui';

export function OrganicExplorer({ onClose }: { onClose: () => void }) {
  const { language, recordQuiz } = useApp();
  const [selectedId, setSelectedId] = useState(organicCompounds[0].id);
  const [answer, setAnswer] = useState<number | null>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const bn = language === 'bn';
  const selected = organicCompounds.find((compound) => compound.id === selectedId) ?? organicCompounds[0];
  const group = getOrganicGroup(selected.group);
  const answerIndex = selected.options.indexOf(selected.group);
  useEffect(() => {
    if (answer !== null) feedbackRef.current?.focus();
  }, [answer, selectedId]);

  const selectCompound = (id: string) => { setSelectedId(id); setAnswer(null); };
  const chooseAnswer = (index: number) => {
    if (answer !== null) return;
    setAnswer(index);
    recordQuiz(`organic-${selected.id}`, index === answerIndex ? 100 : 0);
  };

  return <Modal
    title={bn ? 'জৈব গ্রুপ এক্সপ্লোরার' : 'Organic functional-group explorer'}
    subtitle={bn ? '৮টি সংকুচিত গঠন · পড়ো ও নিজেকে যাচাই করো' : 'Eight condensed structures · study and self-check'}
    onClose={onClose} wide className="organic-explorer-modal"
  >
    <div className="organic-explorer-note"><Info size={17} /><p>{bn ? 'এটি গঠন চেনার শিক্ষামূলক রেফারেন্স। কোনো জৈব বিক্রিয়া, হার বা কৌশল এখানে সিমুলেট করা হয় না।' : 'A structure-recognition reference only—no organic reaction, rate, or mechanism is simulated here.'}</p></div>
    <div className="organic-explorer-layout">
      <div className="organic-compound-list" role="group" aria-label={bn ? 'জৈব যৌগ' : 'Organic compounds'}>{organicCompounds.map((compound, index) => <button
        key={compound.id} className={selected.id === compound.id ? 'active' : ''} aria-pressed={selected.id === compound.id}
        onClick={() => selectCompound(compound.id)}
      ><span>{String(index + 1).padStart(2, '0')}</span><strong>{bn ? compound.nameBn : compound.name}</strong><code>{compound.structure}</code></button>)}</div>
      <section className="organic-compound-detail" aria-live="polite" data-answer-state={answer === null ? 'hidden' : 'revealed'}>
        <div className="organic-compound-badges"><span className={answer === null ? 'answer-hidden' : ''}>{answer === null ? (bn ? 'গঠন চেনা · উত্তর লুকানো' : 'Structure recognition · answer hidden') : (bn ? selected.familyBn : selected.family)}</span>{answer !== null && <span>{bn ? group.labelBn : group.label}</span>}</div>
        <h3>{bn ? selected.nameBn : selected.name}</h3>
        <code className="organic-structure">{selected.structure}</code>
        {answer !== null && <div className="organic-context"><strong>{bn ? 'কেন এটি গুরুত্বপূর্ণ' : 'Why it matters'}</strong><p>{bn ? selected.contextBn : selected.context}</p></div>}
        {answer === null && <p className="organic-answer-prompt">{bn ? 'গঠনটি লক্ষ করো এবং নিচের প্রশ্নটির উত্তর দাও। উত্তর দেওয়ার পর চেনার ব্যাখ্যা দেখা যাবে।' : 'Inspect the structure and answer below. The recognition notes will appear after you answer.'}</p>}
        <div className="organic-practice">
          <span className="eyebrow">{bn ? 'পড়া যাচাই করো' : 'CHECK YOUR READING'}</span>
          <h4 id="organic-quiz-title">{bn ? 'এই গঠনে কোন গ্রুপ বা বন্ধন-বিন্যাস আছে?' : 'Which group or bond pattern is present?'}</h4>
          <div className="quiz-options organic-quiz-options" role="group" aria-labelledby="organic-quiz-title">{selected.options.map((optionId, index) => {
            const option = getOrganicGroup(optionId);
            const correct = index === answerIndex;
            return <button key={optionId} disabled={answer !== null} onClick={() => chooseAnswer(index)} className={`${answer === index ? 'selected' : ''} ${answer !== null && correct ? 'correct' : ''} ${answer === index && !correct ? 'incorrect' : ''}`}>
              <span>{String.fromCharCode(65 + index)}</span>{bn ? option.labelBn : option.label}{answer !== null && correct && <Check size={15} />}
            </button>;
          })}</div>
          {answer !== null && <div ref={feedbackRef} tabIndex={-1} className={`quiz-feedback ${answer === answerIndex ? 'correct' : 'incorrect'}`} role="status" aria-live="polite">
            <strong>{answer === answerIndex ? (bn ? 'সঠিক!' : 'Correct!') : (bn ? 'আবার দেখো' : 'Review the structure')}</strong>
            <p>{bn ? selected.recognitionBn : selected.recognition}</p>
            <small>{bn ? 'অন্য গঠন বেছে নিয়ে আবার চেষ্টা করো।' : 'Choose another structure to try again.'}</small>
          </div>}
        </div>
      </section>
    </div>
  </Modal>;
}
