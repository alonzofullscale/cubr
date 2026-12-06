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
const MIDDLE_KNUCKLE = 9;

/**
 * Pinch closes below this fraction of the hand size and opens above the second one.
 * MediaPipe's fingertip points sit at the tip centers, so touching pads still read
 * about 0.2–0.35 apart, more when the palm tilts away and looks shorter.
 */
export const PINCH_CLOSE = 0.4;
export const PINCH_OPEN = 0.6;
/** Consecutive closed frames needed before a pinch counts. */
export const PINCH_CONFIRM_FRAMES = 2;
/** How long the hand may vanish mid-pinch before the grab is released. */
export const LOST_GRACE_S = 0.2;
/** Fraction of the camera frame, centered, that maps onto the whole viewport. */
export const ACTIVE_AREA = 0.7;

const dist = (a: Landmark, b: Landmark) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export interface HandFeatures {
  /** Thumb-index distance divided by hand size, so it does not depend on distance from the camera. */
  pinch: number;
  /** Midpoint of thumb and index tips in viewport coordinates (mirrored, active area applied). */
  cursor: Point;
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
  return {
    pinch: dist(thumb, index) / size,
    cursor: toViewport({ x: (thumb.x + index.x) / 2, y: (thumb.y + index.y) / 2 }),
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

export type GesturePhase = 'none' | 'hover' | 'pinched';

export interface GestureState {
  phase: GesturePhase;
  closedFrames: number;
  /** Time the hand disappeared while pinched, or null. */
  lostAt: number | null;
  cursor: Point | null;
}

export type GestureEvent =
  | { type: 'down'; at: Point }
  | { type: 'move'; at: Point }
  | { type: 'up' };

export const INITIAL_GESTURE: GestureState = { phase: 'none', closedFrames: 0, lostAt: null, cursor: null };

/**
 * Advance the gesture state by one camera frame. `hand` is null when no hand is seen.
 * Returns the new state and the down/move/up events for the drag controller.
 */
export function stepGesture(
  state: GestureState,
  hand: { pinch: number; cursor: Point } | null,
  t: number,
): { state: GestureState; events: GestureEvent[] } {
  if (!hand) {
    if (state.phase !== 'pinched') return { state: { ...INITIAL_GESTURE }, events: [] };
    const lostAt = state.lostAt ?? t;
    if (t - lostAt > LOST_GRACE_S) return { state: { ...INITIAL_GESTURE }, events: [{ type: 'up' }] };
    return { state: { ...state, lostAt }, events: [] };
  }

  const at = hand.cursor;
  if (state.phase === 'pinched') {
    if (hand.pinch > PINCH_OPEN) {
      return { state: { phase: 'hover', closedFrames: 0, lostAt: null, cursor: at }, events: [{ type: 'up' }] };
    }
    return { state: { ...state, lostAt: null, cursor: at }, events: [{ type: 'move', at }] };
  }

  const closedFrames = hand.pinch < PINCH_CLOSE ? state.closedFrames + 1 : 0;
  if (closedFrames >= PINCH_CONFIRM_FRAMES) {
    return { state: { phase: 'pinched', closedFrames, lostAt: null, cursor: at }, events: [{ type: 'down', at }] };
  }
  return { state: { phase: 'hover', closedFrames, lostAt: null, cursor: at }, events: [] };
}

/* ---------- Two hands ---------- */

/** turn: turns layers (and orbits when it is the only hand). hold: rotates the whole cube. */
export type Role = 'turn' | 'hold';
export type TurnHand = 'right' | 'left';

export type RoleEvent = GestureEvent & { hand: Role };

export interface HandsState {
  turn: GestureState;
  hold: GestureState;
  /** Hands seen in the last frame. */
  count: number;
}

export const INITIAL_HANDS: HandsState = { turn: INITIAL_GESTURE, hold: INITIAL_GESTURE, count: 0 };

/**
 * Give each hand a role by where it is in the picture, not by the model's left/right
 * label (which flips with a mirrored camera). One hand is always the turning hand.
 */
export function assignRoles<T extends { side: number }>(hands: readonly T[], turnHand: TurnHand) {
  if (hands.length === 0) return { turn: null, hold: null };
  if (hands.length === 1) return { turn: hands[0], hold: null };
  const [left, right] = [...hands].sort((a, b) => a.side - b.side);
  return turnHand === 'right' ? { turn: right, hold: left } : { turn: left, hold: right };
}

/**
 * Advance both hands by one frame. While the holding hand is pinched it wins: the turning
 * hand's grab is released and its events are dropped until it pinches again.
 */
export function stepHands(
  state: HandsState,
  hands: readonly { pinch: number; cursor: Point; side: number }[],
  t: number,
  turnHand: TurnHand,
): { state: HandsState; events: RoleEvent[] } {
  const roles = assignRoles(hands, turnHand);
  const hold = stepGesture(state.hold, roles.hold, t);
  const turn = stepGesture(state.turn, roles.turn, t);
  const events: RoleEvent[] = hold.events.map((e) => ({ ...e, hand: 'hold' as const }));

  if (hold.state.phase === 'pinched') {
    if (hold.events.some((e) => e.type === 'down') && state.turn.phase === 'pinched') {
      events.push({ type: 'up', hand: 'turn' });
    }
  } else {
    events.push(...turn.events.map((e) => ({ ...e, hand: 'turn' as const })));
  }
  return { state: { turn: turn.state, hold: hold.state, count: hands.length }, events };
}
