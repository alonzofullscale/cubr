import { LAYERS, type Face, type Move } from './moves';

export type Rng = () => number;

/** Small seeded PRNG, so two players can share a scramble by sharing a seed. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const OUTER: readonly Face[] = ['U', 'D', 'L', 'R', 'F', 'B'];
const AMOUNTS: readonly Move['amount'][] = [1, -1, 2];

/**
 * Random outer-face scramble. No face repeats back to back, and no three
 * moves in a row share an axis (R L R would collapse).
 */
export function scramble(length: number, rng: Rng = Math.random): Move[] {
  const moves: Move[] = [];
  while (moves.length < length) {
    const face = OUTER[Math.floor(rng() * OUTER.length)];
    const prev = moves.at(-1);
    const prev2 = moves.at(-2);
    if (prev?.face === face) continue;
    const axis = LAYERS[face].axis;
    if (prev && prev2 && LAYERS[prev.face].axis === axis && LAYERS[prev2.face].axis === axis) continue;
    moves.push({ face, amount: AMOUNTS[Math.floor(rng() * AMOUNTS.length)] });
  }
  return moves;
}
