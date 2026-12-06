import {
  FACE_NORMALS,
  isPieceSolved,
  pieceName,
  solvedState,
  stickers,
  type CubeState,
  type StickerFace,
} from '../../core/cube';
import { invert } from '../../core/moves';
import { format, parse } from '../../core/notation';

export interface Lesson {
  id: string;
  title: string;
  /** One line shown in the lesson list. */
  summary: string;
  explanation: string[];
  /** Moves from a solved cube to the lesson's case. */
  setup: string;
  algorithm: string;
  /** Pieces drawn in color; every other sticker is gray. */
  colored: string[];
  /** Faces whose stickers are drawn in color on every piece (for example all yellow). */
  coloredFaces?: StickerFace[];
}

const CENTERS = ['U', 'D', 'F', 'B', 'R', 'L'];
const CROSS = ['DF', 'DR', 'DB', 'DL'];
const D_CORNERS = ['DFR', 'DFL', 'DBR', 'DBL'];
const MIDDLE = ['FR', 'FL', 'BR', 'BL'];
const U_EDGES = ['UF', 'UR', 'UB', 'UL'];
const U_CORNERS = ['UFR', 'UFL', 'UBR', 'UBL'];
const FIRST_TWO_LAYERS = [...CENTERS, ...CROSS, ...D_CORNERS, ...MIDDLE];
const ALL = solvedState().map(pieceName);

/** The case is the algorithm run backwards from a solved cube. */
const caseFor = (algorithm: string) => format(invert(parse(algorithm)));

const lesson = (l: Omit<Lesson, 'setup'>): Lesson => ({ ...l, setup: caseFor(l.algorithm) });

export const LESSONS: Lesson[] = [
  lesson({
    id: 'notation',
    title: 'Reading moves',
    summary: 'What R, U and the apostrophe mean',
    explanation: [
      'Each letter turns one face a quarter turn clockwise, as if you were looking straight at that face: R is the right face, U the top, F the front.',
      "An apostrophe means counter-clockwise: R' undoes R. A 2 means a half turn.",
      "Watch R U R' U'. You will use this short sequence again and again.",
    ],
    algorithm: "R U R' U'",
    colored: ALL,
  }),
  lesson({
    id: 'cross-top',
    title: 'White cross: edge on top',
    summary: 'Bring a white edge straight down',
    explanation: [
      'Hold the cube with white on the bottom. The goal is a white cross whose side colors match the centers.',
      'Turn the top until the edge sits above its slot, with its side color matching the front center. Then a half turn of that face drops it into place.',
    ],
    algorithm: 'F2',
    colored: [...CENTERS, ...CROSS],
  }),
  lesson({
    id: 'cross-flipped',
    title: 'White cross: flipped edge',
    summary: 'Fix an edge whose white faces sideways',
    explanation: [
      'Here the edge is in the top layer, but its white sticker faces you instead of up, so F2 would put it in upside down.',
      "Move it aside with U', then R' F R carries it down the right side and brings the right face back, so the rest of the cross is untouched.",
    ],
    algorithm: "U' R' F R",
    colored: [...CENTERS, ...CROSS],
  }),
  lesson({
    id: 'corners',
    title: 'White corners',
    summary: 'Repeat R U R\' U\' until the corner drops in',
    explanation: [
      'Put the white corner in the top layer, right above the spot where it belongs (front right).',
      "Repeat R U R' U' until the corner is in place with white on the bottom. It always takes 1, 3 or 5 repeats, and the rest of the white layer comes back each time.",
    ],
    algorithm: "R U R' U' R U R' U' R U R' U'",
    colored: [...CENTERS, 'D', ...CROSS, ...D_CORNERS],
  }),
  lesson({
    id: 'middle-right',
    title: 'Middle layer: edge to the right',
    summary: 'Insert an edge into the front-right slot',
    explanation: [
      'Turn the cube so white is on the bottom. Find a top edge with no yellow, and turn the top until its front color matches the front center.',
      'If its top color matches the right center, this sequence takes it down to the right: the edge goes away, the corner comes along, and both meet in the slot.',
    ],
    algorithm: "U R U' R' U' F' U F",
    colored: FIRST_TWO_LAYERS,
  }),
  lesson({
    id: 'middle-left',
    title: 'Middle layer: edge to the left',
    summary: 'The mirror image, into the front-left slot',
    explanation: [
      'Same idea as the right side, mirrored. Use it when the top color of the edge matches the left center.',
      'If an edge is already in the middle layer but wrong, insert any top edge there first to kick it out.',
    ],
    algorithm: "U' L' U L U F U' F'",
    colored: FIRST_TWO_LAYERS,
  }),
  lesson({
    id: 'yellow-cross',
    title: 'Yellow cross',
    summary: 'Make a yellow plus sign on top',
    explanation: [
      'Only the yellow stickers matter now. Look at the top: you will see a dot, an L shape, a line or the cross.',
      "Hold a line left to right (or an L at the back left) and do F R U R' U' F'. Repeat until the cross appears.",
    ],
    algorithm: "F R U R' U' F'",
    colored: FIRST_TWO_LAYERS,
    coloredFaces: ['U'],
  }),
  lesson({
    id: 'yellow-edges',
    title: 'Match the yellow edges',
    summary: 'Line the cross up with the centers',
    explanation: [
      'Turn the top until at least two edges match their centers.',
      "If the matched ones are next to each other, hold them at the back and right, then do R U R' U R U2 R' U.",
    ],
    algorithm: "R U R' U R U2 R' U",
    colored: [...FIRST_TWO_LAYERS, ...U_EDGES],
  }),
  lesson({
    id: 'corner-positions',
    title: 'Place the yellow corners',
    summary: 'Move corners into their spots, twisted or not',
    explanation: [
      'A corner is in its spot when it has the right three colors, even if it is twisted.',
      "Hold a corner that is already in its spot at the front right. U R U' L' U R' U' L swaps the other three around it. Repeat if needed.",
    ],
    algorithm: "U R U' L' U R' U' L",
    colored: [...FIRST_TWO_LAYERS, ...U_EDGES, ...U_CORNERS],
  }),
  lesson({
    id: 'corner-twists',
    title: 'Twist the yellow corners',
    summary: "R' D' R D fixes the last twists",
    explanation: [
      "Hold a twisted corner at the front right. Repeat R' D' R D until its yellow faces up.",
      'The bottom looks broken while you do this. Do not panic: turn only the top (U) to bring the next twisted corner to the front right and keep going. Everything comes back at the end.',
    ],
    algorithm:
      "R' D' R D R' D' R D U R' D' R D R' D' R D R' D' R D R' D' R D U'",
    colored: ALL,
  }),
];

/** The lesson is done when its colored pieces are solved and its colored faces point home. */
export function lessonGoalMet(state: CubeState, lesson: Lesson): boolean {
  if (!lesson.colored.every((name) => isPieceSolved(state, name))) return false;
  const faces = lesson.coloredFaces ?? [];
  return state.every((c) =>
    stickers(c).every(
      (s) => !faces.includes(s.face) || s.normal.join(',') === FACE_NORMALS[s.face].join(','),
    ),
  );
}

/** Whether a sticker is drawn in color in this lesson. */
export function isStickerColored(lesson: Lesson, cubieName: string, face: StickerFace): boolean {
  return lesson.colored.includes(cubieName) || (lesson.coloredFaces?.includes(face) ?? false);
}
