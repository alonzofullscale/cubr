import { describe, expect, it } from 'vitest';
import { applyMoves, isSolved, solvedState } from './cube';
import { LAYERS, invert } from './moves';
import { mulberry32, scramble } from './scramble';

describe('scramble', () => {
  it('is deterministic for a seed', () => {
    expect(scramble(20, mulberry32(42))).toEqual(scramble(20, mulberry32(42)));
    expect(scramble(20, mulberry32(42))).not.toEqual(scramble(20, mulberry32(43)));
  });

  it('has the requested length and only outer face moves', () => {
    const moves = scramble(25, mulberry32(1));
    expect(moves).toHaveLength(25);
    for (const m of moves) expect('UDLRFB').toContain(m.face);
  });

  it('never repeats a face or makes three turns on one axis in a row', () => {
    for (let seed = 0; seed < 50; seed++) {
      const moves = scramble(30, mulberry32(seed));
      for (let i = 1; i < moves.length; i++) {
        expect(moves[i].face).not.toBe(moves[i - 1].face);
        if (i >= 2) {
          const axes = [i - 2, i - 1, i].map((j) => LAYERS[moves[j].face].axis);
          expect(axes[0] === axes[1] && axes[1] === axes[2]).toBe(false);
        }
      }
    }
  });

  it('scrambles the cube, and its inverse solves it', () => {
    const moves = scramble(20, mulberry32(7));
    const s = applyMoves(solvedState(), moves);
    expect(isSolved(s)).toBe(false);
    expect(applyMoves(s, invert(moves))).toEqual(solvedState());
  });
});
