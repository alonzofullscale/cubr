# Cube Scan and Live Mirror — Design

Date: 2026-12-06 · Status: part 1 (guided scan) built 2026-12-07, with a solver; part 2 (live mirror) not started · Builds on [the v1 design](2026-12-06-rubiks-cube-design.md)

## Intent

Point a camera at your real cube, follow on-screen steps to scan its six faces, and get the same
cube in the app. Then, keeping one face toward the camera, turn the real cube and watch the digital
one follow. This is v2 item 1 ("camera scan") from the v1 design, without the solver, which stays
its own item.

Two parts, built in this order:

1. **Guided scan:** six faces, then a review where any misread sticker can be fixed, then a digital cube.
2. **Live mirror:** the app watches the face toward the camera and replays your turns on the digital cube.

## Goals

- A scan anyone can follow: one face at a time, with a picture of exactly how to hold the cube.
- Captures itself when the face is steady, so the user does not need a free hand to tap.
- Catches impossible results (wrong counts, a piece that cannot exist, a twisted corner) and says
  which sticker to look at, instead of building a broken cube.
- Live mirror that is right whenever it is sure, and says so when it is not.
- Everything runs on the device. No frame ever leaves the browser.

## Non-goals

- Solving the cube or a guided solve (separate v2 item; it will reuse the scanned state).
- Finding the cube anywhere in the picture. The user puts it in a guide square.
- Cubes other than 3x3, or color schemes other than the standard one (white opposite yellow, green
  opposite blue, red opposite orange). A mirrored scheme is detected and reported, not supported.
- Mirroring turns the camera cannot see (see "Limits"), or whole-cube rotations in the hand.
- Machine learning, OpenCV or any other large vision dependency.

## Limits we accept and tell the user about

Live mirror sees only the face toward the camera:

- **Back (B) turns and S slices don't change that face**, so they are invisible. A B turn makes the
  digital cube silently wrong until the next check fails.
- **M and E slices** are left out in this version: they are rare in beginner solving and add
  ambiguity.
- **Turning the whole cube in the hand** shows a different face, which reads as "lost track".
- **Several fast turns while the hands block the face** may have more than one explanation. The app
  then says "Lost track" and offers a quick re-scan instead of guessing.
- The camera needs a secure page: `localhost` works; testing on a phone over the network needs an
  HTTPS dev server.

## Design

### Where it lives

A third mode tab, **Scan**, next to Play and Learn:

```
src/
  core/
    facelets.ts        CubeState <-> 54-sticker facelet string, plus validation  (+ test)
  features/scan/
    ScanMode.tsx        phases: camera → scan (6 steps) → review → mirror
    useCamera.ts        getUserMedia, camera switch, permission and error states
    sampler.ts          frame → nine Lab colors from the guide square              (+ test)
    colors.ts           Lab readings → face letters, balanced 9-per-color          (+ test)
    scanSteps.ts        data: face, instruction, expected center, preview rotation
    ScanGuide.tsx       video, guide square, live color dots, capture progress
    FaceletEditor.tsx   unfolded net; tap a sticker to change its color
    tracker.ts          explain a new front-face reading as a turn               (+ test)
    useMirror.ts        reading loop, stability filter, dispatches turns
    scanStore.ts        scan phase, captured faces, references, mirror status
```

v1 changes are small: the third tab in `App.tsx`, and a `startFrom(state)` action in the Play store
so "Play this cube" can hand the scanned cube over (the timer is then ready, as after a scramble).
`<Cube>`, `dispatchMove` and the cube store are reused unchanged.

### Facelets (`core/facelets.ts`, pure)

The standard 54-letter facelet string in URFDLB order (U1..U9, R1..R9, F, D, L, B), each face read
left-to-right, top-to-bottom as you look at it: U with B at the top, D with F at the top, and the
four sides with U at the top. A later solver can take this string as is.

- `toFacelets(state)` and `fromFacelets(text)` convert both ways; `fromFacelets` returns either a
  state or a list of errors.
- Validation, in the order a person can act on it:
  1. each color appears 9 times;
  2. the six centers are six different colors, in the standard scheme (a mirrored scheme is
     detected and named);
  3. every edge and corner is a piece that exists (e.g. no white-yellow edge);
  4. no piece appears twice;
  5. edge flips are even, corner twists sum to a multiple of 3, and piece permutations have the same
     parity.
- Each error names the stickers involved, so the review can highlight them.

### Guided scan

`scanSteps.ts` is data, like the lessons. Six steps, each with an expected center, an instruction
and a preview orientation:

| Step | Face | How to hold it |
|---|---|---|
| 1 | F | Green center facing the camera, yellow center on top |
| 2 | R | Turn the whole cube left: orange center facing you, yellow still on top |
| 3 | B | Turn left again: blue facing you, yellow on top |
| 4 | L | Turn left again: red facing you, yellow on top |
| 5 | U | Turn left once more (green back in front), then tip the top toward you: yellow facing you |
| 6 | D | From green in front, tip the bottom toward you: white facing you |

These holds give exactly the facelet orientation above, so no remapping is needed.

Each step shows the digital cube, turned the way the user should hold theirs, with every face
except the one to scan in gray. This reuses `<Cube>` (inside a rotated group) and `isStickerColored`.

**Reading a face.**
- `sampler.ts` draws the guide square of the video into a small canvas (about 120 px), takes the
  median color of the middle 40% of each of the nine cells, and converts it to CIE Lab.
- The guide square is drawn over the video. With the selfie camera the preview is mirrored to feel
  natural, but sampling always uses the raw frame, and the overlay flips its cell order to match.

**Capturing.**
- A reading is steady when all nine colors stay within a small distance for about 0.8 s.
- Each steady reading is checked by a rough hue rule for the center only. If the center is the
  wrong color, the app says so ("That's the blue face; turn the cube so green faces you") and
  doesn't capture.
- Otherwise it captures, with a short haptic buzz where supported and a check mark. A Capture
  button is always there as a fallback, and any step can be redone.

**Colors (`colors.ts`, pure).**
- After the six faces, the six captured centers become the reference colors. This handles each
  camera, light and cube brand without fixed thresholds.
- All 54 stickers are assigned to the nearest reference, with each color allowed exactly 9 times.
  Assignment is greedy over the closest sticker-color pairs. This fixes the classic mix-ups (orange
  and red, white and yellow under warm light) where a plain nearest-color pick would give 10 of one
  and 8 of another.
- Each sticker keeps a confidence (how much nearer its color is than the runner-up). Low-confidence
  stickers are outlined in the review.

**Review.**
- An unfolded net and the 3D cube side by side. Tapping a sticker opens a six-color picker.
- Validation errors are listed in plain words and highlighted on the net.
- When valid, the buttons are **Play this cube** and **Mirror live**.
- No camera or permission denied: the same editor starts from a solved net, so colors can be
  entered by hand.

### Live mirror

The user holds the cube as in step 1 (green front, yellow on top) in the guide square and turns it.

**Reading loop (`useMirror.ts`).**
- About 10 readings a second through `requestAnimationFrame`, sampling only the guide square.
- A reading counts only when all nine stickers are confident and it has stayed the same for about
  0.3 s. Hands covering the cube give low-confidence or changing readings, which are skipped.
- The reference colors drift slowly toward confident readings of the front center, so the mirror
  copes with light that changes a little.

**Explaining a change (`tracker.ts`, pure).**
- Input: the current digital state and a new front-face reading that differs from what that state
  shows.
- It searches sequences of up to 2 turns from the 15 visible turns (U D L R F, each as quarter,
  prime and half) for those whose front face matches the reading.
- The shortest matching length wins. A turn is applied only when all matches of that length lead to
  the same state; otherwise the result is "ambiguous".
- No match within 2 turns means "lost".
- Matched turns go through the mirror cube's `dispatchMove`, so they animate and are recorded like
  any other input.

**Status shown under the cube.**
- Tracking (green dot).
- Unsure ("That was more than one turn I couldn't see; go slower").
- Lost track: **Re-scan** runs the six steps again; captures are quick once the references exist.

The mirror uses its own cube store (`createCubeStore()`, as Play and Learn do), so mirroring never
disturbs the Play cube until the user chooses "Play this cube".

## Testing

- **`core/facelets.ts`:**
  - `fromFacelets(toFacelets(s))` returns `s` for random scrambles.
  - A solved cube gives the known string.
  - Each validation rule catches a hand-made bad cube: flipped edge, twisted corner, two swapped
    pieces, wrong counts, mirrored scheme.
- **`colors.ts`:**
  - Synthetic Lab readings with noise and a warm color cast classify correctly.
  - The balanced assignment fixes a 10/8 red-orange split that the nearest-color pick gets wrong.
- **`sampler.ts`:** a drawn test image (a 3x3 grid of known colors) samples to those colors, both
  mirrored and not.
- **`tracker.ts`:**
  - For many random states and every visible turn, the front-face reading after the turn is
    explained as exactly that turn.
  - A B turn reads as no change.
  - Two-turn sequences are explained or flagged as ambiguous, and ambiguity is never silently
    resolved.
  - A whole-cube rotation reads as lost.
- **Camera, lighting and the real-cube flow** are checked by hand on a laptop webcam and a phone on
  a stand: a full scan, deliberate misreads fixed in the review, and about 20 single turns mirrored.

## Risks

| Risk | Mitigation |
|---|---|
| Red and orange, or white and yellow, confused under some light | References from the user's own centers; 9-per-color assignment; tap to fix |
| Glare on glossy stickers | Median over the middle of each cell; a tip to avoid direct light; low-confidence outline |
| Hands on the cube cause false turns | Confidence and stability filter; the tracker only accepts readings it can explain |
| Silent drift after an invisible B turn | The limit is shown up front; the next unexplained reading triggers "lost" and re-scan |
| Holding a phone and a cube at once | Auto-capture; a "phone on a stand or laptop webcam" tip; 44 px targets |

## Open questions (defaults if you don't say otherwise)

1. **Third tab vs a button in Play:** default is a third **Scan** tab.
2. **Auto-capture:** default is on, with a Capture button as fallback.
3. **Mirror depth:** default is up to 2 turns between readings. 1 is safer but makes the user turn
   slowly; 3 makes ambiguity much more common.
