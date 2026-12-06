import { describe, expect, it } from 'vitest';
import {
  INITIAL_GESTURE,
  INITIAL_HANDS,
  assignRoles,
  stepHands,
  LOST_GRACE_S,
  OneEuroFilter,
  handFeatures,
  stepGesture,
  toViewport,
  type GestureEvent,
  type GestureState,
  type Landmark,
} from './gestureMath';

/** 21 landmarks: wrist at (0.5, 0.8), middle knuckle 0.2 above, thumb and index tips `gap` apart. */
function hand(gap: number, cx = 0.5, cy = 0.4): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.6 }));
  lm[0] = { x: 0.5, y: 0.8 };
  lm[9] = { x: 0.5, y: 0.6 };
  lm[4] = { x: cx - gap / 2, y: cy };
  lm[8] = { x: cx + gap / 2, y: cy };
  return lm;
}

/** Feed pinch ratios (null = hand lost) at 30 fps and collect event types. */
function run(pinches: (number | null)[], start: GestureState = INITIAL_GESTURE) {
  let state = start;
  const events: GestureEvent['type'][] = [];
  pinches.forEach((p, i) => {
    const r = stepGesture(state, p === null ? null : { pinch: p, cursor: { x: 0.5, y: 0.5 } }, i / 30);
    state = r.state;
    events.push(...r.events.map((e) => e.type));
  });
  return { state, events };
}

describe('handFeatures', () => {
  it('measures the pinch relative to hand size', () => {
    expect(handFeatures(hand(0.02)).pinch).toBeCloseTo(0.1);
    expect(handFeatures(hand(0.1)).pinch).toBeCloseTo(0.5);
  });

  it('puts the cursor at the mirrored midpoint of thumb and index', () => {
    const { cursor } = handFeatures(hand(0.02, 0.3, 0.5));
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
  it('counts a realistic touching pinch (fingertip centers ~0.3 hand sizes apart)', () => {
    expect(run([0.9, 0.32, 0.3]).events).toEqual(['down']);
  });

  it('hovers without events while the hand is open', () => {
    const { state, events } = run([0.8, 0.8, 0.8]);
    expect(state.phase).toBe('hover');
    expect(events).toEqual([]);
  });

  it('needs two closed frames before a pinch counts', () => {
    expect(run([0.8, 0.1]).events).toEqual([]);
    expect(run([0.8, 0.1, 0.8, 0.1]).events).toEqual([]);
    expect(run([0.8, 0.1, 0.1]).events).toEqual(['down']);
  });

  it('moves while pinched and releases above the open threshold', () => {
    expect(run([0.1, 0.1, 0.3, 0.5, 0.7]).events).toEqual(['down', 'move', 'move', 'up']);
  });

  it('does not flicker between the close and open thresholds', () => {
    // Between close (0.4) and open (0.6): stays pinched, never a second down.
    const { events } = run([0.1, 0.1, 0.45, 0.55, 0.5, 0.58, 0.45]);
    expect(events.filter((e) => e === 'down')).toHaveLength(1);
    expect(events).not.toContain('up');
  });

  it('keeps the grab through a short loss of the hand, releases after a longer one', () => {
    const short = run([0.1, 0.1, null, null, 0.1]);
    expect(short.events).toEqual(['down', 'move']);
    const frames = Math.ceil(LOST_GRACE_S * 30) + 2;
    const long = run([0.1, 0.1, ...Array(frames).fill(null)]);
    expect(long.events).toEqual(['down', 'up']);
    expect(long.state.phase).toBe('none');
  });

  it('carries the cursor position on down and move', () => {
    const r1 = stepGesture({ ...INITIAL_GESTURE, closedFrames: 1 }, { pinch: 0.1, cursor: { x: 0.2, y: 0.3 } }, 0);
    expect(r1.events).toEqual([{ type: 'down', at: { x: 0.2, y: 0.3 } }]);
    const r2 = stepGesture(r1.state, { pinch: 0.1, cursor: { x: 0.25, y: 0.3 } }, 0.033);
    expect(r2.events).toEqual([{ type: 'move', at: { x: 0.25, y: 0.3 } }]);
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
    for (let i = 0; i <= 15; i++) out = f.filter(i / 15, i / 30); // 0 to 1 in half a second
    expect(out).toBeGreaterThan(0.85);
  });
});

describe('two hands', () => {
  const at = (side: number, pinch: number) => ({ side, pinch, cursor: { x: side, y: 0.5 } });

  it('one hand is the turning hand', () => {
    expect(assignRoles([at(0.2, 1)], 'right')).toEqual({ turn: at(0.2, 1), hold: null });
  });

  it('with two hands the user\'s right hand turns, or the left if chosen', () => {
    const l = at(0.2, 1);
    const r = at(0.8, 1);
    expect(assignRoles([r, l], 'right')).toEqual({ turn: r, hold: l });
    expect(assignRoles([r, l], 'left')).toEqual({ turn: l, hold: r });
  });

  it('tags events with the hand they came from', () => {
    let state = INITIAL_HANDS;
    const types: string[] = [];
    for (let i = 0; i < 3; i++) {
      const r = stepHands(state, [at(0.2, 0.1), at(0.8, 1)], i / 30, 'right');
      state = r.state;
      types.push(...r.events.map((e) => `${e.hand}:${e.type}`));
    }
    expect(types).toEqual(['hold:down', 'hold:move']);
    expect(state.count).toBe(2);
  });

  it('the holding hand wins: its pinch releases the turning hand and silences it', () => {
    let state = INITIAL_HANDS;
    const frames = [
      [at(0.2, 1), at(0.8, 0.1)],
      [at(0.2, 1), at(0.8, 0.1)], // turn: down
      [at(0.2, 0.1), at(0.8, 0.1)], // turn: move
      [at(0.2, 0.1), at(0.8, 0.1)], // hold: down → turn: up
      [at(0.2, 0.1), at(0.8, 0.1)], // hold: move, turn silent
      [at(0.2, 1), at(0.8, 0.1)], // hold: up, turn: move (ignored by an idle controller)
    ];
    const log = frames.map((hands, i) => {
      const r = stepHands(state, hands, i / 30, 'right');
      state = r.state;
      return r.events.map((e) => `${e.hand}:${e.type}`).join(' ');
    });
    expect(log).toEqual(['', 'turn:down', 'turn:move', 'hold:down turn:up', 'hold:move', 'hold:up turn:move']);
  });
});
