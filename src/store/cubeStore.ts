import { createStore, type StoreApi } from 'zustand/vanilla';
import { applyMove, solvedState, type CubeState } from '../core/cube';
import { invertMove, type Move } from '../core/moves';

/** One entry of the move stream. `t` is milliseconds from `performance.now()`. */
export interface TimedMove {
  readonly move: Move;
  readonly t: number;
}

/** A dispatched move waiting for (or running) its animation. */
export interface Turn {
  readonly id: number;
  readonly move: Move;
}

export interface CubeStoreState {
  /** Committed state: what the cube shows when no turn is animating. */
  state: CubeState;
  /** Dispatched turns not yet committed. The scene animates `queue[0]`. */
  queue: Turn[];
  /** Append-only stream of every move made since the last `load`. */
  recording: TimedMove[];
  /** Moves that undo can take back. */
  history: Move[];
  /** Duration of a quarter turn. */
  turnMs: number;
  /** The single entry point for turning the cube. */
  dispatchMove: (move: Move, options?: { undo?: boolean }) => void;
  undo: () => void;
  /** Called by the scene when the animation of turn `id` has finished. */
  commitTurn: (id: number) => void;
  /** Replace the cube instantly and start a new recording. */
  load: (state: CubeState) => void;
  setTurnMs: (ms: number) => void;
}

export type CubeStore = StoreApi<CubeStoreState>;

export const DEFAULT_TURN_MS = 150;

let nextTurnId = 1;

export function createCubeStore(initial: CubeState = solvedState(), now = () => performance.now()): CubeStore {
  return createStore<CubeStoreState>()((set, get) => ({
    state: initial,
    queue: [],
    recording: [],
    history: [],
    turnMs: DEFAULT_TURN_MS,

    dispatchMove: (move, options) =>
      set((s) => ({
        queue: [...s.queue, { id: nextTurnId++, move }],
        recording: [...s.recording, { move, t: now() }],
        history: options?.undo ? s.history.slice(0, -1) : [...s.history, move],
      })),

    undo: () => {
      const last = get().history.at(-1);
      if (last) get().dispatchMove(invertMove(last), { undo: true });
    },

    commitTurn: (id) =>
      set((s) => {
        const [turn, ...rest] = s.queue;
        if (turn?.id !== id) return s;
        return { state: applyMove(s.state, turn.move), queue: rest };
      }),

    load: (state) => set({ state, queue: [], recording: [], history: [] }),

    setTurnMs: (turnMs) => set({ turnMs }),
  }));
}

/** True when nothing is waiting to animate, so `state` is final. */
export const isIdle = (s: CubeStoreState) => s.queue.length === 0;
