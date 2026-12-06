# 3D Rubik's Cube Web Game — Design

Date: 2026-12-06 · Status: draft for approval (rev 2: React, structured for v2)

## Intent

A browser game where you can play with a 3D Rubik's cube and learn to solve it. The tutorials teach the algorithms by showing them on the cube one move at a time, not as a list of letters. v1 is small and solid. The codebase is shaped so the five v2 features can be added as new modules without rewriting v1. We **avoid overengineering**: we build the structure v2 needs, but none of v2's features.

## Goals (v1)

- A 3D 3x3 cube that feels good to turn with a mouse and on a phone.
- **Play mode:** scramble, turn layers, undo, a timer, a move counter and solved detection.
- **Learn mode:** beginner's-method lessons that set up a case and play its algorithm one move at a time, then a "Try it" step.
- Progress kept in the browser. No account.

## Non-goals (v1)

- No backend, accounts, leaderboards or multiplayer.
- No cube sizes other than 3x3. No advanced methods. No automatic solver.
- No v2 feature code, even stubbed. We only leave room for it.

## Anti-goals

- Turning feels laggy, or React re-renders on every animation frame.
- Tutorials that are walls of notation text.
- Abstractions built for features we don't have yet, such as a plugin system or a dependency-injection container.

## Constraints

- Modern desktop and mobile browsers, static hosting (GitHub Pages, Netlify or Vercel).
- **React** (user's choice).

## Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| **React + react-three-fiber (R3F) + drei** | The 3D scene is written as React components and shares state with the UI. R3F is the standard way to use Three.js in React. | **Chosen** |
| React UI + plain Three.js in one `useEffect` | Fewer dependencies, but the scene lives outside React. Every v2 overlay, such as trails, ghost hands or a second cube for races, has to be wired in by hand. | Scales worse |
| Plain JS + Three.js (rev 1) | Leanest | Replaced: you asked for React |

## Stack (my calls, all standard choices)

- **Vite + React + TypeScript.** TypeScript is my call. Typed moves and cube state catch bugs early and make v2 work safer.
- **@react-three/fiber + @react-three/drei** for the scene (OrbitControls, RoundedBox).
- **Zustand** for app state. It's small, readable outside React (needed by the animation loop), and avoids prop drilling between the UI and the 3D scene.
- **Vitest** for tests on the cube logic.
- **React Router** is not used in v1. A simple mode switch is enough.

## The key decision for scaling: everything is a move stream

Every v2 feature is really something that **produces or consumes timestamped moves**:

| v2 feature | Relation to the move stream |
|---|---|
| Ghost races | Record a solve as `{move, t}[]` and replay it on a second cube |
| Spaced-repetition drills | Time from case shown to first move, then the correctness of the moves |
| "Why it works" trails | Watch each move and draw where the affected pieces travelled |
| Ghost hands | Map each move to a finger animation |
| Camera scan and guided solve | Build a cube state, run a solver, and feed the solver's moves to the lesson player |

So v1 builds three things cleanly and nothing more:

1. **`core/` — pure cube engine (no React, no Three.js).** It holds the state, `applyMove`, the notation parser, inverse, scramble, `isSolved`, and lookups like "which cubies does this move touch". Everything else depends on it. It is fully unit-tested.
2. **One move pipeline.** All input (drag, keyboard, lesson player, undo) calls a single `dispatchMove(move)`. That function updates the engine state, queues the animation, and appends `{move, t}` to a **solve recording**. v1 uses the recording for undo and the timer. v2 features subscribe to it.
3. **A `<Cube state={...} />` component that can render any state.** It is not tied to the global store. v2 can then show two cubes (races), a preview cube (drills) or a scanned cube without changes.

## Design

### Engine (`src/core`)
- 26 cubies with integer positions and an orientation, plus face moves U D L R F B with `'` and `2`, and M E S.
- `parse("R U R' U'")` turns a string into `Move[]`. `invert`, `scramble(n, rng)` (seeded, so a race can share a scramble later) and `isSolved` complete the API.
- State is immutable: `applyMove` returns a new state, which keeps undo and replay trivial.

### Rendering (`src/scene`)
- `<Cube>` renders 26 `<Cubie>` meshes with stickers.
- Turn animation runs **outside React state**. A `useFrame` loop reads the animation queue from the Zustand store, rotates the layer's pivot group through refs, and commits the new state only when the turn finishes. Result: about 150 ms turns at 60 fps with no per-frame re-renders.
- `<Cube>` accepts `children`, so v2 overlays (trails, hands) can be dropped in as child components.

### Input (`src/scene/useCubeDrag.ts`)
- Pointer Events: a raycast hits a sticker, and the drag vector is projected onto the face plane to choose the axis and direction, then `dispatchMove`.
- A drag on empty space orbits the camera through drei OrbitControls, which are disabled while a sticker drag is in progress.
- Keyboard shortcuts for face turns.

### Features (`src/features/<name>/`)
Each mode is a folder with its own components, hooks and store slice. v2 features become new folders.

- **play/:** scramble, timer (starts on the first turn, stops on solved), move counter, undo, and best and recent times.
- **learn/:** the lesson player (play, pause, step back and forward, speed, highlighted move strip) and "Try it" checking.
  - The **algorithm player** is a reusable hook, `useAlgorithmPlayer(moves)`. v2's guided solve and drills will reuse it.
  - Lessons are **data** (`lessons.ts`: `{ id, title, explanation, setup, algorithm }`). New lessons need no code.

### Persistence (`src/lib/storage.ts`)
- A small typed wrapper over localStorage behind a `Storage` interface: `getTimes`, `saveTime`, `getLessonProgress` and so on. v2's backend for ghost races can implement the same interface against an API without touching the features.

### Folder layout
```
src/
  core/            cube.ts, moves.ts, notation.ts, scramble.ts  (+ *.test.ts)
  scene/           Cube.tsx, Cubie.tsx, useCubeDrag.ts, animation.ts
  store/           cubeStore.ts (state, queue, recording, dispatchMove)
  features/
    play/          PlayPanel.tsx, useTimer.ts
    learn/         LessonList.tsx, LessonPlayer.tsx, useAlgorithmPlayer.ts, lessons.ts
  lib/             storage.ts
  ui/              shared buttons, layout
  App.tsx
```

### Testing
- Vitest on `core/`: for example, a move followed by its inverse returns the identity, `R` repeated 4 times returns the identity, `(R U R' U')` repeated 6 times returns the identity, `parse` round-trips, `isSolved` works, and every lesson's setup plus algorithm reaches the expected result.
- Rendering and input are checked by hand in the browser (desktop and phone).

## v2 (agreed, not in v1) — and where each one plugs in
1. **Camera scan and guided solve:** new `features/scan/`, a solver in `core/solver.ts`, and reuse of `useAlgorithmPlayer`.
2. **"Why it works" trails:** a `<Trails>` child of `<Cube>` that subscribes to the move stream.
3. **Ghost hands:** a `<GhostHands>` child of `<Cube>` with a move-to-finger map.
4. **Spaced-repetition drills:** new `features/drills/` that reads timing from the recording and stores data through `Storage`.
5. **Async ghost races:** new `features/race/` with two `<Cube>` instances, a seeded scramble, recordings replayed on the second cube, and the first backend behind the `Storage` interface.

## Left to the builder
- Colors, sticker gap, lighting and easing.
- UI layout, as long as it works one-handed on a phone.
- The exact lesson wording.
