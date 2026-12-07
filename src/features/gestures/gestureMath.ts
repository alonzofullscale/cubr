/** A hand landmark in camera-image coordinates: x and y from 0 to 1, origin top-left. */
export interface Landmark {
  x: number;
  y: number;
  z?: number;
}

/** A point in viewport coordinates: x and y from 0 to 1, origin top-left. */
export interface Point {
  x: number;
  y: number;
}

// MediaPipe hand landmark indices.
const WRIST = 0;
const THUMB_TIP = 4;
const INDEX_TIP = 8;
const PALM = [0, 5, 9, 13, 17]; // wrist and the four knuckles
const MIDDLE_KNUCKLE = 9;
const CURL_TIPS = [12, 16, 20]; // middle, ring and little fingertips

/**
 * Pinch closes below this fraction of the hand size and opens above the second one.
 * MediaPipe's fingertip points sit at the tip centers, so touching pads still read
 * about 0.2–0.35 apart, more when the palm tilts away and looks shorter.
 */
export const PINCH_CLOSE = 0.4;
export const PINCH_OPEN = 0.6;
/**
 * Fist closes when the middle, ring and little fingertips come within this many hand
 * sizes of the palm center, and opens again above the second value. An open hand reads
 * about 1.2–1.4; a pinch with relaxed fingers stays well above the fist range.
 */
export const FIST_CLOSE = 0.55;
export const FIST_OPEN = 0.75;
/** Consecutive frames a new grip must hold before it counts. */
export const CONFIRM_FRAMES = 2;
/** How long a hand may vanish mid-grip before the grip is released. */
export const LOST_GRACE_S = 0.2;
/** Fraction of the camera frame, centered, that maps onto the whole viewport. */
export const ACTIVE_AREA = 0.7;

const dist = (a: Landmark, b: Landmark) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const mean = (ps: Landmark[]): Landmark => ({
  x: ps.reduce((s, p) => s + p.x, 0) / ps.length,
  y: ps.reduce((s, p) => s + p.y, 0) / ps.length,
});

export interface HandFeatures {
  /** Thumb-index distance in hand sizes, so it does not depend on distance from the camera. */
  pinch: number;
  /** Mean distance of the middle, ring and little fingertips from the palm center, in hand sizes. */
  curl: number;
  /** Midpoint of thumb and index tips in viewport coordinates (mirrored, active area applied). */
  cursor: Point;
  /** Palm center in viewport coordinates: the grab point of a fist. */
  palm: Point;
  /** Wrist position across the mirrored picture, 0 (user's left) to 1 (user's right). */
  side: number;
}

/** Camera point to viewport point: mirrored, with the active area stretched to fill. */
export function toViewport(p: Landmark): Point {
  const margin = (1 - ACTIVE_AREA) / 2;
  return {
    x: clamp01((1 - p.x - margin) / ACTIVE_AREA),
    y: clamp01((p.y - margin) / ACTIVE_AREA),
  };
}

export function handFeatures(landmarks: readonly Landmark[]): HandFeatures {
  const size = dist(landmarks[WRIST], landmarks[MIDDLE_KNUCKLE]) || 1e-6;
  const thumb = landmarks[THUMB_TIP];
  const index = landmarks[INDEX_TIP];
  const palm = mean(PALM.map((i) => landmarks[i]));
  return {
    pinch: dist(thumb, index) / size,
    curl: CURL_TIPS.reduce((s, i) => s + dist(landmarks[i], palm), 0) / CURL_TIPS.length / size,
    cursor: toViewport(mean([thumb, index])),
    palm: toViewport(palm),
    side: 1 - landmarks[WRIST].x,
  };
}

/**
 * One Euro filter (Casiez et al. 2012): smooths hard when the signal is nearly still,
 * barely at all when it moves fast, so the cursor is steady without lagging.
 */
export class OneEuroFilter {
  private prev: number | null = null;
  private prevDeriv = 0;
  private prevT = 0;

  constructor(
    private minCutoff = 1.2,
    private beta = 8,
    private dCutoff = 1,
  ) {}

  private static alpha(cutoff: number, dt: number) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  filter(value: number, t: number): number {
    if (this.prev === null || t <= this.prevT) {
      this.prev = value;
      this.prevT = t;
      return value;
    }
    const dt = t - this.prevT;
    const deriv = (value - this.prev) / dt;
    const dAlpha = OneEuroFilter.alpha(this.dCutoff, dt);
    this.prevDeriv = dAlpha * deriv + (1 - dAlpha) * this.prevDeriv;
    const alpha = OneEuroFilter.alpha(this.minCutoff + this.beta * Math.abs(this.prevDeriv), dt);
    this.prev = alpha * value + (1 - alpha) * this.prev;
    this.prevT = t;
    return this.prev;
  }

  reset() {
    this.prev = null;
    this.prevDeriv = 0;
  }
}

/* ---------- One hand ---------- */

/** pinch: turns a layer. fist: grabs the whole cube to rotate it. */
export type Grip = 'pinch' | 'fist';
export type GesturePhase = 'none' | 'hover' | Grip;

/** What one hand looks like in one frame (cursor points already smoothed). */
export interface HandFrame {
  pinch: number;
  curl: number;
  cursor: Point;
  palm: Point;
}

export interface GestureState {
  phase: GesturePhase;
  /** Grip seen in recent frames but not yet confirmed. */
  candidate: Grip | null;
  frames: number;
  /** Time the hand disappeared while gripping, or null. */
  lostAt: number | null;
  /** Where this hand points: the pinch point, or the palm while in a fist. */
  cursor: Point | null;
}

export type GestureEvent =
  | { type: 'down'; grip: Grip; at: Point }
  | { type: 'move'; grip: Grip; at: Point }
  | { type: 'up'; grip: Grip };

export const INITIAL_GESTURE: GestureState = { phase: 'none', candidate: null, frames: 0, lostAt: null, cursor: null };

/** The grip a hand shows this frame. A fist also closes thumb and index, so it is checked first. */
function gripOf(hand: HandFrame, current: GesturePhase): Grip | null {
  const fist = hand.curl < (current === 'fist' ? FIST_OPEN : FIST_CLOSE);
  if (fist) return 'fist';
  if (current === 'fist') return null;
  return hand.pinch < (current === 'pinch' ? PINCH_OPEN : PINCH_CLOSE) ? 'pinch' : null;
}

const pointOf = (hand: HandFrame, grip: Grip | null) => (grip === 'fist' ? hand.palm : hand.cursor);

/**
 * Advance one hand by one camera frame. `hand` is null when it is not seen.
 * Returns the new state and the down/move/up events for its grip.
 */
export function stepGesture(
  state: GestureState,
  hand: HandFrame | null,
  t: number,
): { state: GestureState; events: GestureEvent[] } {
  const gripping = state.phase === 'pinch' || state.phase === 'fist' ? state.phase : null;

  if (!hand) {
    if (!gripping) return { state: { ...INITIAL_GESTURE }, events: [] };
    const lostAt = state.lostAt ?? t;
    if (t - lostAt > LOST_GRACE_S) return { state: { ...INITIAL_GESTURE }, events: [{ type: 'up', grip: gripping }] };
    return { state: { ...state, lostAt }, events: [] };
  }

  const grip = gripOf(hand, state.phase);

  // Holding a grip: keep it while it lasts.
  if (gripping && grip === gripping) {
    const at = pointOf(hand, grip);
    return { state: { ...state, lostAt: null, cursor: at }, events: [{ type: 'move', grip, at }] };
  }

  // Not holding (or the grip just ended): a new grip must show for a few frames.
  const events: GestureEvent[] = gripping ? [{ type: 'up', grip: gripping }] : [];
  const frames = grip && grip === state.candidate ? state.frames + 1 : grip ? 1 : 0;
  if (grip && frames >= CONFIRM_FRAMES) {
    const at = pointOf(hand, grip);
    events.push({ type: 'down', grip, at });
    return { state: { phase: grip, candidate: grip, frames, lostAt: null, cursor: at }, events };
  }
  return {
    state: { phase: 'hover', candidate: grip, frames, lostAt: null, cursor: hand.cursor },
    events,
  };
}

/* ---------- Two hands ---------- */

export type HandId = 'left' | 'right';
export type HandEvent = GestureEvent & { hand: HandId };

export interface HandsState {
  left: GestureState;
  right: GestureState;
  /** Hands seen in the last frame. */
  count: number;
}

export const INITIAL_HANDS: HandsState = { left: INITIAL_GESTURE, right: INITIAL_GESTURE, count: 0 };

/**
 * Which hand is which, by where it is in the mirrored picture (the model's own left/right
 * label flips with a mirrored camera). A hand on its own keeps the slot it already had.
 */
export function assignHands<T extends { side: number }>(
  hands: readonly T[],
  prev: HandsState,
): Record<HandId, T | null> {
  if (hands.length === 0) return { left: null, right: null };
  if (hands.length === 1) {
    const sticky: HandId | null =
      prev.left.phase !== 'none' && prev.right.phase === 'none'
        ? 'left'
        : prev.right.phase !== 'none' && prev.left.phase === 'none'
          ? 'right'
          : null;
    const id = sticky ?? (hands[0].side < 0.5 ? 'left' : 'right');
    return id === 'left' ? { left: hands[0], right: null } : { left: null, right: hands[0] };
  }
  const [a, b] = [...hands].sort((p, q) => p.side - q.side);
  return { left: a, right: b };
}

/**
 * Advance both hands by one frame. Both hands turn layers with a pinch. A fist grabs the
 * whole cube, but only on `rotateHand` (or on a hand that is alone). While a fist holds
 * the cube, pinches are released and ignored until they pinch again.
 */
export function stepHands(
  state: HandsState,
  hands: readonly (HandFrame & { side: number })[],
  t: number,
  rotateHand: HandId,
): { state: HandsState; events: HandEvent[] } {
  const assigned = assignHands(hands, state);
  const next: HandsState = { left: state.left, right: state.right, count: hands.length };
  const pinchEvents: HandEvent[] = [];
  const fistEvents: HandEvent[] = [];

  for (const id of ['left', 'right'] as const) {
    const r = stepGesture(state[id], assigned[id], t);
    next[id] = r.state;
    const fistAllowed = id === rotateHand || hands.length === 1;
    for (const e of r.events) {
      if (e.grip === 'pinch') pinchEvents.push({ ...e, hand: id });
      else if (fistAllowed) fistEvents.push({ ...e, hand: id });
    }
  }

  const rotating = (['left', 'right'] as const).some(
    (id) => next[id].phase === 'fist' && (id === rotateHand || hands.length === 1),
  );
  if (!rotating) return { state: next, events: [...fistEvents, ...pinchEvents] };

  // A fist holds the cube: release pinches that were turning and drop the rest.
  const release: HandEvent[] = (['left', 'right'] as const)
    .filter((id) => state[id].phase === 'pinch' && fistEvents.some((e) => e.type === 'down'))
    .map((id) => ({ type: 'up', grip: 'pinch', hand: id }));
  return { state: next, events: [...fistEvents, ...release] };
}

/* ---------- Repositioning the cube by hand ---------- */

/**
 * A hand moves the cube at this fraction of the mouse's speed: hands move further and shake.
 * At 0.35, sweeping a fist across half the camera picture turned the cube only about 90°,
 * which felt sluggish; the dead zone below, not a low gain, keeps a resting fist still.
 */
export const ORBIT_GAIN = 0.6;
/** Pixels a grabbing hand must travel before the cube starts to turn, so it holds still at rest. */
export const ORBIT_DEAD_ZONE = 18;

export interface OrbitFilter {
  /** Start a new grab. */
  reset(): void;
  /** Movement of the hand in pixels to movement of the view in pixels (zero inside the dead zone). */
  step(dx: number, dy: number): [number, number];
}

/** Calms hand movement before it turns the view: a dead zone at the start of a grab, then a lower gain. */
export function createOrbitFilter(gain = ORBIT_GAIN, deadZone = ORBIT_DEAD_ZONE): OrbitFilter {
  let travel = 0;
  return {
    reset() {
      travel = 0;
    },
    step(dx, dy) {
      const d = Math.hypot(dx, dy);
      if (travel >= deadZone) return [dx * gain, dy * gain];
      travel += d;
      if (travel < deadZone || d === 0) return [0, 0];
      // Only the part past the dead zone counts.
      const past = (travel - deadZone) / d;
      return [dx * past * gain, dy * past * gain];
    },
  };
}
