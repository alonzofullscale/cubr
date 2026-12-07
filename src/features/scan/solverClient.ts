import type { Move } from '../../core/moves';
import { parse } from '../../core/notation';
import type { SolverReply, SolverRequest } from './solver.worker';

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, (reply: SolverReply) => void>();

/** A request before it gets its id (Omit over each member of the union). */
type Unsent = SolverRequest extends infer R ? (R extends SolverRequest ? Omit<R, 'id'> : never) : never;

function ask(req: Unsent): Promise<SolverReply> {
  if (!worker) {
    worker = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<SolverReply>) => {
      pending.get(e.data.id)?.(e.data);
      pending.delete(e.data.id);
    };
  }
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    worker!.postMessage({ ...req, id } as SolverRequest);
  });
}

/** Start building the solver's tables in the background (call when scanning starts). */
export function warmSolver() {
  void ask({ type: 'warm' });
}

/** A short solution for a valid facelet string, solved in the background. */
export async function solveInBackground(facelets: string): Promise<Move[]> {
  const reply = await ask({ type: 'solve', facelets });
  if ('error' in reply) throw new Error(reply.error);
  return parse(reply.moves);
}
