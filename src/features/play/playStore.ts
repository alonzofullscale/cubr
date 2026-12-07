import { create } from 'zustand';
import { applyMoves, solvedState, type CubeState } from '../../core/cube';
import { format } from '../../core/notation';
import { mulberry32, scramble } from '../../core/scramble';
import { storage, type SolveTime } from '../../lib/storage';
import { createCubeStore } from '../../store/cubeStore';

/** The Play cube. It lives for the whole session, so switching modes keeps it. */
export const playCube = createCubeStore();

export type PlayStatus = 'idle' | 'ready' | 'running' | 'solved';

interface PlayState {
  status: PlayStatus;
  scramble: string;
  /** performance.now() of the first and last move of the solve. */
  startT: number | null;
  endT: number | null;
  times: SolveTime[];
  newScramble: () => void;
  reset: () => void;
  /** Play from a given cube (a scanned one), ready to time like after a scramble. */
  startFrom: (state: CubeState, label: string) => void;
  start: (t: number) => void;
  finish: (endT: number, moves: number) => void;
  loadTimes: () => Promise<void>;
}

const SCRAMBLE_LENGTH = 20;

export const usePlayStore = create<PlayState>()((set, get) => ({
  status: 'idle',
  scramble: '',
  startT: null,
  endT: null,
  times: [],

  newScramble: () => {
    const moves = scramble(SCRAMBLE_LENGTH, mulberry32(Date.now()));
    playCube.getState().load(applyMoves(solvedState(), moves));
    set({ status: 'ready', scramble: format(moves), startT: null, endT: null });
  },

  reset: () => {
    // Stop the clock first: loading a solved cube mid-solve must not count as finishing it.
    set({ status: 'idle', scramble: '', startT: null, endT: null });
    playCube.getState().load(solvedState());
  },

  startFrom: (state, label) => {
    set({ status: 'idle', scramble: '', startT: null, endT: null });
    playCube.getState().load(state);
    set({ status: 'ready', scramble: label });
  },

  start: (t) => set({ status: 'running', startT: t }),

  finish: (endT, moves) => {
    const { startT, scramble: scr, times } = get();
    if (startT === null) return;
    const time: SolveTime = { ms: endT - startT, moves, scramble: scr, date: Date.now() };
    set({ status: 'solved', endT, times: [time, ...times] });
    void storage.saveTime(time);
  },

  loadTimes: async () => set({ times: await storage.getTimes() }),
}));
