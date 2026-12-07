import min2phase from 'min2phase.js';
import type { Move } from '../../core/moves';
import { parse } from '../../core/notation';

/*
 * Two-phase solver (min2phase by Chen Shuang, used under its MIT license): any solvable cube in
 * 21 moves or fewer, in milliseconds once its tables are built (a few hundred ms, done once).
 * It takes the standard facelet string from `core/facelets.ts` and answers in standard notation.
 */

let ready = false;

/** Build the solver's tables now, so the first solve is quick. */
export function warmUp() {
  if (!ready) {
    min2phase.initFull();
    ready = true;
  }
}

/** A short solution for a cube given as a valid facelet string. Throws if the solver cannot. */
export function solveFacelets(facelets: string): Move[] {
  warmUp();
  const answer: string = min2phase.solve(facelets);
  if (answer.startsWith('Error')) throw new Error(`The solver could not read this cube (${answer}).`);
  return parse(answer);
}
