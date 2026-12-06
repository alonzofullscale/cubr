import { create } from 'zustand';
import type { Vector3 } from 'three';
import type { AirMeters, Trick } from './airMath';
import type { HandEvent, HandId, Point } from './gestureMath';

/** air: hold an imaginary cube and turn it with finger tricks. pointer: pinch stickers. */
export type HandMode = 'air' | 'pointer';

export type HandStatus =
  | 'off'
  | 'loading'
  | 'paused'
  | 'no-hand'
  | 'hover'
  | 'turning'
  | 'rotating'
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
  mode: HandMode;
  /** Which hand rotates the cube with a fist when two are in view. Both hands turn. */
  rotateHand: HandId;
  /** The camera preview is shown large (the default), or shrunk out of the way. */
  bigCamera: boolean;
  setEnabled: (enabled: boolean) => void;
  setStatus: (status: HandStatus, hands?: number) => void;
  setProgress: (progress: number) => void;
  fail: (error: string) => void;
  dismissTips: () => void;
  setRotateHand: (hand: HandId) => void;
  setMode: (mode: HandMode) => void;
  setBigCamera: (big: boolean) => void;
}

const TIPS_KEY = 'cube.handTips.v3';
const ROTATE_HAND_KEY = 'cube.rotateHand.v1';
const MODE_KEY = 'cube.handMode.v1';
const CAMERA_KEY = 'cube.bigCamera.v1';
const saved = (key: string) => (typeof localStorage === 'undefined' ? null : localStorage.getItem(key));

export const useHandStore = create<HandState>()((set) => ({
  enabled: false,
  status: 'off',
  hands: 0,
  progress: 0,
  error: null,
  seenTips: saved(TIPS_KEY) === '1',
  rotateHand: saved(ROTATE_HAND_KEY) === 'right' ? 'right' : 'left',
  mode: saved(MODE_KEY) === 'pointer' ? 'pointer' : 'air',
  bigCamera: saved(CAMERA_KEY) !== '0',
  setEnabled: (enabled) => set({ enabled, error: null, status: enabled ? 'loading' : 'off', hands: 0 }),
  setStatus: (status, hands = 0) => set((s) => (s.status === status && s.hands === hands ? s : { status, hands })),
  setProgress: (progress) => set({ progress }),
  fail: (error) => set({ enabled: false, status: 'error', error, hands: 0 }),
  dismissTips: () => {
    localStorage.setItem(TIPS_KEY, '1');
    set({ seenTips: true });
  },
  setRotateHand: (rotateHand) => {
    localStorage.setItem(ROTATE_HAND_KEY, rotateHand);
    set({ rotateHand });
  },
  setMode: (mode) => {
    localStorage.setItem(MODE_KEY, mode);
    set({ mode });
  },
  setBigCamera: (bigCamera) => {
    localStorage.setItem(CAMERA_KEY, bigCamera ? '1' : '0');
    set({ bigCamera });
  },
}));

const none = <T,>(): Record<HandId, T | null> => ({ left: null, right: null });

/**
 * Per-frame hand data, shared between the camera loop (DOM side) and the scene
 * (inside the canvas). Plain mutable object: it changes every frame, so it never
 * goes through React state.
 */
export const handInput = {
  /** Latest cursor of each hand in viewport coordinates (0 to 1), or null. */
  cursors: none<Point>(),
  /** Events waiting for the scene to apply them. */
  events: [] as HandEvent[],
  /** Written by the scene: whether each hand's cursor would grab a sticker. */
  overCube: { left: false, right: false } as Record<HandId, boolean>,
  /** Latest thumb-index distance of each hand in hand sizes, or null. */
  pinch: none<number>(),
  /** Latest fingertip-to-palm distance of each hand in hand sizes, or null. */
  curl: none<number>(),
  /** Air cube: finger tricks waiting for the scene to turn them into moves. */
  tricks: [] as Trick[],
  /** Air cube: whether the hands are holding the cube. */
  holding: false,
  /** Air cube: live readings for the meters. */
  air: null as AirMeters | null,
  /** Air cube: each hand's 21 points in real 3D (meters, user-space axes, x y z flattened), smoothed, or null. */
  points: none<Float32Array>(),
  /** Air cube: where each palm is in the picture, in user space, smoothed, or null. */
  palms: none<Vector3>(),
  /** Air cube: the hand whose fist is repositioning the cube, or null. */
  fist: null as HandId | null,
  /** Air cube: when each hand last made a turn (performance.now() ms), to flash it. */
  trickAt: { left: -Infinity, right: -Infinity } as Record<HandId, number>,
  /** Hands in view. */
  hands: 0,
  /** Hand detections per second. */
  fps: 0,
};

export function resetHandInput() {
  handInput.cursors = none();
  handInput.events.length = 0;
  handInput.overCube = { left: false, right: false };
  handInput.pinch = none();
  handInput.curl = none();
  handInput.tricks.length = 0;
  handInput.holding = false;
  handInput.air = null;
  handInput.points = none();
  handInput.palms = none();
  handInput.fist = null;
  handInput.trickAt = { left: -Infinity, right: -Infinity };
  handInput.hands = 0;
  handInput.fps = 0;
}
