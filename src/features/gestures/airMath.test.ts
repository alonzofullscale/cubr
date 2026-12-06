import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { LAYERS, moveAngle } from '../../core/moves';
import { formatMove } from '../../core/notation';
import {
  AIR_LOST_GRACE_S,
  FLICK_COOLDOWN_S,
  GRIP_SPAN,
  HAND_SIZE,
  INITIAL_AIR,
  cubeReach,
  facing,
  palmOf,
  placement,
  toUser,
  handPose,
  rotationBetween,
  stepAir,
  trickMove,
  type AirState,
  type Placement,
  type Side,
  type Trick,
} from './airMath';
import type { Landmark } from './gestureMath';

const ASPECT = 16 / 9;
const deg = (d: number) => (d * Math.PI) / 180;

/**
 * A right hand in its own frame, palm facing forward (away from the user, -z), fingers up,
 * thumb toward the body (-x), in hand sizes. Fingers curl forward a little.
 */
const RIGHT_HAND: [number, number, number][] = [
  [0, 0, 0], // 0 wrist
  [-0.3, 0.2, -0.05], [-0.5, 0.4, -0.1], [-0.6, 0.6, -0.15], [-0.65, 0.8, -0.2], // thumb
  [-0.35, 0.95, 0], [-0.38, 1.3, -0.1], [-0.38, 1.5, -0.2], [-0.38, 1.65, -0.3], // index
  [0, 1, 0], [0, 1.4, -0.1], [0, 1.6, -0.2], [0, 1.75, -0.3], // middle
  [0.25, 0.95, 0], [0.27, 1.3, -0.1], [0.27, 1.5, -0.2], [0.27, 1.62, -0.3], // ring
  [0.45, 0.85, 0], [0.5, 1.1, -0.1], [0.52, 1.25, -0.2], [0.53, 1.35, -0.3], // little
];

interface Pose {
  /** Where the wrist is, in user space (image heights). */
  at?: [number, number, number];
  /** Rotation applied on top of the holding pose. */
  turn?: Matrix4;
  /** Index fingertip moved across by this many hand sizes (in user space x). */
  indexShift?: number;
}

const SIZE = 0.15;

/**
 * Landmarks of one hand holding an imaginary cube: palms facing each other, right hand on
 * the right. `turn` rotates the hand about its wrist; the result is projected back into
 * camera coordinates, the inverse of `toUser`.
 */
function holdingHand(side: Side, { at, turn = new Matrix4(), indexShift = 0 }: Pose = {}): Landmark[] {
  const mirror = side === 'left' ? -1 : 1;
  // Palm forward → palm facing the other hand.
  const face = new Matrix4().makeRotationY(deg(side === 'right' ? 90 : -90));
  const wrist = new Vector3(...(at ?? [side === 'right' ? 0.35 : -0.35, -0.1, 0]));
  return RIGHT_HAND.map(([x, y, z], i) => {
    const v = new Vector3(x * mirror, y, z).applyMatrix4(face).applyMatrix4(turn).multiplyScalar(SIZE).add(wrist);
    if (i === 8) v.x += indexShift * SIZE;
    return { x: 0.5 - v.x / ASPECT, y: 0.5 - v.y, z: v.z / ASPECT };
  });
}

const pair = (left: Pose = {}, right: Pose = {}) => ({ left: holdingHand('left', left), right: holdingHand('right', right) });

/** Run frames at 30 fps; returns the tricks fired per frame and the final step. */
function play(frames: Record<Side, Landmark[] | null>[], start: AirState = INITIAL_AIR) {
  let state = start;
  const tricks: string[] = [];
  let last = stepAir(state, { left: null, right: null }, 0, ASPECT);
  frames.forEach((hands, i) => {
    last = stepAir(state, hands, i / 30, ASPECT);
    state = last.state;
    tricks.push(...last.tricks);
  });
  return { tricks, last, state };
}

const hold = (n = 4) => Array.from({ length: n }, () => pair());
const rotX = (d: number) => new Matrix4().makeRotationX(deg(d));
const rotY = (d: number) => new Matrix4().makeRotationY(deg(d));

describe('handPose', () => {
  it('finds which way each palm faces', () => {
    const r = handPose(holdingHand('right'), ASPECT, 'right');
    const l = handPose(holdingHand('left'), ASPECT, 'left');
    expect(r.normal.x).toBeCloseTo(-1); // right palm faces left, toward the other hand
    expect(l.normal.x).toBeCloseTo(1);
    expect(facing(l, r)).toBeGreaterThan(0.9);
  });

  it('reads a palm forward as facing away from the user, for either hand', () => {
    const forward = (side: Side) => holdingHand(side, { turn: rotY(side === 'right' ? -90 : 90) });
    expect(handPose(forward('right'), ASPECT, 'right').normal.z).toBeCloseTo(-1);
    expect(handPose(forward('left'), ASPECT, 'left').normal.z).toBeCloseTo(-1);
  });

  it('measures how far a hand has turned', () => {
    const a = handPose(holdingHand('right'), ASPECT, 'right');
    const b = handPose(holdingHand('right', { turn: rotX(-40) }), ASPECT, 'right');
    const turn = rotationBetween(a.basis, b.basis);
    expect(turn.x).toBeCloseTo(deg(-40));
    expect(Math.abs(turn.y) + Math.abs(turn.z)).toBeLessThan(1e-6);
  });
});

describe('holding', () => {
  it('holds once both palms face each other for a few frames', () => {
    expect(play(hold(2)).last.state.holding).toBe(false);
    const held = play(hold(3)).last;
    expect(held.state.holding).toBe(true);
    expect(held.view).toEqual({ yaw: 0, pitch: 0 });
  });

  it('does not hold with palms facing the camera', () => {
    const forward = pair({ turn: rotY(90) }, { turn: rotY(-90) });
    expect(play([forward, forward, forward, forward]).last.state.holding).toBe(false);
  });

  it('keeps holding through a short loss of a hand, lets go after a longer one', () => {
    const lost = { left: holdingHand('left'), right: null };
    expect(play([...hold(), lost, lost]).last.state.holding).toBe(true);
    const long = Math.ceil(AIR_LOST_GRACE_S * 30) + 2;
    expect(play([...hold(), ...Array(long).fill(lost)]).last.state.holding).toBe(false);
  });
});

describe('finger tricks', () => {
  it('right wrist rolling the fingers away is R, toward you is R′', () => {
    expect(play([...hold(), pair({}, { turn: rotX(-40) })]).tricks).toEqual(['R']);
    expect(play([...hold(), pair({}, { turn: rotX(40) })]).tricks).toEqual(["R'"]);
  });

  it('left wrist rolling the fingers toward you is L, away is L′', () => {
    expect(play([...hold(), pair({ turn: rotX(40) })]).tricks).toEqual(['L']);
    expect(play([...hold(), pair({ turn: rotX(-40) })]).tricks).toEqual(["L'"]);
  });

  it('a small roll does nothing', () => {
    expect(play([...hold(), pair({}, { turn: rotX(-25) })]).tricks).toEqual([]);
  });

  it('turns once per roll, and again only after the wrist comes back', () => {
    const rolled = pair({}, { turn: rotX(-40) });
    expect(play([...hold(), rolled, rolled, rolled]).tricks).toEqual(['R']);
    expect(play([...hold(), rolled, pair({}, { turn: rotX(-10) }), rolled]).tricks).toEqual(['R', 'R']);
    // Coming back is not R′.
    expect(play([...hold(), rolled, pair()]).tricks).toEqual(['R']);
  });

  it('both wrists rolling together turn the whole cube, not a layer', () => {
    const both = pair({ turn: rotX(-40) }, { turn: rotX(-40) });
    const { tricks, last } = play([...hold(), both]);
    expect(tricks).toEqual([]);
    expect(last.view!.pitch).toBeCloseTo(deg(-40));
    expect(last.view!.yaw).toBeCloseTo(0);
  });

  it('both hands turning about the vertical turn the whole cube sideways', () => {
    const { tricks, last } = play([...hold(), pair({ turn: rotY(30) }, { turn: rotY(30) })]);
    expect(tricks).toEqual([]);
    expect(last.view!.yaw).toBeCloseTo(deg(30));
  });

  it('right index flicking left is U, left index flicking right is U′', () => {
    expect(play([...hold(), pair({}, { indexShift: -0.5 })]).tricks).toEqual(['U']);
    expect(play([...hold(), pair({ indexShift: 0.5 })]).tricks).toEqual(["U'"]);
  });

  it('a finger moving the other way, or slowly, does nothing', () => {
    expect(play([...hold(), pair({}, { indexShift: 0.5 })]).tricks).toEqual([]);
    // 1.5 hand sizes a second: a drift, not a flick.
    const slow = Array.from({ length: 14 }, (_, i) => pair({}, { indexShift: -0.05 * (i + 1) }));
    expect(play([...hold(), ...slow]).tricks).toEqual([]);
  });

  it('one flick, one turn; flicking again after the cooldown turns again', () => {
    const out = pair({}, { indexShift: -0.5 });
    expect(play([...hold(), out, out, pair(), out]).tricks).toEqual(['U']);
    const gap = Math.ceil(FLICK_COOLDOWN_S * 30);
    expect(play([...hold(), out, ...Array(gap).fill(pair()), out]).tricks).toEqual(['U', 'U']);
  });
});

/* ---------- Trick to move ---------- */

type V3 = [number, number, number];
const AXES: V3[] = [
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The 24 ways a cube can face the screen: screen right and screen up, as cube directions. */
const VIEWS = AXES.flatMap((right) => AXES.filter((up) => dot(right, up) === 0).map((up) => [right, up] as const));

/** Each trick in screen terms: the layer on `side`, turned `quarters` about the screen direction `about`. */
const PHYSICAL: Record<Trick, { side: 'right' | 'left' | 'up'; about: 'right' | 'up'; quarters: number }> = {
  R: { side: 'right', about: 'right', quarters: -1 }, // front of the right layer goes up
  "R'": { side: 'right', about: 'right', quarters: 1 },
  L: { side: 'left', about: 'right', quarters: 1 }, // front of the left layer goes down
  "L'": { side: 'left', about: 'right', quarters: -1 },
  U: { side: 'up', about: 'up', quarters: -1 }, // front of the top layer goes left
  "U'": { side: 'up', about: 'up', quarters: 1 },
};

describe('trickMove', () => {
  it('makes the named move when the cube is seen from the front', () => {
    for (const trick of ['R', "R'", 'L', "L'", 'U', "U'"] as const) {
      expect(formatMove(trickMove(trick, [1, 0, 0], [0, 1, 0]))).toBe(trick);
    }
  });

  it('turns the face on that side of the screen after the cube is turned around', () => {
    // Turned a quarter to the left (y): the old front is on the right.
    expect(formatMove(trickMove('R', [0, 0, 1], [0, 1, 0]))).toBe('F');
    // Tipped toward you (x): the old front is on top.
    expect(formatMove(trickMove('U', [1, 0, 0], [0, 0, 1]))).toBe('F');
  });

  it('matches the physical turn in all 24 orientations', () => {
    for (const [right, up] of VIEWS) {
      for (const trick of Object.keys(PHYSICAL) as Trick[]) {
        const { side, about, quarters } = PHYSICAL[trick];
        const move = trickMove(trick, right, up);
        const { axis, layer } = LAYERS[move.face];
        const sideDir = side === 'right' ? right : side === 'left' ? right.map((v) => -v) : up;
        // The layer on that side of the screen...
        expect(sideDir[axis] * layer).toBe(1);
        // ...turned the same way: compare where a point goes under each rotation.
        const aboutDir = new Vector3(...(about === 'right' ? right : up));
        const probe = new Vector3(0.3, 0.5, 0.7);
        const physical = probe.clone().applyAxisAngle(aboutDir, (quarters * Math.PI) / 2);
        const axisDir = new Vector3(axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0);
        const engine = probe.clone().applyAxisAngle(axisDir, moveAngle(move));
        expect(engine.distanceTo(physical), `${trick} with right ${right} up ${up}`).toBeLessThan(1e-9);
      }
    }
  });
});

describe('placement', () => {
  const flat = (lm: Landmark[]) => Float32Array.from(lm.flatMap((p) => toUser(p, ASPECT).toArray()));
  const scene = (pts: Float32Array, p: Placement, i: number) =>
    new Vector3(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]).sub(palmOf(pts)).multiplyScalar(p.scale).add(p.at);

  it('puts holding palms on the sides of the cube, however far apart the hands are', () => {
    for (const gap of [0.25, 0.4, 0.6]) {
      const left = flat(holdingHand('left', { at: [-gap, -0.1, 0] }));
      const right = flat(holdingHand('right', { at: [gap, -0.1, 0] }));
      const l = placement(left, right, true);
      const r = placement(right, left, true);
      expect(l.at.distanceTo(r.at)).toBeCloseTo(GRIP_SPAN);
      expect(l.at.x).toBeLessThan(0);
      expect(l.at.clone().add(r.at).length()).toBeCloseTo(0);
    }
  });

  it('reaches the cube outline, which is wider seen corner-on', () => {
    expect(cubeReach(new Vector3(1, 0, 0))).toBeCloseTo(GRIP_SPAN / 2);
    expect(cubeReach(new Vector3(1, 0, 1))).toBeCloseTo(1.5 * Math.SQRT2 + (GRIP_SPAN - 3) / 2);
    const left = flat(holdingHand('left'));
    const right = flat(holdingHand('right'));
    expect(placement(right, left, true, () => 2).at.x).toBeCloseTo(2);
  });

  it('draws hands at a fixed size, keeping their shape', () => {
    const near = flat(holdingHand('right'));
    const p = placement(near, null, false);
    expect(scene(near, p, 0).distanceTo(scene(near, p, 9))).toBeCloseTo(HAND_SIZE);
  });

  it('shows free hands where they are, in front of the cube', () => {
    const right = flat(holdingHand('right'));
    const p = placement(right, null, false);
    expect(p.at.x).toBeGreaterThan(0);
    expect(p.at.z).toBeGreaterThan(1);
  });
});
