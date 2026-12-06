import { create } from 'zustand';
import type { GestureEvent, Point } from './gestureMath';

export type HandStatus = 'off' | 'loading' | 'paused' | 'no-hand' | 'hover' | 'pinched' | 'error';

interface HandState {
  enabled: boolean;
  status: HandStatus;
  /** Model download progress, 0 to 1. */
  progress: number;
  error: string | null;
  /** The gesture tips have been shown once. */
  seenTips: boolean;
  setEnabled: (enabled: boolean) => void;
  setStatus: (status: HandStatus) => void;
  setProgress: (progress: number) => void;
  fail: (error: string) => void;
  dismissTips: () => void;
}

const TIPS_KEY = 'cube.handTips.v1';

export const useHandStore = create<HandState>()((set) => ({
  enabled: false,
  status: 'off',
  progress: 0,
  error: null,
  seenTips: typeof localStorage !== 'undefined' && localStorage.getItem(TIPS_KEY) === '1',
  setEnabled: (enabled) => set({ enabled, error: null, status: enabled ? 'loading' : 'off' }),
  setStatus: (status) => set((s) => (s.status === status ? s : { status })),
  setProgress: (progress) => set({ progress }),
  fail: (error) => set({ enabled: false, status: 'error', error }),
  dismissTips: () => {
    localStorage.setItem(TIPS_KEY, '1');
    set({ seenTips: true });
  },
}));

/**
 * Per-frame hand data, shared between the camera loop (DOM side) and the scene
 * (inside the canvas). Plain mutable object: it changes every frame, so it never
 * goes through React state.
 */
export const handInput = {
  /** Latest cursor in viewport coordinates (0 to 1), or null with no hand. */
  cursor: null as Point | null,
  /** Events waiting for the scene to apply them. */
  events: [] as GestureEvent[],
  /** Written by the scene: whether the cursor is over the cube. */
  overCube: false,
  /** Latest thumb-index distance in hand sizes, or null with no hand. */
  pinch: null as number | null,
  /** Hand detections per second. */
  fps: 0,
};

export function resetHandInput() {
  handInput.cursor = null;
  handInput.events.length = 0;
  handInput.overCube = false;
  handInput.pinch = null;
  handInput.fps = 0;
}
