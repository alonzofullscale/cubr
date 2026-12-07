import { describe, expect, it } from 'vitest';
import { applyMoves, isSolved, solvedState } from '../../core/cube';
import { toFacelets } from '../../core/facelets';
import { mulberry32, scramble } from '../../core/scramble';
import { solveFacelets } from './solver';

describe('solver', () => {
  it('solves random cubes in 21 moves or fewer, in our notation and orientation', () => {
    const rand = mulberry32(11);
    for (let i = 0; i < 40; i++) {
      const start = applyMoves(solvedState(), scramble(25, rand));
      const moves = solveFacelets(toFacelets(start));
      expect(moves.length).toBeLessThanOrEqual(21);
      expect(isSolved(applyMoves(start, moves))).toBe(true);
    }
  });

  it('a solved cube needs no moves', () => {
    expect(solveFacelets(toFacelets(solvedState()))).toEqual([]);
  });
});
