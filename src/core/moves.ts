import type { CubeState } from './cube';

/** Outer faces plus the three middle slices. */
export type Face = 'U' | 'D' | 'L' | 'R' | 'F' | 'B' | 'M' | 'E' | 'S';
/** 0 = x (right), 1 = y (up), 2 = z (toward the viewer). */
export type Axis = 0 | 1 | 2;
export type Layer = -1 | 0 | 1;

export interface Move {
  readonly face: Face;
  /** 1 = clockwise quarter, -1 = counter-clockwise quarter ('), 2 = half turn. */
  readonly amount: 1 | -1 | 2;
}

export interface LayerDef {
  readonly axis: Axis;
  readonly layer: Layer;
  /** Direction of a clockwise turn, as a right-hand rotation about the positive axis. */
  readonly sign: 1 | -1;
}

export const FACES: readonly Face[] = ['U', 'D', 'L', 'R', 'F', 'B', 'M', 'E', 'S'];

// Clockwise is judged looking at the face from outside the cube. M follows L, E follows D, S follows F.
export const LAYERS: Readonly<Record<Face, LayerDef>> = {
  R: { axis: 0, layer: 1, sign: -1 },
  L: { axis: 0, layer: -1, sign: 1 },
  M: { axis: 0, layer: 0, sign: 1 },
  U: { axis: 1, layer: 1, sign: -1 },
  D: { axis: 1, layer: -1, sign: 1 },
  E: { axis: 1, layer: 0, sign: 1 },
  F: { axis: 2, layer: 1, sign: -1 },
  B: { axis: 2, layer: -1, sign: 1 },
  S: { axis: 2, layer: 0, sign: -1 },
};

export function invertMove(move: Move): Move {
  return move.amount === 2 ? move : { face: move.face, amount: move.amount === 1 ? -1 : 1 };
}

export function invert(moves: readonly Move[]): Move[] {
  return moves.map(invertMove).reverse();
}

/** Signed number of right-hand quarter turns about the layer's positive axis. */
export function quarterTurns(move: Move): number {
  return LAYERS[move.face].sign * move.amount;
}

/** Rotation angle in radians about the layer's positive axis. */
export function moveAngle(move: Move): number {
  return (quarterTurns(move) * Math.PI) / 2;
}

/** Ids of the cubies a move turns. */
export function affectedCubies(state: CubeState, move: Move): number[] {
  const { axis, layer } = LAYERS[move.face];
  return state.filter((c) => c.pos[axis] === layer).map((c) => c.id);
}

/** The move that turns layer `layer` on `axis` by a quarter in right-hand `direction`. */
export function moveFromRotation(axis: Axis, layer: Layer, direction: 1 | -1): Move {
  const face = FACES.find((f) => LAYERS[f].axis === axis && LAYERS[f].layer === layer)!;
  return { face, amount: direction === LAYERS[face].sign ? 1 : -1 };
}
