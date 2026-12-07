import { describe, expect, it } from 'vitest';
import { applyMoves, solvedState, type CubeState } from './cube';
import { FACELETS, fromFacelets, toFacelets, type FaceletProblem } from './facelets';
import { parse } from './notation';
import { mulberry32, scramble } from './scramble';

const SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';
const key = (v: readonly number[]) => v.join(',');

/** Facelet indices on the cubie at `pos`, in facelet order. */
const on = (...pos: number[]) => FACELETS.filter((f) => key(f.pos) === key(pos)).map((f) => f.index);

function edit(text: string, changes: Record<number, string>): string {
  const out = text.split('');
  for (const [i, v] of Object.entries(changes)) out[Number(i)] = v;
  return out.join('');
}

const kinds = (text: string): FaceletProblem[] => {
  const r = fromFacelets(text);
  return r.ok ? [] : r.errors.map((e) => e.kind);
};

const sameCube = (a: CubeState, b: CubeState) => toFacelets(a) === toFacelets(b);

describe('facelets', () => {
  it('a solved cube is the standard string', () => {
    expect(toFacelets(solvedState())).toBe(SOLVED);
  });

  it('matches the standard string after an R turn (same layout solvers use)', () => {
    expect(toFacelets(applyMoves(solvedState(), parse('R')))).toBe('UUFUUFUUFRRRRRRRRRFFDFFDFFDDDBDDBDDBLLLLLLLLLUBBUBBUBB');
  });

  it('reads any scrambled cube back as the same cube', () => {
    const rand = mulberry32(7);
    for (let i = 0; i < 200; i++) {
      const state = applyMoves(solvedState(), scramble(25, rand));
      const back = fromFacelets(toFacelets(state));
      expect(back.ok).toBe(true);
      if (back.ok) {
        expect(sameCube(back.state, state)).toBe(true);
        // Same pieces in the same places, turned the same way, not just the same colors.
        // (Centers are left out: how a center is spun has no sticker to show it.)
        const byId = (s: CubeState) =>
          [...s]
            .filter((c) => c.home.filter((v) => v !== 0).length > 1)
            .sort((a, b) => a.id - b.id)
            .map((c) => key([...c.pos, ...c.ori.flat()]));
        expect(byId(back.state)).toEqual(byId(state));
      }
    }
  });

  it('counts each color, and says which ones are off', () => {
    const r = fromFacelets(edit(SOLVED, { 0: 'D' }));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors[0].kind).toBe('count');
      expect(r.errors[0].message).toContain('10 white');
      expect(r.errors[0].message).toContain('8 yellow');
    }
  });

  it('wants the centers where the scan holds them', () => {
    // Swap the yellow and white centers: the counts are still right.
    expect(kinds(edit(SOLVED, { 4: 'D', 31: 'U' }))).toEqual(['centers']);
  });

  it('finds a piece that does not exist, keeping counts right', () => {
    // The UF edge's green sticker and the DB edge's white sticker swap: yellow-white and green-blue edges.
    const [uf_u, uf_f] = on(0, 1, 1);
    const [db_d, db_b] = on(0, -1, -1);
    const text = edit(SOLVED, { [uf_f]: 'D', [db_d]: 'F' });
    expect(kinds(text)).toEqual(['piece', 'piece']);
    const r = fromFacelets(text);
    if (!r.ok) expect(r.errors[0].stickers.sort()).toEqual([uf_u, uf_f].sort());
    expect(db_b).toBeGreaterThan(0);
  });

  it('finds a piece seen twice', () => {
    // Two UF edges: the UB edge's stickers say yellow-green. Counts: one more green, one less blue.
    const [ub_u, ub_b] = on(0, 1, -1);
    const [fd_f] = on(0, -1, 1).filter((i) => i >= 18 && i < 27);
    const text = edit(SOLVED, { [ub_b]: 'F', [fd_f]: 'B' });
    expect(kinds(text)).toContain('duplicate');
    expect(ub_u).toBe(1);
  });

  it('catches one flipped edge', () => {
    const [u, f] = on(0, 1, 1);
    expect(kinds(edit(SOLVED, { [u]: 'F', [f]: 'U' }))).toEqual(['flip']);
  });

  it('catches one twisted corner', () => {
    // The UFR corner's three stickers turned round once: U→F→R→U.
    const [u, r, f] = on(1, 1, 1);
    expect(kinds(edit(SOLVED, { [u]: 'R', [r]: 'F', [f]: 'U' }))).toEqual(['twist']);
  });

  it('catches two swapped corners', () => {
    // UFR and UFL change places, each keeping its yellow sticker on top.
    const ufr = on(1, 1, 1);
    const ufl = on(-1, 1, 1);
    const read = (text: string, idx: number[]) => idx.map((i) => text[i]);
    const a = read(SOLVED, ufr); // U, R, F
    const b = read(SOLVED, ufl); // U, F, L
    // Turned along the top layer, the UFL piece at UFR shows its green on the right side and
    // its red in front; the UFR piece at UFL shows its orange in front and its green on the left.
    const text = edit(SOLVED, { [ufr[1]]: 'F', [ufr[2]]: 'L', [ufl[1]]: 'R', [ufl[2]]: 'F' });
    expect(a[0]).toBe('U');
    expect(b[0]).toBe('U');
    expect(kinds(text)).toEqual(['parity']);
  });

  it('a corner whose colors go round the wrong way cannot be built', () => {
    // Swap two stickers of one corner: no real piece has them in that order.
    const [, r, f] = on(1, 1, 1);
    expect(kinds(edit(SOLVED, { [r]: 'F', [f]: 'R' }))).toEqual(['twist']);
  });
});
