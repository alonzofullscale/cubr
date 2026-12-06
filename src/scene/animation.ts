import { Matrix4, Vector3 } from 'three';
import type { Cubie } from '../core/cube';
import { LAYERS, type Move } from '../core/moves';

export const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)] as const;

/** Ease out, so a turn starts crisp and settles softly. */
export const easeOutCubic = (p: number) => 1 - (1 - p) ** 3;

/** Half turns take a little longer than quarter turns. */
export const turnDuration = (move: Move, quarterMs: number) =>
  move.amount === 2 ? quarterMs * 1.5 : quarterMs;

export const turnAxis = (move: Move) => AXES[LAYERS[move.face].axis];

/** The cubie's resting transform: its orientation basis plus its position. */
export function cubieMatrix(cubie: Cubie, out = new Matrix4()): Matrix4 {
  const [x, y, z] = cubie.ori;
  return out.set(
    x[0], y[0], z[0], cubie.pos[0],
    x[1], y[1], z[1], cubie.pos[1],
    x[2], y[2], z[2], cubie.pos[2],
    0, 0, 0, 1,
  );
}
