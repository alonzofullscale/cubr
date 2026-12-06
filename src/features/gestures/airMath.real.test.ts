import { describe, expect, it } from 'vitest';
import { INITIAL_AIR, stepAir, type AirHand, type HandTrick, type Side } from './airMath';
import real from './__fixtures__/realHands.json';

/*
 * Real hands: stretches of a webcam recording of someone holding an imaginary cube, run
 * through MediaPipe in the browser. These guard the thresholds against real tracking noise
 * and real (smaller) left-hand movement, which synthetic hands cannot.
 */

type Frame = { t: number; hands: { image: number[][]; world: number[][] }[] };

const toHand = (h: Frame['hands'][number]): AirHand => ({
  image: h.image.map(([x, y, z]) => ({ x, y, z })),
  world: h.world.map(([x, y, z]) => ({ x, y, z })),
});

/** Same slotting as the app: the hand further right in the unmirrored image is the user's left. */
function slots(frame: Frame): Record<Side, AirHand> {
  const [left, right] = frame.hands.map(toHand).sort((a, b) => b.image[0].x - a.image[0].x);
  return { left, right };
}

function replay(frames: Frame[]) {
  let state = INITIAL_AIR;
  const tricks: HandTrick[] = [];
  let holding = 0;
  for (const f of frames) {
    const r = stepAir(state, slots(f), f.t, real.aspect);
    state = r.state;
    tricks.push(...r.tricks);
    if (r.holding) holding++;
  }
  return { tricks, holding };
}

describe('real hands', () => {
  it('holding still: holds the whole time and turns nothing', () => {
    const { tricks, holding } = replay(real.still as Frame[]);
    expect(tricks).toEqual([]);
    expect(holding).toBeGreaterThan(real.still.length - 5);
  });

  it("the left wrist's roll turns its layer, though it rolls less than the right", () => {
    // About 32 degrees at its peak, where the right wrist rolls 40 to 74.
    const { tricks } = replay(real.leftRoll as Frame[]);
    expect(tricks.filter((t) => t.hand === 'left')).toEqual([{ trick: "L'", hand: 'left' }]);
  });

  it('a wrist rolling back to rest does not flick its index', () => {
    // The left wrist snaps back at 23.67 s, sweeping its fingertip 0.58 hand sizes.
    const { tricks } = replay(real.leftRoll as Frame[]);
    expect(tricks.filter((t) => /^[UM]/.test(t.trick))).toEqual([]);
  });
});
