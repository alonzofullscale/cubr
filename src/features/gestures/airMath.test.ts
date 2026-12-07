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
  INITIAL_FISTS,
  RELEASE_FRAMES,
  stepFists,
  type FistState,
  cubeReach,
  facing,
  palmOf,
  placement,
  worldToUser,
  handPose,
  rotationBetween,
  stepAir,
  trickMove,
  type AirHand,
  type AirState,
  type Placement,
  type Side,
  type Trick,
} from './airMath';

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
  /** Index fingertip moved up by this many hand sizes (in user space y). */
  indexLift?: number;
  /** Middle and ring fingertips moved across by this many hand sizes. */
  middleShift?: number;
  ringShift?: number;
  /** How much of the true depth the image points keep (the camera's depth is rough and flat). */
  imageDepth?: number;
}

const SIZE = 0.15;
/** Hand size in meters, for the world points. */
const METERS = 0.09;

/**
 * One hand holding an imaginary cube: palms facing each other, right hand on the right.
 * `turn` rotates the hand about its wrist. Returns the camera's two views of it: image
 * points (the inverse of `toUser`) and world points in meters (the inverse of `worldToUser`).
 */
function holdingHand(
  side: Side,
  { at, turn = new Matrix4(), indexShift = 0, indexLift = 0, middleShift = 0, ringShift = 0, imageDepth = 1 }: Pose = {},
): AirHand {
  const mirror = side === 'left' ? -1 : 1;
  // Palm forward → palm facing the other hand.
  const face = new Matrix4().makeRotationY(deg(side === 'right' ? 90 : -90));
  const wrist = new Vector3(...(at ?? [side === 'right' ? 0.35 : -0.35, -0.1, 0]));
  const shape = RIGHT_HAND.map(([x, y, z], i) => {
    const v = new Vector3(x * mirror, y, z).applyMatrix4(face).applyMatrix4(turn);
    if (i === 8) {
      v.x += indexShift;
      v.y += indexLift;
    }
    if (i === 12) v.x += middleShift;
    if (i === 16) v.x += ringShift;
    return v;
  });
  return {
    image: shape.map((v) => {
      const u = v.clone().multiplyScalar(SIZE).add(wrist);
      return { x: 0.5 - u.x / ASPECT, y: 0.5 - u.y, z: (v.z * SIZE * imageDepth) / ASPECT };
    }),
    world: shape.map((v) => ({ x: -v.x * METERS, y: -v.y * METERS, z: v.z * METERS })),
  };
}

const pair = (left: Pose = {}, right: Pose = {}) => ({ left: holdingHand('left', left), right: holdingHand('right', right) });

/** Run frames at 30 fps; returns the tricks fired per frame and the final step. */
function play(frames: Record<Side, AirHand | null>[], start: AirState = INITIAL_AIR) {
  let state = start;
  const tricks: string[] = [];
  let last = stepAir(state, { left: null, right: null }, 0, ASPECT);
  frames.forEach((hands, i) => {
    last = stepAir(state, hands, i / 30, ASPECT);
    state = last.state;
    tricks.push(...last.tricks.map((x) => x.trick));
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
    expect(held.holding).toBe(true);
  });

  it('a moment of the palms turning away does not drop the grip; turning away for longer does', () => {
    const away = pair({ turn: rotY(90) }, { turn: rotY(-90) });
    expect(play([...hold(), ...Array(RELEASE_FRAMES - 1).fill(away), ...hold(1)]).last.holding).toBe(true);
    expect(play([...hold(), ...Array(RELEASE_FRAMES).fill(away)]).last.holding).toBe(false);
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

  it('reads a wrist roll even when the camera image has no depth', () => {
    const flat = (pose: Pose = {}) => ({ left: holdingHand('left', { imageDepth: 0 }), right: holdingHand('right', { ...pose, imageDepth: 0 }) });
    expect(play([flat(), flat(), flat(), flat(), flat({ turn: rotX(-35) })]).tricks).toEqual(['R']);
  });

  it('a small roll does nothing', () => {
    expect(play([...hold(), pair({}, { turn: rotX(-12) })]).tricks).toEqual([]);
  });

  it('turns once per roll, and again only after the wrist comes back', () => {
    const rolled = pair({}, { turn: rotX(-40) });
    expect(play([...hold(), rolled, rolled, rolled]).tricks).toEqual(['R']);
    expect(play([...hold(), rolled, pair({}, { turn: rotX(-5) }), rolled]).tricks).toEqual(['R', 'R']);
    // Coming back is not R′.
    expect(play([...hold(), rolled, pair()]).tricks).toEqual(['R']);
  });

  it('holding still keeps the cube still: both hands turning together turn nothing', () => {
    for (const both of [pair({ turn: rotX(-40) }, { turn: rotX(-40) }), pair({ turn: rotY(30) }, { turn: rotY(30) })]) {
      const { tricks, last } = play([...hold(), both]);
      expect(tricks).toEqual([]);
      expect(last.holding).toBe(true);
    }
  });

  it('right index flicking left is U, left index flicking right is U′', () => {
    expect(play([...hold(), pair({}, { indexShift: -0.5 })]).tricks).toEqual(['U']);
    expect(play([...hold(), pair({ indexShift: 0.5 })]).tricks).toEqual(["U'"]);
  });

  it('middle and ring fingers push the 2nd and 3rd rows: right E′ and D′, left E and D', () => {
    // A finger drags its neighbours part of the way; the one that flicked moves furthest.
    expect(play([...hold(), pair({}, { middleShift: -0.5, indexShift: -0.15, ringShift: -0.2 })]).tricks).toEqual(["E'"]);
    expect(play([...hold(), pair({}, { ringShift: -0.5, middleShift: -0.25 })]).tricks).toEqual(["D'"]);
    expect(play([...hold(), pair({ middleShift: 0.5, ringShift: 0.2 })]).tricks).toEqual(['E']);
    expect(play([...hold(), pair({ ringShift: 0.5, middleShift: 0.25 })]).tricks).toEqual(['D']);
  });

  it('middle and ring sweeping together turn nothing; with the index sweeping too, it is the top row', () => {
    expect(play([...hold(), pair({}, { middleShift: -0.5, ringShift: -0.45 })]).tricks).toEqual([]);
    // A real index flick drags the middle finger about as far: the index row is the default.
    expect(play([...hold(), pair({}, { indexShift: -0.5, middleShift: -0.5, ringShift: -0.5 })]).tricks).toEqual(['U']);
  });

  it('either index flicking up is M′, down is M', () => {
    expect(play([...hold(), pair({}, { indexLift: 0.5 })]).tricks).toEqual(["M'"]);
    expect(play([...hold(), pair({ indexLift: -0.5 })]).tricks).toEqual(['M']);
  });

  it('a diagonal flick is neither U nor M', () => {
    expect(play([...hold(), pair({}, { indexShift: -0.4, indexLift: 0.4 })]).tricks).toEqual([]);
  });

  it('says which hand made each turn', () => {
    const r = play([...hold(), pair({ indexLift: -0.5 })]);
    expect(r.last.tricks).toEqual([{ trick: 'M', hand: 'left' }]);
  });

  it('a finger moving the other way, or slowly, does nothing', () => {
    expect(play([...hold(), pair({}, { indexShift: 0.5 })]).tricks).toEqual([]);
    // 0.6 hand sizes a second: a drift, not a flick.
    const slow = Array.from({ length: 30 }, (_, i) => pair({}, { indexShift: -0.02 * (i + 1) }));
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
const PHYSICAL: Record<Trick, { side: 'right' | 'left' | 'up' | 'down' | 'middle' | 'equator'; about: 'right' | 'up'; quarters: number }> = {
  R: { side: 'right', about: 'right', quarters: -1 }, // front of the right layer goes up
  "R'": { side: 'right', about: 'right', quarters: 1 },
  L: { side: 'left', about: 'right', quarters: 1 }, // front of the left layer goes down
  "L'": { side: 'left', about: 'right', quarters: -1 },
  U: { side: 'up', about: 'up', quarters: -1 }, // front of the top layer goes left
  "U'": { side: 'up', about: 'up', quarters: 1 },
  D: { side: 'down', about: 'up', quarters: 1 }, // front of the bottom layer goes right
  "D'": { side: 'down', about: 'up', quarters: -1 },
  E: { side: 'equator', about: 'up', quarters: 1 }, // front of the middle row goes right
  "E'": { side: 'equator', about: 'up', quarters: -1 },
  M: { side: 'middle', about: 'right', quarters: 1 }, // front of the middle layer goes down
  "M'": { side: 'middle', about: 'right', quarters: -1 },
};

describe('trickMove', () => {
  it('makes the named move when the cube is seen from the front', () => {
    for (const trick of ['R', "R'", 'L', "L'", 'U', "U'", 'E', "E'", 'D', "D'", 'M', "M'"] as const) {
      expect(formatMove(trickMove(trick, [1, 0, 0], [0, 1, 0]))).toBe(trick);
    }
  });

  it('turns the face on that side of the screen after the cube is turned around', () => {
    // Turned a quarter to the left (y): the old front is on the right.
    expect(formatMove(trickMove('R', [0, 0, 1], [0, 1, 0]))).toBe('F');
    // Tipped toward you (x): the old front is on top.
    expect(formatMove(trickMove('U', [1, 0, 0], [0, 0, 1]))).toBe('F');
    // Turned a quarter to the left, the middle layer between the hands is S.
    expect(trickMove('M', [0, 0, 1], [0, 1, 0]).face).toBe('S');
    // Tipped toward you, the bottom row is the old back and the middle row is S.
    expect(trickMove('D', [1, 0, 0], [0, 0, 1]).face).toBe('B');
    expect(trickMove('E', [1, 0, 0], [0, 0, 1]).face).toBe('S');
  });

  it('matches the physical turn in all 24 orientations', () => {
    for (const [right, up] of VIEWS) {
      for (const trick of Object.keys(PHYSICAL) as Trick[]) {
        const { side, about, quarters } = PHYSICAL[trick];
        const move = trickMove(trick, right, up);
        const { axis, layer } = LAYERS[move.face];
        if (side === 'middle' || side === 'equator') {
          // The middle layer between the screen's left and right (or top and bottom)...
          expect(layer).toBe(0);
          expect((side === 'middle' ? right : up)[axis]).not.toBe(0);
        } else {
          const sideDir = { right, left: right.map((v) => -v), up, down: up.map((v) => -v) }[side];
          // The layer on that side of the screen...
          expect(sideDir[axis] * layer).toBe(1);
        }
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
  const shapeOf = (h: AirHand) => Float32Array.from(h.world.flatMap((p) => worldToUser(p).toArray()));
  const palmAt = (h: AirHand, side: Side) => handPose(h, ASPECT, side).palm;
  const scene = (pts: Float32Array, p: Placement, i: number) =>
    new Vector3(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]).sub(palmOf(pts)).multiplyScalar(p.scale).add(p.at);

  it('puts holding palms on the sides of the cube, however far apart the hands are', () => {
    for (const gap of [0.25, 0.4, 0.6]) {
      const left = holdingHand('left', { at: [-gap, -0.1, 0] });
      const right = holdingHand('right', { at: [gap, -0.1, 0] });
      const l = placement(shapeOf(left), palmAt(left, 'left'), palmAt(right, 'right'), true);
      const r = placement(shapeOf(right), palmAt(right, 'right'), palmAt(left, 'left'), true);
      expect(l.at.distanceTo(r.at)).toBeCloseTo(GRIP_SPAN);
      expect(l.at.x).toBeLessThan(0);
      expect(l.at.clone().add(r.at).length()).toBeCloseTo(0);
    }
  });

  it('reaches the cube outline, which is wider seen corner-on', () => {
    expect(cubeReach(new Vector3(1, 0, 0))).toBeCloseTo(GRIP_SPAN / 2);
    expect(cubeReach(new Vector3(1, 0, 1))).toBeCloseTo(1.5 * Math.SQRT2 + (GRIP_SPAN - 3) / 2);
    const left = holdingHand('left');
    const right = holdingHand('right');
    expect(placement(shapeOf(right), palmAt(right, 'right'), palmAt(left, 'left'), true, () => 2).at.x).toBeCloseTo(2);
  });

  it('draws hands at a fixed size, keeping their shape, and shows a wrist roll', () => {
    const still = holdingHand('right');
    const rolled = holdingHand('right', { turn: rotX(-40), imageDepth: 0 });
    for (const h of [still, rolled]) {
      const pts = shapeOf(h);
      const p = placement(pts, palmAt(h, 'right'), null, false);
      expect(scene(pts, p, 0).distanceTo(scene(pts, p, 9))).toBeCloseTo(HAND_SIZE);
    }
    // The rolled hand's fingers lean away from the user, even though the image has no depth.
    const tipZ = (h: AirHand) => worldToUser(h.world[12]).z - worldToUser(h.world[0]).z;
    expect(tipZ(rolled)).toBeLessThan(tipZ(still) - 0.03);
  });

  it('shows free hands where they are, in front of the cube', () => {
    const right = holdingHand('right');
    const p = placement(shapeOf(right), palmAt(right, 'right'), null, false);
    expect(p.at.x).toBeGreaterThan(0);
    expect(p.at.z).toBeGreaterThan(1);
  });
});

describe('repositioning with a fist', () => {
  const P = { x: 0.5, y: 0.5 };
  const open = { pinch: 1, curl: 1.3, cursor: P, palm: P };
  const fist = { pinch: 0.2, curl: 0.4, cursor: P, palm: { x: 0.4, y: 0.6 } };
  const cupped = { pinch: 0.2, curl: 1.0, cursor: P, palm: P }; // wrapped around the cube, thumb near index

  function run(frames: Record<Side, typeof open | null>[]) {
    let state: FistState = INITIAL_FISTS;
    return frames.map((hands, i) => {
      const r = stepFists(state, hands, i / 30);
      state = r.state;
      return r.events.map((e) => `${e.hand}:${e.type}`).join(' ');
    });
  }

  it('either hand closing into a fist grabs the cube at the palm, opening lets go', () => {
    expect(run([{ left: fist, right: open }, { left: fist, right: open }, { left: open, right: open }])).toEqual([
      '',
      'left:down',
      'left:up',
    ]);
    expect(run([{ left: open, right: fist }, { left: open, right: fist }])[1]).toBe('right:down');
  });

  it('a hand wrapped around the cube is not a grab', () => {
    expect(run([{ left: cupped, right: cupped }, { left: cupped, right: cupped }, { left: cupped, right: cupped }])).toEqual([
      '',
      '',
      '',
    ]);
  });

  it('only the first fist moves the cube until it opens', () => {
    expect(
      run([
        { left: fist, right: open },
        { left: fist, right: open }, // left grabs
        { left: fist, right: fist },
        { left: fist, right: fist }, // right closes too: ignored
        { left: open, right: fist }, // left lets go
      ]),
    ).toEqual(['', 'left:down', 'left:move', 'left:move', 'left:up']);
  });
});
