import { Matrix4, Quaternion, Vector3 } from 'three';
import { LAYERS, type Face, type Move } from '../../core/moves';
import {
  INITIAL_GESTURE,
  stepGesture,
  type GestureState,
  type HandEvent,
  type HandFrame,
  type Landmark,
} from './gestureMath';

/*
 * "Air cube": hold your hands as if a cube were between them and turn it with finger tricks.
 *
 * Everything here works in user space, in units of the camera image height:
 * x to the user's right, y up, z toward the user (away from the camera). That is the
 * same frame as the 3D view's camera, so a hand turning about x turns the cube about
 * the screen's x.
 */

/** A wrist must roll this far (radians) from the holding pose to turn a side layer. */
export const ROLL_TURN = (20 * Math.PI) / 180;
/** ...and come back within this before it can turn again. */
export const ROLL_REARM = (10 * Math.PI) / 180;
/** A fingertip must sweep this many hand sizes across... */
export const FLICK_DISTANCE = 0.35;
/** ...within this many seconds to flick its layer. */
export const FLICK_WINDOW_S = 0.2;
/** Time before the same finger can flick again. */
export const FLICK_COOLDOWN_S = 0.35;
/** How directly the palms must face each other (cosine) to hold the cube, and to keep holding it. */
export const FACING_HOLD = 0.25;
export const FACING_RELEASE = 0.1;
/**
 * Frames the holding pose must show before the cube is held, and frames in a row without it
 * to let go: slow to let go, so tracking noise or a quick trick never drops the grip.
 */
export const HOLD_FRAMES = 3;
export const RELEASE_FRAMES = 15;
/** How long a hand may vanish while holding (fast finger tricks can lose it for a moment). */
export const AIR_LOST_GRACE_S = 0.5;

export type Side = 'left' | 'right';
/** The finger tricks, named after the move they make when the cube is seen from the front. */
export type Trick = 'R' | "R'" | 'L' | "L'" | 'U' | "U'" | 'E' | "E'" | 'D' | "D'" | 'M' | "M'";
/** The fingers that flick a row, top to bottom: index the top layer, middle the middle, ring the bottom. */
export const FINGERS = ['index', 'middle', 'ring'] as const;
export type Finger = (typeof FINGERS)[number];
/** What each finger's sideways flick turns, by hand: each pushes its row toward the other hand. */
export const FINGER_TRICKS: Record<Side, Record<Finger, Trick>> = {
  right: { index: 'U', middle: "E'", ring: "D'" },
  left: { index: "U'", middle: 'E', ring: 'D' },
};
/** A trick and the hand that made it. */
export interface HandTrick {
  trick: Trick;
  hand: Side;
}
/** A flick must point this much more one way than the other to count (sideways U or up/down M). */
const FLICK_DOMINANCE = 1.2;
/**
 * Fingers drag their neighbours along (the ring finger hardly moves alone), so a middle or
 * ring flick must sweep this much further than any other finger of that hand. Otherwise the
 * flick is the index's: a real index flick drags the middle finger nearly as far, sometimes
 * further, and holding the index to this margin made top-row turns unreliable.
 */
export const FINGER_DOMINANCE = 1.4;

const WRIST = 0;
const INDEX_KNUCKLE = 5;
const MIDDLE_KNUCKLE = 9;
const PINKY_KNUCKLE = 17;
const TIP: Record<Finger, number> = { index: 8, middle: 12, ring: 16 };
const PALM = [0, 5, 9, 13, 17];

/** Camera landmark to user space. `aspect` is the image's width / height. */
export function toUser(p: Landmark, aspect: number): Vector3 {
  return new Vector3((0.5 - p.x) * aspect, 0.5 - p.y, (p.z ?? 0) * aspect);
}

/** World landmark (meters, same axes as the image) to user-space axes, still in meters. */
export function worldToUser(p: Landmark): Vector3 {
  return new Vector3(-p.x, -p.y, p.z ?? 0);
}

/**
 * One tracked hand. The image points say where the hand is; their depth is rough and too
 * flat, so a wrist rolling toward or away from the camera barely shows in them. The world
 * points have real depth, so the hand's angle and shape come from those.
 */
export interface AirHand {
  image: readonly Landmark[];
  world: readonly Landmark[];
}

export interface HandPose {
  /** Orientation: columns are the hand's pinky-ward side, finger direction and palm normal. */
  basis: Matrix4;
  /** Palm normal: the way the palm faces. */
  normal: Vector3;
  palm: Vector3;
  /** Index, middle and ring fingertips relative to the palm center, in hand sizes. */
  tips: Record<Finger, Vector3>;
}

/**
 * Pose of one hand. `side` says which hand it is: the palm normal is the cross product of
 * the knuckle line and the finger direction, and that product flips between a right and a
 * left hand, so the side is needed to make it point out of the palm for both.
 */
export function handPose(hand: AirHand, aspect: number, side: Side): HandPose {
  const p = (i: number) => worldToUser(hand.world[i]);
  const wrist = p(WRIST);
  const up = p(MIDDLE_KNUCKLE).sub(wrist);
  const size = up.length() || 1e-6;
  up.normalize();
  // Thumb side to pinky side; on a right hand palm-forward that points to the user's right.
  const across = p(PINKY_KNUCKLE).sub(p(INDEX_KNUCKLE));
  const normal = (side === 'right' ? new Vector3().crossVectors(across, up) : new Vector3().crossVectors(up, across))
    .normalize()
    .negate();
  const x = new Vector3().crossVectors(up, normal).normalize();
  const center = PALM.reduce((s, i) => s.add(p(i)), new Vector3()).divideScalar(PALM.length);
  const palm = PALM.reduce((s, i) => s.add(toUser(hand.image[i], aspect)), new Vector3()).divideScalar(PALM.length);
  return {
    basis: new Matrix4().makeBasis(x, up, normal),
    normal,
    palm,
    tips: {
      index: p(TIP.index).sub(center).divideScalar(size),
      middle: p(TIP.middle).sub(center).divideScalar(size),
      ring: p(TIP.ring).sub(center).divideScalar(size),
    },
  };
}

/** Rotation from pose `from` to pose `to`, as a rotation vector (axis × angle) in user space. */
export function rotationBetween(from: Matrix4, to: Matrix4): Vector3 {
  const m = to.clone().multiply(from.clone().transpose());
  const q = new Quaternion().setFromRotationMatrix(m);
  if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
  const s = Math.sqrt(1 - Math.min(1, q.w * q.w));
  const angle = 2 * Math.acos(Math.min(1, q.w));
  return s < 1e-6 ? new Vector3() : new Vector3(q.x, q.y, q.z).multiplyScalar(angle / s);
}

/** Per axis: the part of two rotations they share (same direction, the smaller of the two). */
function shared(a: Vector3, b: Vector3): Vector3 {
  const one = (u: number, v: number) => (Math.sign(u) === Math.sign(v) ? Math.sign(u) * Math.min(Math.abs(u), Math.abs(v)) : 0);
  return new Vector3(one(a.x, b.x), one(a.y, b.y), one(a.z, b.z));
}

/** How directly two palms face each other: the smaller of the two cosines. */
export function facing(left: HandPose, right: HandPose): number {
  const across = right.palm.clone().sub(left.palm).normalize();
  return Math.min(left.normal.dot(across), -right.normal.dot(across));
}

interface TrailPoint {
  t: number;
  roll: number;
  tips: Record<Finger, { x: number; y: number }>;
}

const trailPoint = (pose: HandPose, t: number, roll: number): TrailPoint => ({
  t,
  roll,
  tips: {
    index: { x: pose.tips.index.x, y: pose.tips.index.y },
    middle: { x: pose.tips.middle.x, y: pose.tips.middle.y },
    ring: { x: pose.tips.ring.x, y: pose.tips.ring.y },
  },
});

interface HandTrack {
  /** Orientation when the cube was grabbed. */
  rest: Matrix4;
  /** False after a wrist turn until the wrist comes back. */
  armed: boolean;
  /** Recent fingertip positions, with the wrist's roll at each, for flicks. */
  trail: TrailPoint[];
  /** Time of the last flick. */
  flickAt: number;
}

export interface AirState {
  holding: boolean;
  /** Frames the holding pose has shown (while not holding) or been missing (while holding). */
  frames: number;
  lostAt: number | null;
  left: HandTrack | null;
  right: HandTrack | null;
  /** Last known poses, kept through a short loss. */
  poses: Record<Side, HandPose> | null;
}

export const INITIAL_AIR: AirState = { holding: false, frames: 0, lostAt: null, left: null, right: null, poses: null };

export interface AirMeters {
  /** How directly the palms face each other, or null without two hands. */
  facing: number | null;
  /** Each wrist's own roll about the screen's x axis (radians), apart from the whole cube's turn. */
  roll: Record<Side, number>;
  /** Each hand's biggest fingertip sweep across the flick window, in hand sizes (toward the other hand, or up/down). */
  flick: Record<Side, number>;
}

export interface AirStep {
  state: AirState;
  tricks: HandTrick[];
  holding: boolean;
  meters: AirMeters;
}

const track = (pose: HandPose, t: number): HandTrack => ({
  rest: pose.basis.clone(),
  armed: true,
  trail: [trailPoint(pose, t, 0)],
  flickAt: -Infinity,
});

const NO_METERS = (f: number | null): AirMeters => ({ facing: f, roll: { left: 0, right: 0 }, flick: { left: 0, right: 0 } });

/**
 * Advance the air cube by one camera frame. `hands` holds each hand's landmarks, or null
 * when it is not seen. Returns the finger tricks that fired. Holding keeps the cube still:
 * hands are never perfectly steady, so letting their shared turn move the cube made it
 * wobble. Repositioning is done with a fist (`stepFists`).
 */
export function stepAir(
  state: AirState,
  hands: Record<Side, AirHand | null>,
  t: number,
  aspect: number,
): AirStep {
  const seen = hands.left && hands.right;
  let poses: Record<Side, HandPose> | null = seen
    ? { left: handPose(hands.left!, aspect, 'left'), right: handPose(hands.right!, aspect, 'right') }
    : null;

  // Not holding: wait for both palms to face each other for a few frames.
  if (!state.holding) {
    if (!poses) return { state: { ...INITIAL_AIR }, tricks: [], holding: false, meters: NO_METERS(null) };
    const f = facing(poses.left, poses.right);
    const frames = f > FACING_HOLD ? state.frames + 1 : 0;
    if (frames < HOLD_FRAMES) return { state: { ...INITIAL_AIR, frames }, tricks: [], holding: false, meters: NO_METERS(f) };
    return {
      state: { holding: true, frames: 0, lostAt: null, left: track(poses.left, t), right: track(poses.right, t), poses },
      tricks: [],
      holding: true,
      meters: NO_METERS(f),
    };
  }

  // Holding: a hand lost briefly keeps its last pose; for longer, the cube is let go.
  let lostAt: number | null = null;
  if (!poses) {
    lostAt = state.lostAt ?? t;
    if (t - lostAt > AIR_LOST_GRACE_S || !state.poses) {
      return { state: { ...INITIAL_AIR }, tricks: [], holding: false, meters: NO_METERS(null) };
    }
    poses = state.poses;
  }
  const f = facing(poses.left, poses.right);
  const frames = f < FACING_RELEASE ? state.frames + 1 : 0;
  if (frames >= RELEASE_FRAMES) return { state: { ...INITIAL_AIR }, tricks: [], holding: false, meters: NO_METERS(f) };

  const left = { ...state.left! };
  const right = { ...state.right! };
  const turnL = rotationBetween(left.rest, poses.left.basis);
  const turnR = rotationBetween(right.rest, poses.right.basis);
  // What both hands do together (shifting the grip) is ignored; what one hand does beyond that is its own.
  const whole = shared(turnL, turnR);
  const roll = { left: turnL.x - whole.x, right: turnR.x - whole.x };
  const tricks: HandTrick[] = [];

  // Wrists: right rolls its fingers away for R, toward you for R'; left the other way round.
  for (const [side, tr, forward, back] of [
    ['right', right, "R'", 'R'],
    ['left', left, 'L', "L'"],
  ] as const) {
    const r = roll[side];
    if (tr.armed && Math.abs(r) > ROLL_TURN) {
      tricks.push({ trick: r > 0 ? forward : back, hand: side });
      tr.armed = false;
    } else if (!tr.armed && Math.abs(r) < ROLL_REARM) {
      tr.armed = true;
    }
  }

  // Finger flicks. Sideways, toward the other hand: each finger pushes its row (index the top,
  // middle the middle, ring the bottom; see FINGER_TRICKS). Up or down, either index: the
  // middle layer's front goes up (M') or down (M).
  const flick = { left: 0, right: 0 };
  if (lostAt === null) {
    for (const [side, tr, toward] of [
      ['right', right, -1],
      ['left', left, 1],
    ] as const) {
      tr.trail = [...tr.trail.filter((p) => t - p.t <= FLICK_WINDOW_S), trailPoint(poses[side], t, roll[side])];
      const first = tr.trail[0];
      const now = tr.trail[tr.trail.length - 1];
      const across = (f: Finger) => (now.tips[f].x - first.tips[f].x) * toward;
      const lift = (f: Finger) => now.tips[f].y - first.tips[f].y;
      // The finger that swept furthest toward the other hand, and how far the next one did.
      const [lead, next] = [...FINGERS].sort((a, b) => across(b) - across(a));
      const row: Finger = lead !== 'index' && across(lead) > FINGER_DOMINANCE * Math.max(0, across(next)) ? lead : 'index';
      flick[side] = Math.max(across(lead), Math.abs(lift('index')));
      // A wrist rolling back to rest sweeps the fingertips too: only a still wrist flicks.
      const wristStill = tr.trail.every((p) => Math.abs(p.roll) <= ROLL_REARM);
      const ready = t - tr.flickAt > FLICK_COOLDOWN_S && tr.armed && wristStill;
      let trick: Trick | null = null;
      const up = lift('index');
      if (Math.abs(up) > FLICK_DISTANCE && Math.abs(up) > FLICK_DOMINANCE * Math.abs(across('index'))) {
        trick = up > 0 ? "M'" : 'M';
      } else if (across(row) > FLICK_DISTANCE && across(row) > FLICK_DOMINANCE * Math.abs(lift(row))) {
        trick = FINGER_TRICKS[side][row];
      }
      if (trick && ready) {
        tricks.push({ trick, hand: side });
        tr.flickAt = t;
        tr.trail = [now];
      }
    }
  }

  return {
    state: { holding: true, frames, lostAt, left, right, poses },
    tricks,
    holding: true,
    meters: { facing: f, roll, flick },
  };
}

/* ---------- From a trick to a move, whatever way the cube is facing ---------- */

type V3 = readonly [number, number, number];
/** Which layer a trick turns: the one on that side of the screen, or the middle layer between the sides. */
type TrickSide = 'right' | 'left' | 'up' | 'down' | 'middle' | 'equator';

/**
 * Each trick as a physical turn in screen terms: which layer (the one on `side` of the
 * screen) and which way, as quarter turns about the screen direction `about` by the
 * right-hand rule. R: the right layer's front goes up. L: the left layer's front goes
 * down. U: the top layer's front goes left. Primes go the other way.
 */
const TRICKS: Record<Trick, { side: TrickSide; about: 'right' | 'up'; quarters: 1 | -1 }> = {
  R: { side: 'right', about: 'right', quarters: -1 },
  "R'": { side: 'right', about: 'right', quarters: 1 },
  L: { side: 'left', about: 'right', quarters: 1 },
  "L'": { side: 'left', about: 'right', quarters: -1 },
  U: { side: 'up', about: 'up', quarters: -1 },
  "U'": { side: 'up', about: 'up', quarters: 1 },
  // The rows below the top, their front going left for the primes, right without.
  E: { side: 'equator', about: 'up', quarters: 1 },
  "E'": { side: 'equator', about: 'up', quarters: -1 },
  D: { side: 'down', about: 'up', quarters: 1 },
  "D'": { side: 'down', about: 'up', quarters: -1 },
  // The middle layer between the hands: its front goes down for M, up for M'.
  M: { side: 'middle', about: 'right', quarters: 1 },
  "M'": { side: 'middle', about: 'right', quarters: -1 },
};

/** Middle slice across each axis: M across x, E across y, S across z. */
const SLICE_OF: Record<0 | 1 | 2, Face> = { 0: 'M', 1: 'E', 2: 'S' };

const FACE_OF: Record<string, Face> = { '0,1': 'R', '0,-1': 'L', '1,1': 'U', '1,-1': 'D', '2,1': 'F', '2,-1': 'B' };

/** The cube axis closest to a direction, and which way along it. */
function nearestAxis(v: V3): { axis: 0 | 1 | 2; sign: 1 | -1 } {
  const axis = ([0, 1, 2] as const).reduce((a, b) => (Math.abs(v[b]) > Math.abs(v[a]) ? b : a));
  return { axis, sign: v[axis] < 0 ? -1 : 1 };
}

/**
 * The move a trick makes, given the screen's right and up directions in cube coordinates
 * (from the camera). It turns whatever face is on that side of the screen right now, or for
 * M the middle layer between the left and right sides and for E the one between top and
 * bottom (whichever slice that is once the cube is turned).
 */
export function trickMove(trick: Trick, right: V3, up: V3): Move {
  const { side, about, quarters } = TRICKS[trick];
  const neg = (v: V3): V3 => [-v[0], -v[1], -v[2]];
  const toward: Record<'right' | 'left' | 'up' | 'down', V3> = { right, left: neg(right), up, down: neg(up) };
  const face =
    side === 'middle'
      ? SLICE_OF[nearestAxis(right).axis]
      : side === 'equator'
        ? SLICE_OF[nearestAxis(up).axis]
        : (({ axis, sign }) => FACE_OF[`${axis},${sign}`])(nearestAxis(toward[side]));
  // Quarter turns about the face's positive axis, then in the face's own clockwise sense.
  const turnAxis = nearestAxis(about === 'right' ? right : up);
  const positive = quarters * turnAxis.sign;
  return { face, amount: (positive * LAYERS[face].sign) as 1 | -1 };
}

/* ---------- Where the on-screen hands go ---------- */

/** Palm to palm while holding the cube face-on, in scene units: it is 3 wide, palms rest just outside. */
export const GRIP_SPAN = 3.3;
/** Half the cube's width and the gap left for the palm, in scene units. */
const CUBE_HALF = 1.5;
const PALM_GAP = (GRIP_SPAN - 2 * CUBE_HALF) / 2;

/**
 * How far from the cube's center its outline is in a direction (given in cube coordinates),
 * plus room for the palm: the cube looks wider corner-on than face-on.
 */
export function cubeReach(dir: Vector3): number {
  const d = dir.clone().normalize();
  return CUBE_HALF * (Math.abs(d.x) + Math.abs(d.y) + Math.abs(d.z)) + PALM_GAP;
}
/** Wrist to middle knuckle on screen, in scene units: a hand about as tall as the cube. */
export const HAND_SIZE = 1.5;
/** Scene units per image height for where free hands are. */
export const FREE_SCALE = 6;
/** Free hands float this far in front of the cube (toward the user), in scene units. */
export const FREE_DEPTH = 2.2;

const PALM_POINTS = [0, 5, 9, 13, 17];
const pt = (p: ArrayLike<number>, i: number) => new Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);

/** Palm center of a hand from its flattened user-space points. */
export function palmOf(points: ArrayLike<number>): Vector3 {
  return PALM_POINTS.reduce((c, i) => c.add(pt(points, i)), new Vector3()).divideScalar(PALM_POINTS.length);
}

export interface Placement {
  /** Where the palm center goes, in the scene (camera frame, cube center at the origin). */
  at: Vector3;
  /** Scene units per unit of the hand's shape, for drawing it around its palm. */
  scale: number;
}

/**
 * Where to draw one hand: each point p of its `shape` (world points in user-space axes)
 * goes to `at + (p - palmOf(shape)) * scale`. Hands are drawn at a fixed size, so they look
 * like hands whatever the distance from the camera. `palm` and `otherPalm` are where the
 * palms are in the picture (user space). Free hands appear there, in front of the cube.
 * Holding hands have their palms on the cube's outline, in the direction they are from each
 * other; `reach` gives that distance for a direction in the scene (by default, face-on).
 */
export function placement(
  shape: ArrayLike<number>,
  palm: Vector3,
  otherPalm: Vector3 | null,
  holding: boolean,
  reach: (dir: Vector3) => number = () => GRIP_SPAN / 2,
): Placement {
  const size = pt(shape, 0).distanceTo(pt(shape, 9)) || 1e-6;
  const scale = HAND_SIZE / size;
  if (holding && otherPalm) {
    const dir = palm.clone().sub(otherPalm).normalize();
    return { at: dir.multiplyScalar(reach(dir)), scale };
  }
  return { at: palm.clone().multiplyScalar(FREE_SCALE).add(new Vector3(0, 0, FREE_DEPTH)), scale };
}

/* ---------- Repositioning with a fist ---------- */

export interface FistState {
  left: GestureState;
  right: GestureState;
  /** The hand whose fist is moving the cube, or null. */
  owner: Side | null;
}

export const INITIAL_FISTS: FistState = { left: INITIAL_GESTURE, right: INITIAL_GESTURE, owner: null };

/**
 * Either hand closed into a fist grabs the cube to reposition it: moving the fist turns
 * the view, opening it lets go. Only the first fist counts until it opens. Pinches mean
 * nothing here, so a hand wrapped around the imaginary cube never grabs by accident.
 */
export function stepFists(
  state: FistState,
  hands: Record<Side, HandFrame | null>,
  t: number,
): { state: FistState; events: HandEvent[] } {
  let owner = state.owner;
  const next: FistState = { left: state.left, right: state.right, owner };
  const events: HandEvent[] = [];
  for (const id of ['left', 'right'] as const) {
    const hand = hands[id];
    const r = stepGesture(state[id], hand && { ...hand, pinch: Infinity }, t);
    next[id] = r.state;
    for (const e of r.events) {
      if (e.grip !== 'fist') continue;
      if (e.type === 'down') {
        if (owner === null) {
          owner = id;
          events.push({ ...e, hand: id });
        }
      } else if (owner === id) {
        events.push({ ...e, hand: id });
        if (e.type === 'up') owner = null;
      }
    }
  }
  next.owner = owner;
  return { state: next, events };
}
