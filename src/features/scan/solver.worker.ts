/// <reference lib="webworker" />
import { format } from '../../core/notation';
import { solveFacelets, warmUp } from './solver';

/** Solver off the main thread: building its tables takes long enough to stall a phone's UI. */
export type SolverRequest = { id: number; type: 'warm' } | { id: number; type: 'solve'; facelets: string };
export type SolverReply = { id: number; moves: string } | { id: number; error: string };

self.onmessage = (e: MessageEvent<SolverRequest>) => {
  const req = e.data;
  try {
    if (req.type === 'warm') {
      warmUp();
      self.postMessage({ id: req.id, moves: '' } satisfies SolverReply);
    } else {
      self.postMessage({ id: req.id, moves: format(solveFacelets(req.facelets)) } satisfies SolverReply);
    }
  } catch (err) {
    self.postMessage({ id: req.id, error: err instanceof Error ? err.message : String(err) } satisfies SolverReply);
  }
};
