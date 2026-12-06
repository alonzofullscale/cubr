import { create } from 'zustand';
import { storage } from '../../lib/storage';
import { createCubeStore } from '../../store/cubeStore';
import { LESSONS } from './lessons';

/** The Learn cube, separate from Play so each mode keeps its own cube. */
export const learnCube = createCubeStore();

/** watch: the player shows the algorithm. try: the user does it. done: they did. */
export type Phase = 'watch' | 'try' | 'done';

export const SPEEDS = [0.5, 1, 2] as const;
export type Speed = (typeof SPEEDS)[number];

interface LearnState {
  lessonId: string;
  phase: Phase;
  speed: Speed;
  completed: string[];
  select: (id: string) => void;
  setPhase: (phase: Phase) => void;
  setSpeed: (speed: Speed) => void;
  complete: (id: string) => void;
  loadProgress: () => Promise<void>;
}

export const useLearnStore = create<LearnState>()((set, get) => ({
  lessonId: LESSONS[0].id,
  phase: 'watch',
  speed: 1,
  completed: [],
  select: (lessonId) => set({ lessonId, phase: 'watch' }),
  setPhase: (phase) => set({ phase }),
  setSpeed: (speed) => set({ speed }),
  complete: (id) => {
    set({ phase: 'done' });
    if (get().completed.includes(id)) return;
    set({ completed: [...get().completed, id] });
    void storage.setLessonDone(id);
  },
  loadProgress: async () => set({ completed: await storage.getLessonProgress() }),
}));
