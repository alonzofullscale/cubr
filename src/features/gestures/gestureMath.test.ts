import { describe, expect, it } from 'vitest';
import {
  INITIAL_GESTURE,
  INITIAL_HANDS,
  LOST_GRACE_S,
  ORBIT_DEAD_ZONE,
  ORBIT_GAIN,
  OneEuroFilter,
  createOrbitFilter,
  assignHands,
  handFeatures,
  stepGesture,
  stepHands,
  toViewport,
  type GestureState,
  type HandFrame,
  type HandId,
  type HandsState,
  type Landmark,
} from './gestureMath';

/**
 * 21 landmarks: hand size 0.2 (wrist to middle knuckle), thumb and index tips `gap`
 * apart, middle/ring/little tips `curl` hand sizes from the palm center.
 */
function hand({ gap = 0.2, curl = 1.3, cx = 0.5, cy = 0.35 } = {}): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.6 }));
  lm[0] = { x: 0.5, y: 0.8 };
  lm[5] = { x: 0.44, y: 0.62 };
  lm[9] = { x: 0.5, y: 0.6 };
  lm[13] = { x: 0.56, y: 0.62 };
  lm[17] = { x: 0.6, y: 0.65 };
  const palm = { x: (0.5 + 0.44 + 0.5 + 0.56 + 0.6) / 5, y: (0.8 + 0.62 + 0.6 + 0.62 + 0.65) / 5 };
  for (const i of [12, 16, 20]) lm[i] = { x: palm.x, y: palm.y - curl * 0.2 };
  lm[4] = { x: cx - gap / 2, y: cy };
  lm[8] = { x: cx + gap / 2, y: cy };
  return lm;
}

const P = { x: 0.5, y: 0.5 };
const open: HandFrame = { pinch: 1, curl: 1.3, cursor: P, palm: P };
const pinch: HandFrame = { pinch: 0.2, curl: 1.0, cursor: P, palm: P };
// A fist also brings thumb and index together.
const fist: HandFrame = { pinch: 0.2, curl: 0.4, cursor: P, palm: { x: 0.4, y: 0.6 } };

/** Feed frames (null = hand lost) at 30 fps and collect "grip:type" events. */
function run(frames: (HandFrame | null)[], start: GestureState = INITIAL_GESTURE) {
  let state = start;
  const events: string[] = [];
  frames.forEach((f, i) => {
    const r = stepGesture(state, f, i / 30);
    state = r.state;
    events.push(...r.events.map((e) => `${e.grip}:${e.type}`));
  });
  return { state, events };
}

describe('handFeatures', () => {
  it('measures pinch and curl relative to hand size', () => {
    const f = handFeatures(hand({ gap: 0.02, curl: 0.4 }));
    expect(f.pinch).toBeCloseTo(0.1);
    expect(f.curl).toBeCloseTo(0.4);
    expect(handFeatures(hand({ gap: 0.1 })).pinch).toBeCloseTo(0.5);
  });

  it('puts the cursor at the mirrored midpoint of thumb and index', () => {
    const { cursor } = handFeatures(hand({ cx: 0.3, cy: 0.5 }));
    expect(cursor.x).toBeCloseTo(toViewport({ x: 0.3, y: 0.5 }).x);
    expect(cursor.x).toBeGreaterThan(0.5); // hand on the image's left is the user's right
  });
});

describe('toViewport', () => {
  it('mirrors x and stretches the central area to fill, clamped', () => {
    expect(toViewport({ x: 0.5, y: 0.5 })).toEqual({ x: 0.5, y: 0.5 });
    expect(toViewport({ x: 0.85, y: 0.15 })).toEqual({ x: 0, y: 0 });
    expect(toViewport({ x: 0.15, y: 0.85 })).toEqual({ x: 1, y: 1 });
    expect(toViewport({ x: -1, y: 2 })).toEqual({ x: 1, y: 1 });
  });
});

describe('stepGesture', () => {
  it('hovers without events while the hand is open', () => {
    const { state, events } = run([open, open, open]);
    expect(state.phase).toBe('hover');
    expect(events).toEqual([]);
  });

  it('needs two frames before a pinch counts', () => {
    expect(run([open, pinch]).events).toEqual([]);
    expect(run([open, pinch, open, pinch]).events).toEqual([]);
    expect(run([open, pinch, pinch]).events).toEqual(['pinch:down']);
  });

  it('counts a realistic touching pinch (fingertip centers ~0.3 hand sizes apart)', () => {
    expect(run([{ ...pinch, pinch: 0.32 }, { ...pinch, pinch: 0.3 }]).events).toEqual(['pinch:down']);
  });

  it('moves while pinched and releases above the open threshold', () => {
    expect(run([pinch, pinch, { ...pinch, pinch: 0.5 }, open]).events).toEqual([
      'pinch:down',
      'pinch:move',
      'pinch:up',
    ]);
  });

  it('does not flicker between the close and open thresholds', () => {
    const between = (p: number) => ({ ...pinch, pinch: p });
    const { events } = run([pinch, pinch, between(0.45), between(0.58), between(0.5)]);
    expect(events.filter((e) => e.endsWith('down'))).toHaveLength(1);
    expect(events).not.toContain('pinch:up');
  });

  it('reads a closed hand as a fist, not a pinch, and grabs at the palm', () => {
    const r1 = stepGesture(INITIAL_GESTURE, fist, 0);
    const r2 = stepGesture(r1.state, fist, 1 / 30);
    expect(r2.events).toEqual([{ type: 'down', grip: 'fist', at: fist.palm }]);
    expect(r2.state.cursor).toEqual(fist.palm);
  });

  it('holds a fist through slight opening, releases when the hand opens', () => {
    const loose = { ...fist, curl: 0.65 }; // between fist close (0.55) and open (0.75)
    expect(run([fist, fist, loose, loose, open]).events).toEqual(['fist:down', 'fist:move', 'fist:move', 'fist:up']);
  });

  it('switching from pinch to fist ends the pinch, then starts the fist', () => {
    expect(run([pinch, pinch, fist, fist]).events).toEqual(['pinch:down', 'pinch:up', 'fist:down']);
  });

  it('keeps the grip through a short loss of the hand, releases after a longer one', () => {
    expect(run([pinch, pinch, null, null, pinch]).events).toEqual(['pinch:down', 'pinch:move']);
    const frames = Math.ceil(LOST_GRACE_S * 30) + 2;
    const long = run([fist, fist, ...Array(frames).fill(null)]);
    expect(long.events).toEqual(['fist:down', 'fist:up']);
    expect(long.state.phase).toBe('none');
  });
});

describe('two hands', () => {
  const at = (side: number, frame: HandFrame) => ({ ...frame, side });

  function play(frames: ReturnType<typeof at>[][], rotateHand: HandId = 'left', start: HandsState = INITIAL_HANDS) {
    let state = start;
    const log = frames.map((hands, i) => {
      const r = stepHands(state, hands, i / 30, rotateHand);
      state = r.state;
      return r.events.map((e) => `${e.hand}:${e.grip}:${e.type}`).join(' ');
    });
    return { state, log };
  }

  it('tells hands apart by side, and a lone hand keeps its slot', () => {
    const l = at(0.2, open);
    const r = at(0.8, open);
    expect(assignHands([r, l], INITIAL_HANDS)).toEqual({ left: l, right: r });
    const rightBusy = { ...INITIAL_HANDS, right: { ...INITIAL_GESTURE, phase: 'pinch' as const } };
    expect(assignHands([at(0.3, pinch)], rightBusy).right).not.toBeNull();
  });

  it('both hands turn layers with a pinch', () => {
    const { log } = play([
      [at(0.2, pinch), at(0.8, pinch)],
      [at(0.2, pinch), at(0.8, pinch)],
    ]);
    expect(log[1]).toBe('left:pinch:down right:pinch:down');
  });

  it("the left fist rotates the cube; the right hand's fist does nothing", () => {
    expect(play([[at(0.2, fist), at(0.8, open)], [at(0.2, fist), at(0.8, open)]]).log[1]).toBe('left:fist:down');
    expect(play([[at(0.2, open), at(0.8, fist)], [at(0.2, open), at(0.8, fist)]]).log[1]).toBe('');
    expect(play([[at(0.2, open), at(0.8, fist)], [at(0.2, open), at(0.8, fist)]], 'right').log[1]).toBe(
      'right:fist:down',
    );
  });

  it('a lone hand can both turn and rotate', () => {
    expect(play([[at(0.8, fist)], [at(0.8, fist)]]).log[1]).toBe('right:fist:down');
  });

  it('a fist releases the turning pinch and silences it until it pinches again', () => {
    const { log } = play([
      [at(0.2, open), at(0.8, pinch)],
      [at(0.2, open), at(0.8, pinch)], // right pinch down
      [at(0.2, fist), at(0.8, pinch)],
      [at(0.2, fist), at(0.8, pinch)], // left fist down → right pinch up
      [at(0.2, fist), at(0.8, pinch)], // fist moves, pinch silent
      [at(0.2, open), at(0.8, pinch)], // fist up; pinch move goes to an idle controller
    ]);
    expect(log).toEqual([
      '',
      'right:pinch:down',
      'right:pinch:move',
      'left:fist:down right:pinch:up',
      'left:fist:move',
      'left:fist:up right:pinch:move',
    ]);
  });
});

describe('OneEuroFilter', () => {
  it('reduces jitter on a still but noisy signal', () => {
    const f = new OneEuroFilter();
    let rawSpread = 0;
    let outSpread = 0;
    let prevOut = 0.5;
    for (let i = 0; i < 120; i++) {
      const raw = 0.5 + (i % 2 ? 0.01 : -0.01);
      const out = f.filter(raw, i / 30);
      if (i > 10) {
        rawSpread = Math.max(rawSpread, Math.abs(raw - 0.5));
        outSpread = Math.max(outSpread, Math.abs(out - prevOut));
      }
      prevOut = out;
    }
    expect(outSpread).toBeLessThan(rawSpread / 2);
  });

  it('keeps up with a fast sweep', () => {
    const f = new OneEuroFilter();
    let out = 0;
    for (let i = 0; i <= 15; i++) out = f.filter(i / 15, i / 30);
    expect(out).toBeGreaterThan(0.85);
  });
});

describe('createOrbitFilter', () => {
  it('ignores the small shake of a hand at rest', () => {
    const f = createOrbitFilter();
    // Jitter of a few pixels back and forth: 12 px of travel in all, inside the dead zone.
    const moved = [2, -2, 3, -3, 2].map((d) => f.step(d, 0));
    expect(moved.every(([x, y]) => x === 0 && y === 0)).toBe(true);
  });

  it('past the dead zone, turns at a lower gain than the mouse', () => {
    const f = createOrbitFilter();
    const first = f.step(ORBIT_DEAD_ZONE + 10, 0);
    expect(first[0]).toBeCloseTo(10 * ORBIT_GAIN);
    expect(f.step(100, 0)[0]).toBeCloseTo(100 * ORBIT_GAIN);
  });

  it('a new grab starts with a fresh dead zone', () => {
    const f = createOrbitFilter();
    f.step(100, 0);
    f.reset();
    expect(f.step(ORBIT_DEAD_ZONE - 1, 0)).toEqual([0, 0]);
  });
});
