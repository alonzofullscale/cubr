import { solvedState, stickers, type Cubie, type CubeState, type StickerFace, type Vec3 } from './cube';

/*
 * The standard 54-sticker "facelet" string: faces in URFDLB order, each read left to right,
 * top to bottom as you look at it. U is read with B at the top, D with F at the top, and the
 * four sides with U at the top. Each letter names the face whose center has that color, so a
 * solved cube is UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB. Solvers take it as is.
 */

export const FACE_ORDER: readonly StickerFace[] = ['U', 'R', 'F', 'D', 'L', 'B'];

/** Sticker colors as people say them, for the standard scheme the app draws. */
export const COLOR_NAMES: Readonly<Record<StickerFace, string>> = {
  U: 'yellow',
  D: 'white',
  F: 'green',
  B: 'blue',
  R: 'orange',
  L: 'red',
};

/** How each face is looked at: its outward normal, and which ways are up and right on it. */
const VIEWS: Readonly<Record<StickerFace, { n: Vec3; up: Vec3; right: Vec3 }>> = {
  U: { n: [0, 1, 0], up: [0, 0, -1], right: [1, 0, 0] },
  R: { n: [1, 0, 0], up: [0, 1, 0], right: [0, 0, -1] },
  F: { n: [0, 0, 1], up: [0, 1, 0], right: [1, 0, 0] },
  D: { n: [0, -1, 0], up: [0, 0, 1], right: [1, 0, 0] },
  L: { n: [-1, 0, 0], up: [0, 1, 0], right: [0, 0, 1] },
  B: { n: [0, 0, -1], up: [0, 1, 0], right: [-1, 0, 0] },
};

export interface Facelet {
  /** Index in the facelet string, 0..53. */
  index: number;
  face: StickerFace;
  /** Position of the cubie this sticker is on. */
  pos: Vec3;
  /** Direction the sticker faces. */
  normal: Vec3;
}

/** All 54 stickers, in facelet-string order. */
export const FACELETS: readonly Facelet[] = FACE_ORDER.flatMap((face, f) => {
  const { n, up, right } = VIEWS[face];
  return Array.from({ length: 9 }, (_, i) => {
    const row = Math.floor(i / 3);
    const col = i % 3;
    const pos = [0, 1, 2].map((a) => n[a] + up[a] * (1 - row) + right[a] * (col - 1) + 0) as unknown as Vec3;
    return { index: f * 9 + i, face, pos, normal: n };
  });
});

/** Index of each face's center sticker. */
export const CENTER_INDEX: Readonly<Record<StickerFace, number>> = { U: 4, R: 13, F: 22, D: 31, L: 40, B: 49 };

const key = (v: Vec3) => v.join(',');
const same = (a: Vec3, b: Vec3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** The facelet string of a cube state. */
export function toFacelets(state: CubeState): string {
  const at = new Map(state.map((c) => [key(c.pos), c]));
  return FACELETS.map(({ pos, normal }) => {
    const sticker = stickers(at.get(key(pos))!).find((s) => same(s.normal, normal));
    return sticker!.face;
  }).join('');
}

/* ---------- From a facelet string back to a cube, with reasons when it cannot be one ---------- */

export type FaceletProblem = 'length' | 'count' | 'centers' | 'piece' | 'duplicate' | 'flip' | 'twist' | 'parity';

export interface FaceletError {
  kind: FaceletProblem;
  /** Plain words, for the person fixing it. */
  message: string;
  /** The stickers to look at, as facelet indices. */
  stickers: number[];
}

export type FaceletResult = { ok: true; state: CubeState } | { ok: false; errors: FaceletError[] };

/** The 24 rotations of a cube, each as the images of the x, y and z axes. */
const ROTATIONS: readonly (readonly [Vec3, Vec3, Vec3])[] = (() => {
  const units: Vec3[] = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1] + 0,
    a[2] * b[0] - a[0] * b[2] + 0,
    a[0] * b[1] - a[1] * b[0] + 0,
  ];
  const out: [Vec3, Vec3, Vec3][] = [];
  for (const x of units)
    for (const y of units) {
      if (x[0] * y[0] + x[1] * y[1] + x[2] * y[2] !== 0) continue;
      out.push([x, y, cross(x, y)]);
    }
  return out;
})();

const applyRotation = (r: readonly [Vec3, Vec3, Vec3], v: Vec3): Vec3 =>
  [0, 1, 2].map((i) => r[0][i] * v[0] + r[1][i] * v[1] + r[2][i] * v[2] + 0) as unknown as Vec3;

/** Corner and edge positions, in a fixed order, with the facelets on each. */
const SLOTS = (() => {
  const byPos = new Map<string, Facelet[]>();
  for (const f of FACELETS) {
    const k = key(f.pos);
    byPos.set(k, [...(byPos.get(k) ?? []), f]);
  }
  return [...byPos.values()].filter((fs) => fs.length > 1).map((fs) => ({ pos: fs[0].pos, facelets: fs }));
})();

const HOME = solvedState();
/** The solved cube's piece whose stickers are exactly these colors, if there is one. */
function pieceFor(colors: StickerFace[]): Cubie | undefined {
  const want = [...colors].sort().join('');
  return HOME.find((c) => {
    const faces = stickers(c).map((s) => s.face);
    return faces.length === colors.length && [...faces].sort().join('') === want;
  });
}

const colorList = (faces: StickerFace[]) => faces.map((f) => COLOR_NAMES[f]).join('-');

/** Parity of a permutation given as an array of distinct numbers 0..n-1 (0 even, 1 odd). */
function parity(perm: number[]): number {
  const seen = new Array(perm.length).fill(false);
  let swaps = 0;
  for (let i = 0; i < perm.length; i++) {
    if (seen[i]) continue;
    let j = i;
    let len = 0;
    while (!seen[j]) {
      seen[j] = true;
      j = perm[j];
      len++;
    }
    swaps += len - 1;
  }
  return swaps % 2;
}

/**
 * The cube a facelet string describes, held the standard way (yellow top, green front).
 * When it cannot be a real cube, the reasons, in the order a person can act on them:
 * counts first, then centers, impossible or repeated pieces, then flips, twists and parity.
 */
export function fromFacelets(text: string): FaceletResult {
  const letters = text.split('') as StickerFace[];
  if (letters.length !== 54 || letters.some((l) => !FACE_ORDER.includes(l))) {
    return { ok: false, errors: [{ kind: 'length', message: 'A cube has 54 stickers.', stickers: [] }] };
  }

  // 1. Nine of each color.
  const counts = FACE_ORDER.map((f) => ({ f, n: letters.filter((l) => l === f).length }));
  const over = counts.filter((c) => c.n > 9);
  const under = counts.filter((c) => c.n < 9);
  if (over.length || under.length) {
    const say = (cs: typeof counts) => cs.map((c) => `${c.n} ${COLOR_NAMES[c.f]}`).join(', ');
    const message =
      `Each color needs 9 stickers. There are ${say([...over, ...under])}.` +
      (over.length && under.length
        ? ` Some ${over.map((c) => COLOR_NAMES[c.f]).join(' or ')} stickers are probably ${under.map((c) => COLOR_NAMES[c.f]).join(' or ')}.`
        : '');
    return {
      ok: false,
      errors: [{ kind: 'count', message, stickers: FACELETS.filter((f) => over.some((c) => c.f === letters[f.index])).map((f) => f.index) }],
    };
  }

  // 2. Centers where the scan put them.
  const wrongCenters = FACE_ORDER.filter((f) => letters[CENTER_INDEX[f]] !== f);
  if (wrongCenters.length) {
    return {
      ok: false,
      errors: [
        {
          kind: 'centers',
          message: 'The centers should be yellow on top, white below, green in front, blue at the back, orange on the right and red on the left.',
          stickers: wrongCenters.map((f) => CENTER_INDEX[f]),
        },
      ],
    };
  }

  // 3 and 4. Every piece exists, once.
  const errors: FaceletError[] = [];
  const found = SLOTS.map((slot) => {
    const colors = slot.facelets.map((f) => letters[f.index]);
    return { slot, colors, piece: pieceFor(colors) };
  });
  for (const { slot, colors, piece } of found) {
    if (!piece) {
      errors.push({
        kind: 'piece',
        message: `No piece is ${colorList(colors)}: one of these stickers is misread.`,
        stickers: slot.facelets.map((f) => f.index),
      });
    }
  }
  const byPiece = new Map<number, typeof found>();
  for (const f of found) if (f.piece) byPiece.set(f.piece.id, [...(byPiece.get(f.piece.id) ?? []), f]);
  for (const list of byPiece.values()) {
    if (list.length > 1) {
      errors.push({
        kind: 'duplicate',
        message: `The ${colorList(list[0].colors)} piece shows up ${list.length} times.`,
        stickers: list.flatMap((f) => f.slot.facelets.map((x) => x.index)),
      });
    }
  }
  if (errors.length) return { ok: false, errors };

  // Build the cube: each piece goes where it was seen, turned so its stickers face where they were seen.
  const placed = new Map<number, Cubie>();
  for (const { slot, piece } of found) {
    const cubie = piece!;
    const want = stickers(cubie).map((s) => ({
      home: s.normal,
      seen: slot.facelets.find((f) => letters[f.index] === s.face)!.normal,
    }));
    const r = ROTATIONS.find(
      (rot) => same(applyRotation(rot, cubie.home), slot.pos) && want.every((w) => same(applyRotation(rot, w.home), w.seen)),
    );
    if (!r) {
      // Colors in a mirrored order: a corner peeled and put back the wrong way round.
      return {
        ok: false,
        errors: [
          {
            kind: 'twist',
            message: `The ${colorList(stickers(cubie).map((s) => s.face))} corner's colors go round the wrong way: one of its stickers is misread.`,
            stickers: slot.facelets.map((f) => f.index),
          },
        ],
      };
    }
    placed.set(cubie.id, { ...cubie, pos: slot.pos, ori: r });
  }
  const state: CubeState = HOME.map((c) => placed.get(c.id) ?? c);

  // 5. Flips, twists and parity: things a real cube cannot do without taking it apart.
  const corners = SLOTS.filter((s) => s.facelets.length === 3);
  const edges = SLOTS.filter((s) => s.facelets.length === 2);
  const cubieAt = (pos: Vec3) => state.find((c) => same(c.pos, pos))!;
  const indices = (slots: typeof SLOTS) => slots.flatMap((s) => s.facelets.map((f) => f.index));

  // An edge is flipped when its U/D sticker (or F/B sticker, for middle-layer edges) is not on
  // the U/D (or F/B) side of its slot. A real cube always has an even number flipped.
  const flips = edges.reduce((sum, slot) => {
    const c = cubieAt(slot.pos);
    const ref = stickers(c).find((s) => s.face === 'U' || s.face === 'D') ?? stickers(c).find((s) => s.face === 'F' || s.face === 'B')!;
    const axis = slot.pos[1] !== 0 ? 1 : 2;
    return sum + (ref.normal[axis] !== 0 ? 0 : 1);
  }, 0);
  if (flips % 2) {
    errors.push({ kind: 'flip', message: 'One edge is flipped: its two colors are the wrong way round.', stickers: indices(edges) });
  }

  // A corner's twist is where its U/D sticker points: on the slot's U/D side (0), or one or two
  // steps round the corner from there, always counted the same way round. A real cube's twists
  // add up to a multiple of 3 (whichever way round they are counted, as long as it is the same).
  const twists = corners.reduce((sum, slot) => {
    const c = cubieAt(slot.pos);
    const ud = stickers(c).find((s) => s.face === 'U' || s.face === 'D')!;
    if (ud.normal[1] !== 0) return sum;
    const [px, py, pz] = slot.pos;
    // Seen from outside the corner, x, y and z sides follow each other one way round when
    // px*py*pz > 0 and the other way otherwise; this picks the side one step after U/D.
    const oneStep: Vec3 = px * py * pz > 0 ? [px, 0, 0] : [0, 0, pz];
    return sum + (same(ud.normal, oneStep) ? 1 : 2);
  }, 0);
  if (twists % 3) {
    errors.push({ kind: 'twist', message: 'One corner is twisted: its colors are turned round once.', stickers: indices(corners) });
  }

  const perm = (slots: typeof SLOTS) => {
    const homes = slots.map((s) => key(s.pos));
    return slots.map((s) => homes.indexOf(key(cubieAt(s.pos).home)));
  };
  if (!errors.length && parity(perm(corners)) !== parity(perm(edges))) {
    errors.push({
      kind: 'parity',
      message: 'Two pieces look swapped, which a real cube cannot do. Check the stickers you are least sure of.',
      stickers: [],
    });
  }

  return errors.length ? { ok: false, errors } : { ok: true, state };
}
