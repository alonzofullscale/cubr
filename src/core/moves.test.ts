import { describe, expect, it } from 'vitest';
import { solvedState } from './cube';
import { FACES, LAYERS, affectedCubies, invert, invertMove, moveAngle, moveFromRotation } from './moves';
import { parse } from './notation';

describe('invert', () => {
  it('inverts a single move', () => {
    expect(invertMove({ face: 'R', amount: 1 })).toEqual({ face: 'R', amount: -1 });
    expect(invertMove({ face: 'R', amount: -1 })).toEqual({ face: 'R', amount: 1 });
    expect(invertMove({ face: 'R', amount: 2 })).toEqual({ face: 'R', amount: 2 });
  });

  it('reverses and inverts a sequence', () => {
    expect(invert(parse("R U F'"))).toEqual(parse("F U' R'"));
  });
});

describe('affectedCubies', () => {
  it.each(FACES)('%s touches every cubie in its layer', (face) => {
    const ids = affectedCubies(solvedState(), { face, amount: 1 });
    // Slices have 8 cubies: the core is not modelled.
    expect(ids).toHaveLength(['M', 'E', 'S'].includes(face) ? 8 : 9);
    const { axis, layer } = LAYERS[face];
    const state = solvedState();
    for (const id of ids) expect(state.find((c) => c.id === id)!.pos[axis]).toBe(layer);
  });
});

describe('moveAngle', () => {
  it('is a negative quarter turn about +x for R and positive for L and M', () => {
    expect(moveAngle({ face: 'R', amount: 1 })).toBeCloseTo(-Math.PI / 2);
    expect(moveAngle({ face: 'L', amount: 1 })).toBeCloseTo(Math.PI / 2);
    expect(moveAngle({ face: 'M', amount: 1 })).toBeCloseTo(Math.PI / 2);
    expect(Math.abs(moveAngle({ face: 'U', amount: 2 }))).toBeCloseTo(Math.PI);
  });
});

describe('moveFromRotation', () => {
  it.each(FACES)('maps the %s layer rotation back to its move', (face) => {
    const { axis, layer, sign } = LAYERS[face];
    expect(moveFromRotation(axis, layer, sign)).toEqual({ face, amount: 1 });
    expect(moveFromRotation(axis, layer, -sign as 1 | -1)).toEqual({ face, amount: -1 });
  });
});
