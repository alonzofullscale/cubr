# 3D Cube Game v1: Implementation Plan

Source: [2026-12-06-rubiks-cube-design.md](2026-12-06-rubiks-cube-design.md). This plan only records
the decisions the design leaves open and the order of work.

## Order of work

1. **Scaffold.** Vite + React + TS, R3F + drei, Zustand, Vitest. `npm test` runs `src/**/*.test.ts`.
2. **`core/` tests first, then the engine.**
   - `cube.ts`: `Vec3`, `Cubie { id, home, pos, ori }`, `CubeState`, `solvedState()`, `applyMove`,
     `applyMoves`, `isSolved`, `isPieceSolved`, `pieceName`, `stickers(cubie)`.
   - `moves.ts`: `Move { face, amount: 1 | -1 | 2 }`, the 9 layer definitions (axis, layer, sign),
     `invertMove`, `invert`, `moveAngle`, `affectedCubies`, `moveFromRotation` (used by drag input).
   - `notation.ts`: `parse`, `format`, `formatMove`.
   - `scramble.ts`: `mulberry32(seed)`, `scramble(n, rng)`.
3. **`store/cubeStore.ts`.** `createCubeStore()` returns a Zustand store with `state`, `queue`,
   `recording: {move, t}[]`, `history` (for undo), `turnMs`, and the single `dispatchMove(move)`.
   `commitTurn()` is called by the scene when an animation finishes. `load(state)` replaces the state
   and clears queue, recording and history.
4. **`scene/`.** `<Cube state turn turnMs onTurnEnd onMove isStickerColored>{children}</Cube>`.
   Cubie transforms are set imperatively from `state`; `useFrame` rotates the turning layer through
   refs and calls `onTurnEnd` once. `<ConnectedCube store>` wires a store into `<Cube>`.
   `useCubeDrag` raycasts in a capture-phase `pointerdown`, disables OrbitControls during a sticker
   drag, and maps the drag to a move with `moveFromRotation`.
5. **`lib/storage.ts`.** Promise-based `Storage` interface (so a v2 API backend fits), localStorage
   implementation.
6. **Features.**
   - `play/`: scramble, timer (start = first recorded move, stop = solved commit), move counter,
     undo, reset, best + recent times, 12 turn buttons, keyboard, move history strip.
   - `learn/`: lessons as data, `useAlgorithmPlayer(moves, store)`, lesson list, notation strip,
     back/play/next/speed, explanation, "Try it" with goal check, progress saved.
7. **Layout + theme.** Dark theme from the approved mockups; desktop three-column layouts; mobile
   stacked with a bottom tab bar and 44px+ targets.
8. **Verify** in the browser at desktop and phone sizes; `npm test` and `npm run build` green.

## Decisions the design leaves to the builder

- **Coordinates:** x right, y up, z toward the viewer. Colors: U yellow, D white, F green,
  B blue, R orange, L red, so the beginner's method keeps white on the bottom and yellow on top.
- **Orientation** is stored as the world directions of each cubie's local x/y/z axes. That is one
  integer basis per cubie, used directly as the mesh's rotation matrix.
- **`isSolved`** groups stickers by the direction they face and checks that every group has one color,
  so whole-cube rotations (for example `R M' L'`) still count as solved.
- **Each mode gets its own cube store** (`createCubeStore()` twice) so switching between Play and
  Learn keeps both cubes. It's the same factory v2 races would need; there's nothing beyond that.
- **`<Cube>` gets the current turn as a prop** rather than reading a global store, so it stays
  independent of any one store. The prop changes once per turn; per-frame progress lives in refs.
- **Undo** pops `history` and dispatches the inverse; the recording stays append-only (a true move
  stream for v2). The move counter shows the history length.
- **Lessons** are `{ id, title, summary, explanation, setup, algorithm, colored, coloredFaces? }`.
  `colored` lists pieces (`"DF"`, `"DFR"`, centers `"U"`) drawn in color; `coloredFaces` colors
  every sticker of those faces. Everything else is gray. The lesson goal is met when every colored
  piece is solved and every `coloredFaces` sticker faces its own side.
- **Lesson tests:** every lesson parses; setup alone does not meet the goal; setup + algorithm does.

## Out of scope (v2)

Scan, solver, trails, ghost hands, drills, races. No stubs.
