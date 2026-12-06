import { create } from 'zustand';
import type { Point, Role, RoleEvent, TurnHand } from './gestureMath';

export type HandStatus =
  | 'off'
  | 'loading'
  | 'paused'
  | 'no-hand'
  | 'hover'
  | 'pinched'
  | 'holding'
  | 'error';

interface HandState {
  enabled: boolean;
  status: HandStatus;
  /** Hands in view, 0 to 2. */
  hands: number;
  /** Model download progress, 0 to 1. */
  progress: number;
  error: string | null;
  /** The gesture tips have been shown once. */
  seenTips: boolean;
  /** Which hand turns layers when two are in view; the other holds and rotates. */
  turnHand: TurnHand;
  setEnabled: (enabled: boolean) => void;
  setStatus: (status: HandStatus, hands?: number) => void;
  setProgress: (progress: number) => void;
  fail: (error: string) => void;
  dismissTips: () => void;
  setTurnHand: (hand: TurnHand) => void;
}

const TIPS_KEY = 'cube.handTips.v2';
const TURN_HAND_KEY = 'cube.turnHand.v1';
const saved = (key: string) => (typeof localStorage === 'undefined' ? null : localStorage.getItem(key));

export const useHandStore = create<HandState>()((set) => ({
  enabled: false,
  status: 'off',
  hands: 0,
  progress: 0,
  error: null,
  seenTips: saved(TIPS_KEY) === '1',
  turnHand: saved(TURN_HAND_KEY) === 'left' ? 'left' : 'right',
  setEnabled: (enabled) => set({ enabled, error: null, status: enabled ? 'loading' : 'off', hands: 0 }),
  setStatus: (status, hands = 0) => set((s) => (s.status === status && s.hands === hands ? s : { status, hands })),
  setProgress: (progress) => set({ progress }),
  fail: (error) => set({ enabled: false, status: 'error', error, hands: 0 }),
  dismissTips: () => {
    localStorage.setItem(TIPS_KEY, '1');
    set({ seenTips: true });
  },
  setTurnHand: (turnHand) => {
    localStorage.setItem(TURN_HAND_KEY, turnHand);
    set({ turnHand });
  },
}));

/**
 * Per-frame hand data, shared between the camera loop (DOM side) and the scene
 * (inside the canvas). Plain mutable object: it changes every frame, so it never
 * goes through React state.
 */
export const handInput = {
  /** Latest cursor of each hand in viewport coordinates (0 to 1), or null. */
  cursors: { turn: null, hold: null } as Record<Role, Point | null>,
  /** Events waiting for the scene to apply them. */
  events: [] as RoleEvent[],
  /** Written by the scene: whether the turning hand's cursor would grab the cube. */
  overCube: false,
  /** Latest thumb-index distance of each hand in hand sizes, or null. */
  pinch: { turn: null, hold: null } as Record<Role, number | null>,
  /** Hands in view. */
  hands: 0,
  /** Hand detections per second. */
  fps: 0,
};

export function resetHandInput() {
  handInput.cursors = { turn: null, hold: null };
  handInput.events.length = 0;
  handInput.overCube = false;
  handInput.pinch = { turn: null, hold: null };
  handInput.hands = 0;
  handInput.fps = 0;
}
