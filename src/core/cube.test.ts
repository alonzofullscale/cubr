import { describe, expect, it } from 'vitest';
import {
  applyMove,
  applyMoves,
  cubieAt,
  isPieceSolved,
  isSolved,
  pieceName,
  solvedState,
  stickers,
} from './cube';
import { FACES, type Face, type Move } from './moves';
import { parse } from './notation';

const same = (a: ReturnType<typeof solvedState>, b: ReturnType<typeof solvedState>) =>
  expect(a).toEqual(b);

describe('solvedState', () => {
  it('has 26 cubies with unique positions and no core', () => {
    const s = solvedState();
    expect(s).toHaveLength(26);
    const keys = new Set(s.map((c) => c.pos.join(',')));
    expect(keys.size).toBe(26);
    expect(keys.has('0,0,0')).toBe(false);
  });

  it('is solved', () => {
    expect(isSolved(solvedState())).toBe(true);
  });

  it('names pieces by their home faces', () => {
    const names = solvedState().map(pieceName);
    expect(names).toContain('U');
    expect(names).toContain('DF');
    expect(names).toContain('UFR');
    expect(names).toContain('DBL');
    expect(new Set(names).size).toBe(26);
  });
});

describe('applyMove', () => {
  it('does not mutate the input state', () => {
    const s = solvedState();
    const copy = structuredClone(s);
    applyMove(s, { face: 'R', amount: 1 });
    expect(s).toEqual(copy);
  });

  it.each(FACES)('%s repeated 4 times is the identity', (face: Face) => {
    const m: Move = { face, amount: 1 };
    same(applyMoves(solvedState(), [m, m, m, m]), solvedState());
  });

  it.each(FACES)('%s followed by its inverse is the identity', (face: Face) => {
    same(applyMoves(solvedState(), [{ face, amount: 1 }, { face, amount: -1 }]), solvedState());
  });

  it.each(FACES)('%s2 twice is the identity and equals %s %s', (face: Face) => {
    const half = applyMove(solvedState(), { face, amount: 2 });
    same(applyMove(half, { face, amount: 2 }), solvedState());
    same(half, applyMoves(solvedState(), [{ face, amount: 1 }, { face, amount: 1 }]));
  });

  it('(R U R\' U\') repeated 6 times is the identity', () => {
    const sexy = parse("R U R' U'");
    let s = solvedState();
    for (let i = 0; i < 6; i++) s = applyMoves(s, sexy);
    same(s, solvedState());
    expect(isSolved(applyMoves(solvedState(), sexy))).toBe(false);
  });

  it('turns layers in the standard directions', () => {
    // R: front goes to top. U: front goes to left. F: top goes to right.
    expect(pieceName(cubieAt(applyMove(solvedState(), parse('R')[0]), [1, 1, 1]))).toBe('DFR');
    expect(pieceName(cubieAt(applyMove(solvedState(), parse('U')[0]), [-1, 1, 1]))).toBe('UFR');
    expect(pieceName(cubieAt(applyMove(solvedState(), parse('F')[0]), [1, 1, 1]))).toBe('UFL');
    // M follows L: the U center goes to the front.
    expect(pieceName(cubieAt(applyMove(solvedState(), parse('M')[0]), [0, 0, 1]))).toBe('U');
    // E follows D: the F center goes to the right.
    expect(pieceName(cubieAt(applyMove(solvedState(), parse('E')[0]), [1, 0, 0]))).toBe('F');
    // S follows F: the U center goes to the right.
    expect(pieceName(cubieAt(applyMove(solvedState(), parse('S')[0]), [1, 0, 0]))).toBe('U');
  });

  it('turns stickers with their cubie', () => {
    // After R, the old DFR corner sits at UFR; its green (F) sticker now faces up.
    const c = cubieAt(applyMove(solvedState(), parse('R')[0]), [1, 1, 1]);
    const green = stickers(c).find((st) => st.face === 'F');
    expect(green?.normal).toEqual([0, 1, 0]);
  });
});

describe('isSolved', () => {
  it('is false after a single turn', () => {
    for (const face of FACES) expect(isSolved(applyMove(solvedState(), { face, amount: 1 }))).toBe(false);
  });

  it('is true after a whole-cube rotation (R M\' L\')', () => {
    const rotated = applyMoves(solvedState(), parse("R M' L'"));
    expect(rotated).not.toEqual(solvedState());
    expect(isSolved(rotated)).toBe(true);
  });
});

describe('isPieceSolved', () => {
  it('detects a piece that moved or twisted', () => {
    const s = applyMoves(solvedState(), parse('R'));
    expect(isPieceSolved(s, 'DFR')).toBe(false);
    expect(isPieceSolved(s, 'DFL')).toBe(true);
    expect(isPieceSolved(solvedState(), 'UFR')).toBe(true);
  });

  it('ignores the invisible spin of a center', () => {
    const s = applyMoves(solvedState(), parse('F2'));
    expect(isPieceSolved(s, 'F')).toBe(true);
    expect(isPieceSolved(s, 'DF')).toBe(false);
  });

  it('detects a twisted corner in its own spot', () => {
    // (R' D' R D) x2 twists the UFR corner in place.
    const s = applyMoves(solvedState(), parse("R' D' R D R' D' R D"));
    expect(cubieAt(s, [1, 1, 1]).home).toEqual([1, 1, 1]);
    expect(isPieceSolved(s, 'UFR')).toBe(false);
  });

  it('throws on an unknown piece name', () => {
    expect(() => isPieceSolved(solvedState(), 'XYZ')).toThrow();
  });
});
