import { create } from 'zustand';
import type { StickerFace } from '../../core/cube';
import type { Move } from '../../core/moves';
import { CENTER_INDEX, FACE_ORDER, fromFacelets, type FaceletError } from '../../core/facelets';
import { createCubeStore } from '../../store/cubeStore';
import { assignColors, type Lab } from './colors';
import { SCAN_STEPS } from './scanSteps';
import { solveInBackground, warmSolver } from './solverClient';

export type ScanPhase = 'intro' | 'scan' | 'review' | 'solve';

/** The cube shown while solving: the scanned cube, turned one solution move at a time. */
export const scanCube = createCubeStore();

const SOLVED = FACE_ORDER.map((f) => f.repeat(9)).join('');
/** Below this, a sticker's color is shown as a guess to check. */
export const UNSURE = 0.12;

interface ScanState {
  phase: ScanPhase;
  /** Which of the six scan steps is up. */
  step: number;
  /** The nine readings of each face, by face. */
  faces: Partial<Record<StickerFace, Lab[]>>;
  /** The cube as read (and corrected), as a facelet string. */
  facelets: string;
  /** How sure each sticker's reading is (1 for stickers set by hand). */
  confidence: number[];
  errors: FaceletError[];
  solution: Move[] | null;
  solving: boolean;
  solveError: string | null;
  /** The solution move that is up next (solution.length once solved). */
  moveIndex: number;

  setMoveIndex: (index: number) => void;
  begin: () => void;
  /** Store a face and move to the next step (or to the review after the sixth). */
  capture: (face: StickerFace, labs: Lab[]) => void;
  goToStep: (step: number) => void;
  /** Skip the camera: start the review from a solved cube and enter the colors by hand. */
  enterByHand: () => void;
  setSticker: (index: number, face: StickerFace) => void;
  solve: () => Promise<void>;
  backToReview: () => void;
  restart: () => void;
}

const check = (facelets: string) => {
  const r = fromFacelets(facelets);
  return r.ok ? [] : r.errors;
};

export const useScanStore = create<ScanState>()((set, get) => ({
  phase: 'intro',
  step: 0,
  faces: {},
  facelets: SOLVED,
  confidence: new Array(54).fill(1),
  errors: [],
  solution: null,
  solving: false,
  solveError: null,
  moveIndex: 0,

  setMoveIndex: (moveIndex) => set({ moveIndex }),
  begin: () => {
    warmSolver();
    set({ phase: 'scan', step: 0, faces: {}, solution: null, solveError: null });
  },

  capture: (face, labs) => {
    const faces = { ...get().faces, [face]: labs };
    const next = SCAN_STEPS.findIndex((s) => !faces[s.face]);
    if (next >= 0) {
      set({ faces, step: next });
      return;
    }
    // All six: read the colors against each other.
    const readings = FACE_ORDER.flatMap((f) => faces[f]!);
    const { facelets, confidence } = assignColors(readings);
    set({ faces, facelets, confidence, errors: check(facelets), phase: 'review' });
  },

  goToStep: (step) => set({ phase: 'scan', step }),

  enterByHand: () => {
    warmSolver();
    set({ phase: 'review', facelets: SOLVED, confidence: new Array(54).fill(1), errors: [], solution: null });
  },

  setSticker: (index, face) => {
    if (Object.values(CENTER_INDEX).includes(index)) return;
    const facelets = get().facelets.slice(0, index) + face + get().facelets.slice(index + 1);
    const confidence = [...get().confidence];
    confidence[index] = 1;
    set({ facelets, confidence, errors: check(facelets), solution: null });
  },

  solve: async () => {
    const r = fromFacelets(get().facelets);
    if (!r.ok) return set({ errors: r.errors });
    set({ solving: true, solveError: null });
    try {
      const solution = await solveInBackground(get().facelets);
      scanCube.getState().load(r.state);
      set({ solution, solving: false, phase: 'solve' });
    } catch (e) {
      set({ solving: false, solveError: e instanceof Error ? e.message : 'Could not solve this cube.' });
    }
  },

  backToReview: () => set({ phase: 'review' }),

  restart: () => set({ phase: 'intro', step: 0, faces: {}, facelets: SOLVED, confidence: new Array(54).fill(1), errors: [], solution: null }),
}));
