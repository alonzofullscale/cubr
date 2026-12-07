# Cubя

A 3D 3x3 cube you can play with and learn to solve, in the browser. Static site, no backend.

Play it: https://alonzofullscale.github.io/cubr/

- **Play:** scramble, turn by dragging stickers, buttons or keys, undo, timer, move count, best and recent times.
- **Learn:** ten beginner's-method lessons. Each one sets up a case, plays the algorithm one move at a
  time, then lets you try it yourself.
- **Scan:** show your real cube's six faces to the camera (or enter the colors by hand), fix any
  misread sticker, and see a 3D copy of your cube. Then follow the solution one move at a time: a
  pink arrow on the 3D cube shows which layer to turn and which way, with the move in notation
  and in words.

Design: [v1](docs/2026-12-06-rubiks-cube-design.md) ·
[plan](docs/2026-12-06-rubiks-cube-plan.md) ·
[hand gestures](docs/2026-12-06-hand-gestures-design.md) ·
[cube scan](docs/2026-12-06-cube-scan-design.md)

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # Vitest: engine, store, lessons, drag math, storage
npm run build    # static files in dist/ (relative paths, so any static host works)
```

## Controls

- **First visit:** a four-card tour (play, learn, scan, hands) ending on "Try hand control". The **?**
  button in the top bar shows it again. Seen once, it is remembered (`cubr.onboarded.v1`).
- **Use your hands:** the button on the cube turns hand control on, on every screen size. On a
  phone, the hand control card sits right under Scramble.

- Drag a sticker to turn its layer; drag around the cube to orbit the camera.
- Keys: `U D L R F B M E S`, Shift for counter-clockwise, Ctrl/Cmd+Z to undo.
- **Hand control** (Play, and "Try it" in Learn): switch it on and use the webcam. **Air cube**
  (default): hold your hands as if a cube were between them and use real finger tricks. Roll the
  right wrist for R/R', the left wrist for L/L', flick a finger toward the other hand to push its row (index U/U',
  middle E'/E, ring D'/D), flick an index down/up for M/M', and make a fist and move
  it to reposition the cube. 3D hands copy yours and close around the cube while you hold it. **Pinch**: pinch a sticker to turn, make a fist to rotate. It uses
  MediaPipe Hand Landmarker, loaded only when switched on (about 23 MB the first time). Video stays on
  the device. The model and wasm are served from `public/mediapipe`, which `npm install` fills
  (`scripts/setup-hand-model.mjs`; the model is downloaded from Google's model storage once).

## Layout

```
src/
  core/       pure cube engine: state, moves, notation, seeded scramble (no React, no three.js)
  store/      createCubeStore(): state, animation queue, {move, t} recording, dispatchMove
  scene/      <Cube state>, <Cubie>, drag + keyboard input, <Stage> canvas
  features/   play/, learn/, gestures/ and scan/, each with its own components, hooks and store
  lib/        Storage interface (localStorage today), time formatting
  ui/         buttons, icons, move strip, theme
```

Every turn, whatever its source, goes through one `dispatchMove`, which queues the animation and appends
`{move, t}` to the recording. `<Cube>` renders any state and takes `children` for overlays.

## Scan

- `core/facelets.ts` reads and writes the standard 54-letter facelet string (URFDLB) and says what
  is wrong with an impossible cube (wrong counts, a piece that does not exist, a flipped edge, a
  twisted corner, two swapped pieces), naming the stickers to check.
- First scan: a six-card guide (`ScanGuide.tsx`, remembered as `cubr.scanGuide.v1`), also behind
  "How to scan". Each side is asked for by two colors only, the middle square at the camera and the
  one on top, because left and right flip with a selfie camera.
- `features/scan/`: the camera reads the middle of each of the nine cells ten times a second and
  captures once the expected face is held still. Colors are matched in Lab against your own six
  centers, nine stickers per color, so lighting affects the references as much as the stickers.
- The solver is [min2phase.js](https://www.npmjs.com/package/min2phase.js) (Kociemba two-phase,
  MIT), run in a Web Worker: usually 18 to 21 moves. Nothing leaves the device.
- Not built yet: the live mirror (turn the real cube, the app follows); see the design doc.

## Adding a lesson

Add an entry to `src/features/learn/lessons.ts`: an algorithm, the pieces to show in color, and the
text. The setup is the algorithm reversed. `npm test` checks that the case is real and that the
algorithm solves it.
