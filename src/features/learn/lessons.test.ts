import { describe, expect, it } from 'vitest';
import { applyMoves, solvedState } from '../../core/cube';
import { parse } from '../../core/notation';
import { LESSONS, lessonGoalMet } from './lessons';

describe('lessons', () => {
  it('have unique ids', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
  });

  it.each(LESSONS)('$id: the setup is a real case that the algorithm solves', (lesson) => {
    const start = applyMoves(solvedState(), parse(lesson.setup));
    expect(lessonGoalMet(start, lesson)).toBe(false);
    expect(lessonGoalMet(applyMoves(start, parse(lesson.algorithm)), lesson)).toBe(true);
  });

  it.each(LESSONS)('$id: colored pieces exist', (lesson) => {
    expect(() => lessonGoalMet(solvedState(), lesson)).not.toThrow();
  });
});
