# Cubя

A 3D 3x3 cube you can play with and learn to solve, in the browser. Static site, no backend.

Play it: https://alonzofullscale.github.io/cubr/

- **Play:** scramble, turn by dragging stickers, buttons or keys, undo, timer, move count, best and recent times.
- **Learn:** ten beginner's-method lessons. Each one sets up a case, plays the algorithm one move at a
  time, then lets you try it yourself.

Design: [v1](docs/2026-12-06-rubiks-cube-design.md) ·
[plan](docs/2026-12-06-rubiks-cube-plan.md) ·
[hand gestures](docs/2026-12-06-hand-gestures-design.md) ·
[cube scan (parked)](docs/2026-12-06-cube-scan-design.md)

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # Vitest: engine, store, lessons, drag math, storage
npm run build    # static files in dist/ (relative paths, so any static host works)
```

## Controls

- **First visit:** a three-card tour (play, learn, hands) ending on "Try hand control". The **?**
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
  features/   play/, learn/ and gestures/, each with its own components, hooks and store
  lib/        Storage interface (localStorage today), time formatting
  ui/         buttons, icons, move strip, theme
```

Every turn, whatever its source, goes through one `dispatchMove`, which queues the animation and appends
`{move, t}` to the recording. `<Cube>` renders any state and takes `children` for overlays.

## Adding a lesson

Add an entry to `src/features/learn/lessons.ts`: an algorithm, the pieces to show in color, and the
text. The setup is the algorithm reversed. `npm test` checks that the case is real and that the
algorithm solves it.
