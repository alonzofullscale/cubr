# Hand Gesture Control — Design

Date: 2026-12-06 · Status: approved and built · Builds on [the v1 design](2026-12-06-rubiks-cube-design.md)

## Intent

Turn the digital cube with your hands in the air, in front of the webcam, with no real cube and no
mouse. Point to aim, pinch to grab, move to turn. It is a new input method, like drag and keyboard,
so it works wherever turning already works: Play, and "Try it" in Learn.

This is separate from [the cube scan design](2026-12-06-cube-scan-design.md), which reads a real
cube. The two share only the camera helper.

## Goals

- It feels direct: the cube reacts within about 100 ms of the hand.
- Three gestures, all learnable in under a minute:

  | Gesture | Over the cube | Over empty space |
  |---|---|---|
  | **Point** (hand open, index finger leads) | A cursor dot hovers; the sticker under it lights up | Cursor moves |
  | **Pinch and move** (thumb + index together) | Turns that layer the way you move, exactly like dragging a sticker | Orbits the camera |
  | **Release** | Ends the gesture; nothing happens until the next pinch | Same |

- You always see what the camera sees: a small mirrored preview with the tracked hand drawn on it.
- Off by default. A **Hand control** toggle turns it on; mouse, touch and keys keep working alongside.
- Frames never leave the device. The model and its runtime are served from our own static files.

## Non-goals

- Custom gestures, two-hand gestures, or one gesture per move (for example "flick right = U").
  Pinch-and-drag on the actual layer is easier to learn than any gesture alphabet, and it reuses the
  drag logic.
- Phone-first use. It works on a phone on a stand with the front camera, but the target is a laptop
  webcam.
- Hand-based undo, scramble or menus. Those stay buttons and keys.

## Two hands (added 2026-12-06)

The first version used one hand. Two-hand control was added after the first round of feedback:

- **Roles by position, not by label:** with two hands in view, the one on the user's right turns
  layers and the one on the left rotates the whole cube. A **Turning hand** setting swaps them for
  left-handed use. Roles come from where each wrist is in the mirrored picture, because MediaPipe's
  left/right labels flip with a mirrored camera.
- **Holding hand:** a pinch anywhere rotates the view; it never grabs a sticker.
- **Turning hand:** a pinch within 60 px of the cube takes the nearest sticker. While pinched, each
  further 70 px of movement turns the layer again, and moving back undoes. The first turn needs 24 px,
  not the mouse's 10, because hands jitter more.
- **Priority:** when the holding hand pinches, the turning hand's grab is released and ignored until
  it pinches again, so the cube never turns while you rotate it.
- **One hand still works** as before: pinch a sticker to turn, empty space to rotate.
- **Pinch thresholds** were loosened to close at 0.4 and open at 0.6 hand sizes. MediaPipe's fingertip
  points sit at the tip centers, so touching fingers read about 0.2–0.35 apart.
- The card shows a live pinch meter for each hand, the number of hands seen, and fps.

### Revised: both hands turn, a fist rotates (2026-12-06)

Second round of feedback: both hands should turn layers, and closing the left hand should grab the
cube to reposition it. This replaces the turn/hold roles above:

- **Both hands turn.** Each hand's pinch drives its own drag controller with the turning settings
  above (24 px threshold, 60 px snap, 70 px repeat). A pinch in empty space does nothing.
- **A fist rotates.** Closing the hand grabs the whole cube at the palm center; moving it orbits the
  view and opening the hand lets go. A fist is read from the middle, ring and little fingertips coming
  within 0.55 hand sizes of the palm center (released above 0.75; an open hand reads about 1.3). It is
  checked before the pinch, because a fist also brings thumb and index together.
- **Which hand:** with two hands in view only the **Fist to rotate** hand (left by default) can
  rotate; the other hand's fist is ignored. A hand alone in view can do both.
- **Priority:** when the fist grabs, any pinch in progress is released and ignored until it pinches
  again, so the cube never turns while you reposition it.
- **Slots:** hands are told apart by side of the mirrored picture; a hand alone keeps the slot it
  had, so it does not change filters or controllers when the other leaves the frame.
- **Feedback:** the cursor grows and turns amber in a fist, green in a pinch; the skeleton uses the
  same colors. The card shows pinch meters for both hands and a fist meter for the rotating hand.

### Air cube (added 2026-12-06)

Third round of feedback, with a video: hold the cube as in real life and turn it with finger tricks,
no pointing. This is now the default control style ("Air cube"); the pinch style stays as "Pinch".

- **Hold:** both hands up, palms facing each other (the smaller of the two palms' cosines toward the
  other hand above 0.25 for 3 frames). Let go after 6 frames below 0, or a hand lost for 0.3 s.
- **Turn the whole cube** (later replaced by a fist, see below): both hands rotating together. Per axis, the rotation both hands share
  (same direction, the smaller amount) turns the view: yaw and pitch, by orbiting the camera from
  where it was at the grab. Releasing and grabbing again continues from there.
- **Finger tricks**, from the real ones:

  | Trick | What the hand does | Move from the front |
  |---|---|---|
  | Right wrist rolls the fingers away | layer's front goes up | R (toward you: R') |
  | Left wrist rolls the fingers toward you | layer's front goes down | L (away: L') |
  | Right index sweeps the top to the left | top's front goes left | U |
  | Left index sweeps the top to the right | top's front goes right | U' |

  A wrist roll is that hand's rotation about the screen's x beyond what both hands share; it fires
  past 35° and re-arms within 15°, so coming back is not the opposite move. A flick is the index tip
  moving 0.35 hand sizes toward the other hand within 0.15 s, relative to the palm; 0.35 s cooldown,
  and not while that wrist is rolled.
- **Any face:** a trick turns the face on that side of the screen at that moment (from the camera's
  right and up vectors), so after turning the cube the same trick reaches other faces. The tests
  check this physically in all 24 orientations.
- **Pose maths:** landmarks go into user space (x right, y up, z toward the user, in image heights);
  each palm's orientation comes from wrist, index, middle and little knuckles, with the cross
  product's sign fixed per hand so the normal points out of the palm. Code: `airMath.ts`.
- **Tuning:** the card shows live meters for palms facing, each wrist's roll and each index sweep,
  with the trigger marks. Thresholds are first guesses, to be tuned with real hands.

### Hands on screen (added 2026-12-06)

So the air cube feels held, two 3D hands copy the user's (`AirHands.tsx`): 21 joints and the bones
between them per hand, from the same tracked points, smoothed with a One Euro filter per coordinate.

- They live in the camera's frame around the cube's center, so they stay in front of the user while
  the cube turns between them, mirrored like the camera preview.
- Each hand is drawn at a fixed size (wrist to middle knuckle 1.5 units, about the cube's height)
  around its palm, so distance from the webcam does not change it.
- **Free:** where the hand is in the picture, floating in front of the cube, pale.
- **Holding:** each palm glides onto the cube's outline in the direction of that hand, the cube's
  extent along that direction plus room for the palm (the cube is wider corner-on than face-on). The
  cube hides fingers behind it, so they read as wrapped around it. Tinted green.
- A hand flashes blue when it makes a turn.

### Air cube: real depth and a fist to reposition (added 2026-12-06)

Feedback after trying it: rolling a wrist barely moved the on-screen hands, only R was reliable, and
repositioning by turning both hands was hard.

- **Real depth:** rolling a wrist tips the fingers toward or away from the camera, which the image
  points' rough, flattened depth barely shows. The hand's angle, the index flick and the drawn hand
  shape now come from MediaPipe's *world* landmarks (meters around the hand's center, real depth);
  image points only say where the hand is. A test flattens the image depth to zero and still reads R.
- **Easier triggers:** wrist roll 30° (re-arm within 12°); flick 0.25 hand sizes within 0.2 s.
- **Fist to reposition:** either hand closed into a fist grabs the cube; moving it orbits the view
  (the same rotate controller as Pinch mode), opening lets go. Only the first fist counts until it
  opens; pinches mean nothing here, so a hand cupped around the imaginary cube never grabs. While a
  fist is closed, holding and finger tricks pause, and the cube is grabbed afresh afterwards. The
  fisted hand turns amber on screen; the card shows a fist meter per hand. Code: `stepFists`.

### Air cube: holding keeps the cube still (added 2026-12-06)

Feedback: the cube was not stable while held. Holding used to turn the view by the rotation both
hands shared; real hands are never still and tracking adds noise, so the cube wobbled.

- Holding is now only a grip: it enables finger tricks and draws the hands on the cube, and the cube
  stays still. Repositioning is the fist's job. What both hands do together is still subtracted from
  each wrist's roll, so shifting the grip never turns a layer.
- Harder to drop the grip: it lets go after 15 frames in a row (about half a second) with the palms
  no longer facing each other (below 0.1, which includes palms toward the camera), or after a hand is
  lost for 0.5 s, so a quick trick or a noisy frame never drops it.

### Calmer repositioning (added 2026-12-06)

Feedback: repositioning with a fist was too sensitive. The camera's central area is stretched to fill
the view, and the turn then used the mouse's rate (a full turn per screen height), so a small hand
movement swung the cube most of the way round, and the shake at rest moved it too.

- A grabbing hand moves the view at 0.35 of the mouse's rate (`ORBIT_GAIN`).
- Nothing turns until the hand has moved 18 px from where it grabbed (`ORBIT_DEAD_ZONE`), so a
  fist held still keeps the cube still. Both live in `createOrbitFilter`, used by both modes' fists.
- The fist's position is smoothed harder than a pointer (One Euro, min cutoff 0.6 Hz, beta 3).

### Middle layers in the air (added 2026-12-06)

Feedback: no way to turn a middle layer in Air cube. Real cubers use the ring finger for M, but it
moves with its neighbours and a webcam cannot separate it, so the gesture is an index flick up or
down, either hand:

| Trick | What the finger does | Move from the front |
|---|---|---|
| Index flicks down | middle layer's front goes down | M |
| Index flicks up | middle layer's front goes up | M' |

- The same flick distance within 0.2 s as the U flick (0.35 hand sizes since the next section). A flick must point 1.2× more up/down than
  sideways to be M, and 1.2× more sideways to be U, so a diagonal flick does nothing.
- It turns the middle layer between the screen's left and right: after repositioning, that is E or
  S. Checked physically in all 24 orientations like the other tricks.
- Each turn now carries the hand that made it, so the right on-screen hand flashes.

The non-goal "two-hand gestures" below referred to a gesture alphabet; it is superseded by this.

### Tuned on real hands (added 2026-12-06)

Feedback: the right hand turned reliably, the left hardly at all. To check this without guessing, the
webcam recording the user shared was run through the real tracker, frame by frame, and replayed
through `stepAir`.

- **The left wrist rolls less.** Its peaks were about 28–32°, the right's 40–74°, so a 30° trigger
  caught the left only now and then. The roll trigger is now **20°**, re-arming within **10°**. Holding
  still, the roll noise stayed under 9°.
- **Flick noise caused false middle-layer turns.** At rest the right index tip wandered up to 0.29
  hand sizes within 0.2 s, past the 0.25 flick threshold: one false M while just holding. The flick
  distance is back to **0.35**.
- **A wrist rolling back flicked its index.** When a wrist snaps back to rest, the fingertip sweeps
  with it (0.58 hand sizes once), and the old check only looked at the roll *now*. A flick now
  needs the wrist unrolled (within the re-arm angle) across the whole flick window.
- **Regression tests on real data:** `airMath.real.test.ts` replays two stretches of that recording,
  saved as landmarks only (`__fixtures__/realHands.json`, no video): six seconds of holding still
  (must hold throughout and turn nothing) and the left wrist's roll (must turn L', with no flick).
  The still stretch fails on the old 0.25 flick and the roll stretch fails without the wrist-still
  check. The 20° trigger itself is not pinned by them: the left roll in that stretch peaks at 32°.
- What the recording cannot tell is which way the user meant each move, so directions are still
  the ones checked physically, not ones learned from this video.

### One finger per row (added 2026-12-06)

Feedback: fingers should turn the 1st, 2nd and 3rd layers too. The columns already had their
gestures (left wrist L, index up/down M, right wrist R); the rows now get one finger each, flicked
toward the other hand like U, pushing that row's front away from the flicking hand:

| Finger | Row | Right hand (pushes left) | Left hand (pushes right) |
|---|---|---|---|
| Index | 1st, top | U | U' |
| Middle | 2nd, middle | E' | E |
| Ring | 3rd, bottom | D' | D |

- Fingers drag their neighbours, the ring finger most. The finger that swept furthest wins, and only
  if it swept 1.4× further than the next one (`FINGER_DOMINANCE`); fingers sweeping together turn
  nothing. Same 0.35 hand sizes within 0.2 s, cooldown and still-wrist rule as before.
- Vertical flicks stay index only (M/M').
- The rows follow the screen like the other tricks: after repositioning, the middle row between top
  and bottom is whichever slice that is. Checked physically in all 24 orientations.
- The real-hand "holding still" replay still turns nothing with all three fingers watched. The
  recording has no middle or ring flicks, so how far a real ring finger moves on its own is
  untested; if D fires as E (or never fires), `FINGER_DOMINANCE` is the knob.

## Approach

| Option | Trade-off | Verdict |
|---|---|---|
| **MediaPipe Hand Landmarker** (`@mediapipe/tasks-vision`) | Google's in-browser model: 21 points per hand, GPU-accelerated, about 30 fps on a laptop. Costs a one-time download of about 23 MB (15 MB wasm runtime + 7.8 MB model), cached afterwards | **Chosen** |
| TensorFlow.js handpose | Similar accuracy, bigger and slower, and the older API | No |
| Our own skin-color or motion tracking | No download, but unreliable with backgrounds and lighting | No |

The library is loaded with a dynamic `import()` only when Hand control is switched on, so the normal
bundle and first load are unchanged.

## Design

### One drag pipeline for mouse and hand

Today `scene/useCubeDrag.ts` reads Pointer Events, raycasts, and calls `resolveDrag` (already pure
and tested in `dragMath.ts`). The only refactor is to split the "what happens on down / move / up at
a screen point" part into a small **drag controller** that does not care where the points come from:

```ts
const drag = createDragController({ camera, getCubies, onMove, orbit });
drag.down(x, y);   // raycast: on a sticker → layer drag; else → orbit drag
drag.move(x, y);   // past the threshold → resolveDrag → onMove (dispatchMove)
drag.up();
```

- The mouse/touch hook feeds it from Pointer Events (behavior unchanged).
- The hand feeds it from the pinch state machine.
- Both end in the same `dispatchMove`, so the move stream, undo, timer and lessons need no changes.
- Orbiting by hand sets the camera's angle around the cube directly and then calls
  `controls.update()`, so it stays in sync with OrbitControls.

### Files

```
src/
  lib/camera.ts                   getUserMedia, permission and error states (also used by scan)
  scene/dragController.ts         pointer-agnostic down/move/up → turn or orbit   (+ test)
  scene/useCubeDrag.ts            now just Pointer Events → dragController
  features/gestures/
    handTracker.ts                lazy-loads MediaPipe, runs detectForVideo per frame
    gestureMath.ts                smoothing, pinch with hysteresis, hand → screen (+ test)
    useHandControl.ts             frame loop: landmarks → gesture → dragController
    HandCursor.tsx                cursor dot over the 3D view (moved by ref, not state)
    CameraBubble.tsx              small mirrored preview with the hand skeleton drawn on top
    HandControlToggle.tsx         toggle, first-run tips, loading and error states
```

### From landmarks to a gesture (`gestureMath.ts`, pure)

- **Hand size:** the distance from the wrist to the middle-finger knuckle. Every threshold below is a
  fraction of it, so the hand's distance from the camera doesn't matter.
- **Cursor:** the midpoint of the thumb tip and index tip. Using the midpoint means the cursor
  doesn't jump when the pinch closes, which a fingertip-only cursor does.
  - It is smoothed with a One Euro filter: little smoothing when the hand moves fast, more when it is
    nearly still, so it is both steady and quick.
- **Mapping to the screen:**
  - The middle 70% of the camera frame maps to the whole cube viewport, so its edges are easy to reach.
  - x is mirrored, so moving your hand right moves the cursor right.
- **Pinch** starts below 0.25 × hand size and ends above 0.40 × hand size. The gap between the two
  thresholds stops a borderline pinch from flickering on and off.
  - A pinch also needs 2 consecutive frames before it counts, which filters single-frame glitches.
- **State machine:** `none → hover → pinched → hover`.
  - On entering `pinched`: `drag.down(cursor)`.
  - While pinched: `drag.move(cursor)`.
  - On leaving it, or if the hand is lost for more than about 200 ms: `drag.up()`.
- **One turn per pinch:** after a pinch has turned a layer, the controller ignores further movement
  until the pinch is released, just as a mouse drag does today. This avoids accidental double turns.

### Frame loop (`useHandControl.ts`)

- It runs on `requestAnimationFrame`, and only when a new video frame is available.
- Landmarks never go into React state. The cursor and the preview skeleton are written through refs,
  the same rule the turn animation follows.
- If inference falls behind, the loop drops frames instead of queueing them.
- It pauses when the tab is hidden and stops the camera when Hand control is switched off or the
  mode unmounts.

### UI

- **Toggle:** a **Hand control** toggle in the Play left panel and next to "Try it" in Learn. On
  mobile it sits in the same card as the turn buttons.
- **First time on:**
  1. A short card explains the three gestures, with small looping illustrations.
  2. The browser asks for the camera.
  3. A loading bar shows the model download.
- **Camera preview:** a rounded preview, about 180 px wide, in the bottom-right of the cube
  viewport. It shows a mirrored picture with the hand skeleton in the accent color, which turns green
  while pinching.
- **Cursor:** a ring over the 3D view. It turns blue over the cube and fills green while pinching.
  (Built this way instead of highlighting the sticker itself, which would have meant changing `<Cube>`.)
- **Status line** under the cube: "Show your hand", "Pinch a sticker and move it", "Turning…", or
  "Hand lost".
- **Errors:** no camera, permission denied, the model failing to load, or a GPU that isn't supported
  each get a plain message, and the toggle switches back off. The mouse always keeps working.

## Testing

- **`gestureMath.ts`:**
  - Pinch hysteresis on a synthetic distance sequence: no flicker at the boundary.
  - The 2-frame confirmation works.
  - The One Euro filter reduces jitter on noisy still input and keeps up with a fast sweep.
  - Mapping to the screen is mirrored and margins are applied.
  - The state machine produces the right down/move/up calls for scripted landmark sequences: hover
    only; pinch on a sticker and move; hand lost mid-pinch.
- **`dragController.ts`:**
  - down on a sticker, then move past the threshold, gives exactly one `onMove` with the move from
    `resolveDrag`.
  - down on empty space gives orbit calls and no move.
  - up resets everything.
  - Uses a real three.js camera and cube, as `dragMath.test.ts` already does.
- **Mouse regression:** dragging with the mouse behaves exactly as before. The existing drag tests
  stay green, and I check it by hand in the browser.
- **By hand with a laptop webcam:**
  - Each of the 9 visible-layer turns on a few faces.
  - Orbiting the view.
  - Hand leaving the frame mid-pinch.
  - Bright and dim rooms.
  - Measuring hand-to-turn latency and the frame rate.

## Risks

| Risk | Mitigation |
|---|---|
| Jittery cursor | One Euro filter; cursor at the pinch midpoint; layer chosen at pinch start, not continuously |
| Accidental pinch or double turn | Hysteresis, 2-frame confirmation, one turn per pinch |
| Slow on weak laptops or phones | GPU delegate with CPU fallback; frame dropping; show the measured fps in the status line in dev builds |
| Download size (about 23 MB) | Loaded only on opt-in; files cached by the browser; size shown on the card |
| Arm fatigue for long solves | Positioned as an extra way to play, not a replacement; mouse and keys always on |

## Open questions (defaults if you don't say otherwise)

1. **Scope:** default is Play and Learn "Try it". Lesson playback stays automatic.
2. **Scan design:** default is to keep it parked as a later feature. Gestures come first.
3. **Self-host vs CDN for the model:** default is self-host in `public/`. This works offline and
   sends no request to Google, at the cost of a bigger deploy.
