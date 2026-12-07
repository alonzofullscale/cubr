import { describe, expect, it } from 'vitest';
import { applyMove, cubieAt, solvedState, stickers } from '../../core/cube';
import { parse } from '../../core/notation';
import { moveWords } from './moveWords';

/** Where the front-facing sticker of the layer's front-center piece goes, in screen words. */
function frontStickerGoes(face: string): string {
  const state = solvedState();
  // A front-row piece of the layer, and the direction its front sticker ends up facing or moving.
  const probe: Record<string, [number, number, number]> = {
    U: [0, 1, 1],
    D: [0, -1, 1],
    R: [1, 0, 1],
    L: [-1, 0, 1],
  };
  const pos = probe[face];
  const id = cubieAt(state, pos).id;
  const after = applyMove(state, parse(face)[0]).find((c) => c.id === id)!;
  const d = [after.pos[0] - pos[0], after.pos[1] - pos[1]];
  // The front sticker moves with the piece: left/right/up/down from the viewer at the front.
  if (stickers(after).some((s) => s.normal[2] === 1) && d[0] === 0 && d[1] === 0) return 'stays';
  return d[0] < 0 ? 'to the left' : d[0] > 0 ? 'to the right' : d[1] > 0 ? 'up' : 'down';
}

describe('moveWords', () => {
  it('says where each side layer moves its front, as the engine turns it', () => {
    for (const face of ['U', 'D', 'R', 'L']) {
      expect(moveWords(parse(face)[0])).toContain(`turn it ${frontStickerGoes(face)}`);
    }
  });

  it('B moves the back layer’s top to the left, seen from the front', () => {
    const state = solvedState();
    const id = cubieAt(state, [0, 1, -1]).id;
    const after = applyMove(state, parse('B')[0]).find((c) => c.id === id)!;
    expect(after.pos[0]).toBe(-1);
    expect(moveWords(parse('B')[0])).toContain('top goes left');
    expect(moveWords(parse("B'")[0])).toContain('top goes right');
  });

  it('primes go the other way, and doubles are half turns', () => {
    expect(moveWords(parse("R'")[0])).toBe('Right side: turn it down');
    expect(moveWords(parse('F')[0])).toBe('Front face: turn it clockwise');
    expect(moveWords(parse("F'")[0])).toBe('Front face: turn it counter-clockwise');
    expect(moveWords(parse('U2')[0])).toBe('Top layer: turn it twice (a half turn)');
  });
});
