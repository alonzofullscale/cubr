import { LAYERS, quarterTurns, type Axis, type Move } from './moves';

export type Vec3 = readonly [number, number, number];

/** A face a sticker can belong to. It is also the sticker's color. */
export type StickerFace = 'U' | 'D' | 'L' | 'R' | 'F' | 'B';

export interface Cubie {
  /** Stable id, also the cubie's index in a solved state. */
  readonly id: number;
  /** Position in the solved cube; it decides the cubie's stickers. */
  readonly home: Vec3;
  /** Current position, each coordinate in -1..1. */
  readonly pos: Vec3;
  /** World directions of the cubie's local x, y and z axes (an integer rotation basis). */
  readonly ori: readonly [Vec3, Vec3, Vec3];
}

/** Immutable: moves return a new state. */
export type CubeState = readonly Cubie[];

export interface Sticker {
  readonly face: StickerFace;
  /** World direction the sticker faces. */
  readonly normal: Vec3;
}

const IDENTITY: Cubie['ori'] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

/** Direction each side of a cube held in the standard orientation faces. */
export const FACE_NORMALS: Readonly<Record<StickerFace, Vec3>> = {
  R: [1, 0, 0],
  L: [-1, 0, 0],
  U: [0, 1, 0],
  D: [0, -1, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
};

// Face letter for [axis][side < 0 ? 0 : 1].
const AXIS_FACES: readonly (readonly [StickerFace, StickerFace])[] = [
  ['L', 'R'],
  ['D', 'U'],
  ['B', 'F'],
];

export function solvedState(): CubeState {
  const cubies: Cubie[] = [];
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++) {
        if (x === 0 && y === 0 && z === 0) continue;
        const home: Vec3 = [x, y, z];
        cubies.push({ id: cubies.length, home, pos: home, ori: IDENTITY });
      }
  return cubies;
}

// +0 turns any -0 into 0 so states compare equal.
function quarter([x, y, z]: Vec3, axis: Axis): Vec3 {
  if (axis === 0) return [x + 0, -z + 0, y + 0];
  if (axis === 1) return [z + 0, y + 0, -x + 0];
  return [-y + 0, x + 0, z + 0];
}

function rotate(v: Vec3, axis: Axis, turns: number): Vec3 {
  let out = v;
  for (let i = 0; i < ((turns % 4) + 4) % 4; i++) out = quarter(out, axis);
  return out;
}

export function applyMove(state: CubeState, move: Move): CubeState {
  const { axis, layer } = LAYERS[move.face];
  const turns = quarterTurns(move);
  return state.map((c) =>
    c.pos[axis] !== layer
      ? c
      : {
          ...c,
          pos: rotate(c.pos, axis, turns),
          ori: [rotate(c.ori[0], axis, turns), rotate(c.ori[1], axis, turns), rotate(c.ori[2], axis, turns)],
        },
  );
}

export function applyMoves(state: CubeState, moves: readonly Move[]): CubeState {
  return moves.reduce(applyMove, state);
}

export function stickers(cubie: Cubie): Sticker[] {
  const out: Sticker[] = [];
  for (const axis of [0, 1, 2] as const) {
    const side = cubie.home[axis];
    if (side === 0) continue;
    const local = cubie.ori[axis];
    out.push({
      face: AXIS_FACES[axis][side < 0 ? 0 : 1],
      normal: [local[0] * side + 0, local[1] * side + 0, local[2] * side + 0],
    });
  }
  return out;
}

/**
 * True when every side of the cube shows a single color. Whole-cube rotations
 * (for example R M' L') still count as solved.
 */
export function isSolved(state: CubeState): boolean {
  const colorByDirection = new Map<string, StickerFace>();
  for (const cubie of state)
    for (const { face, normal } of stickers(cubie)) {
      const key = normal.join(',');
      const seen = colorByDirection.get(key);
      if (seen === undefined) colorByDirection.set(key, face);
      else if (seen !== face) return false;
    }
  return true;
}

/** Piece name from its home faces, ordered U/D, F/B, R/L: "U", "DF", "UFR". */
export function pieceName(cubie: Cubie): string {
  const [x, y, z] = cubie.home;
  return (
    (y === 1 ? 'U' : y === -1 ? 'D' : '') +
    (z === 1 ? 'F' : z === -1 ? 'B' : '') +
    (x === 1 ? 'R' : x === -1 ? 'L' : '')
  );
}

const same = (a: Vec3, b: Vec3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/**
 * True when the named piece is at home and every sticker faces its own side.
 * A spun center counts as solved: its spin cannot be seen.
 */
export function isPieceSolved(state: CubeState, name: string): boolean {
  const cubie = state.find((c) => pieceName(c) === name);
  if (!cubie) throw new Error(`Unknown piece: ${name}`);
  return (
    same(cubie.pos, cubie.home) &&
    stickers(cubie).every(({ face, normal }) => same(normal, FACE_NORMALS[face]))
  );
}

export function cubieAt(state: CubeState, pos: Vec3): Cubie {
  const cubie = state.find((c) => same(c.pos, pos));
  if (!cubie) throw new Error(`No cubie at ${pos.join(',')}`);
  return cubie;
}
