import { describe, expect, it } from 'vitest';
import { getExperiment } from './experiments';
import { lessons } from './lessons';
import { organicCompounds, organicGroups } from './organic';

describe('bilingual learning content', () => {
  it('has unique lesson IDs and complete parallel English/Bangla content', () => {
    expect(new Set(lessons.map((lesson) => lesson.id)).size).toBe(lessons.length);
    for (const lesson of lessons) {
      expect(lesson.titleBn.trim(), lesson.id).not.toBe('');
      expect(lesson.categoryBn.trim(), lesson.id).not.toBe('');
      expect(lesson.summaryBn.trim(), lesson.id).not.toBe('');
      expect(lesson.paragraphsBn, lesson.id).toHaveLength(lesson.paragraphs.length);
      expect(lesson.keyPointsBn, lesson.id).toHaveLength(lesson.keyPoints.length);
      expect(lesson.paragraphsBn.every((text) => text.trim().length > 0), lesson.id).toBe(true);
      expect(lesson.keyPointsBn.every((text) => text.trim().length > 0), lesson.id).toBe(true);
      expect(lesson.quiz.questionBn?.trim(), lesson.id).not.toBe('');
      expect(lesson.quiz.optionsBn, lesson.id).toHaveLength(lesson.quiz.options.length);
      expect(lesson.quiz.explanationBn?.trim(), lesson.id).not.toBe('');
      expect(lesson.quiz.answer, lesson.id).toBeGreaterThanOrEqual(0);
      expect(lesson.quiz.answer, lesson.id).toBeLessThan(lesson.quiz.options.length);
      if (lesson.relatedExperiment) expect(getExperiment(lesson.relatedExperiment), lesson.id).toBeDefined();
    }
  });

  it('links both organic lessons to the explorer and the acid lesson to acetate buffering', () => {
    const organicLessons = lessons.filter((lesson) => lesson.explorer === 'organic');
    expect(organicLessons.map((lesson) => lesson.id)).toEqual(['organic-structure', 'functional-groups']);
    expect(lessons.find((lesson) => lesson.id === 'functional-groups')?.relatedExperiment).toBe('indicator-buffer');
    expect(getExperiment('indicator-buffer')?.chemicals).toEqual(['acetic-acid', 'naoh']);
  });
});

describe('organic structure explorer data', () => {
  it('has eight unique compounds and valid, non-repeating answer choices', () => {
    expect(organicCompounds).toHaveLength(8);
    expect(new Set(organicCompounds.map((compound) => compound.id)).size).toBe(8);
    expect(new Set(organicGroups.map((group) => group.id)).size).toBe(organicGroups.length);
    for (const compound of organicCompounds) {
      expect(compound.options).toContain(compound.group);
      expect(new Set(compound.options).size).toBe(compound.options.length);
      expect(compound.options).toHaveLength(4);
      for (const option of compound.options) {
        expect(organicGroups.some((group) => group.id === option), `${compound.id}: ${option}`).toBe(true);
      }
      for (const key of ['nameBn', 'familyBn', 'recognitionBn', 'contextBn'] as const) {
        expect(compound[key].trim(), `${compound.id}: ${key}`).not.toBe('');
      }
    }
  });

  it('keeps the condensed structures and classifications scientifically explicit', () => {
    expect(Object.fromEntries(organicCompounds.map((compound) => [compound.id, {
      structure: compound.structure,
      group: compound.group,
    }]))).toEqual({
      methane: { structure: 'CH₄', group: 'single' },
      ethene: { structure: 'CH₂=CH₂', group: 'double' },
      ethyne: { structure: 'CH≡CH', group: 'triple' },
      ethanol: { structure: 'CH₃CH₂OH', group: 'hydroxyl' },
      ethanal: { structure: 'CH₃CHO', group: 'aldehyde' },
      propanone: { structure: 'CH₃COCH₃', group: 'ketone' },
      'ethanoic-acid': { structure: 'CH₃COOH', group: 'carboxyl' },
      'methyl-ethanoate': { structure: 'CH₃COOCH₃', group: 'ester' },
    });
  });

  it('varies the correct answer position instead of teaching a position pattern', () => {
    const positions = organicCompounds.map((compound) => compound.options.indexOf(compound.group));
    expect(new Set(positions)).toEqual(new Set([0, 1, 2, 3]));
  });
});
