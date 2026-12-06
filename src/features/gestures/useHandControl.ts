import { useEffect, type RefObject } from 'react';
import { CameraUnavailable, closeCamera, openCamera } from '../../lib/camera';
import { Vector3 } from 'three';
import {
  INITIAL_AIR,
  INITIAL_FISTS,
  palmOf,
  stepAir,
  stepFists,
  toUser,
  worldToUser,
  type AirHand,
  type AirState,
  type FistState,
  type Trick,
} from './airMath';
import {
  INITIAL_HANDS,
  OneEuroFilter,
  assignHands,
  handFeatures,
  stepHands,
  type HandFrame,
  type HandId,
  type HandsState,
  type Landmark,
  type Point,
} from './gestureMath';
import { handInput, resetHandInput, useHandStore, type HandMode, type HandStatus } from './handStore';
import { createHandTracker, type DetectedHand, type HandTracker } from './handTracker';

export interface HandControlRefs {
  video: RefObject<HTMLVideoElement | null>;
  skeleton: RefObject<HTMLCanvasElement | null>;
  cursors: Record<HandId, RefObject<HTMLDivElement | null>>;
}

/** Finger bones between MediaPipe landmark indices. */
export const BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

const HANDS: HandId[] = ['left', 'right'];
const COLOR = { hover: '#4C8DFF', pinch: '#2DBE6C', fist: '#F5B83D', holding: '#2DBE6C' };

function drawSkeleton(canvas: HTMLCanvasElement, hands: { landmarks: Landmark[]; color: string }[]) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.lineWidth = 3;
  for (const { landmarks, color } of hands) {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [a, b] of BONES) {
      ctx.moveTo(landmarks[a].x * w, landmarks[a].y * h);
      ctx.lineTo(landmarks[b].x * w, landmarks[b].y * h);
    }
    ctx.stroke();
    for (const i of [4, 8]) {
      ctx.beginPath();
      ctx.arc(landmarks[i].x * w, landmarks[i].y * h, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

type Grip = 'hover' | 'pinch' | 'fist';

function placeCursor(el: HTMLDivElement, id: HandId, grip: Grip) {
  const parent = el.parentElement;
  const c = handInput.cursors[id];
  if (!parent || !c) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.style.transform = `translate(${c.x * parent.clientWidth}px, ${c.y * parent.clientHeight}px)`;
  el.classList.toggle('is-pinched', grip === 'pinch');
  el.classList.toggle('is-fist', grip === 'fist');
  el.classList.toggle('is-over', grip === 'hover' && handInput.overCube[id]);
}

/** Per hand: what its grip does right now. A fist on the hand that may not rotate does nothing. */
function gripsOf(state: HandsState, rotateHand: HandId): Record<HandId, Grip> {
  const of = (id: HandId): Grip => {
    const phase = state[id].phase;
    if (phase === 'pinch') return 'pinch';
    if (phase === 'fist' && (id === rotateHand || state.count === 1)) return 'fist';
    return 'hover';
  };
  return { left: of('left'), right: of('right') };
}

function statusOf(count: number, grips: Record<HandId, Grip>): HandStatus {
  if (count === 0) return 'no-hand';
  if (grips.left === 'fist' || grips.right === 'fist') return 'rotating';
  return grips.left === 'pinch' || grips.right === 'pinch' ? 'turning' : 'hover';
}

/** Which raw hand is which for the air cube: by side of the mirrored picture. */
function airSlots(found: DetectedHand[]): Record<HandId, AirHand | null> {
  const bySide = [...found].sort((a, b) => b.image[0].x - a.image[0].x); // mirrored: larger x is the user's left
  if (bySide.length >= 2) return { left: bySide[0], right: bySide[1] };
  if (bySide.length === 1) return 1 - bySide[0].image[0].x < 0.5 ? { left: bySide[0], right: null } : { left: null, right: bySide[0] };
  return { left: null, right: null };
}

/** Let go of everything the pointer mode was doing. */
function releasePointer() {
  handInput.events.push(
    { type: 'up', grip: 'pinch', hand: 'left' },
    { type: 'up', grip: 'pinch', hand: 'right' },
    { type: 'up', grip: 'fist', hand: 'left' },
  );
}

/** The hand that makes each finger trick. */
const TRICK_HAND: Record<Trick, HandId> = { R: 'right', "R'": 'right', U: 'right', L: 'left', "L'": 'left', "U'": 'left' };

/** One Euro filters for a hand on screen: its 21 real-3D points and where its palm is. */
class HandFilter {
  private shape = Array.from({ length: 63 }, () => new OneEuroFilter(1.5, 40));
  private palmAt = Array.from({ length: 3 }, () => new OneEuroFilter());
  readonly points = new Float32Array(63);
  readonly palm = new Vector3();
  filter(hand: AirHand, aspect: number, t: number) {
    hand.world.forEach((lm, i) => {
      const p = worldToUser(lm);
      this.points[i * 3] = this.shape[i * 3].filter(p.x, t);
      this.points[i * 3 + 1] = this.shape[i * 3 + 1].filter(p.y, t);
      this.points[i * 3 + 2] = this.shape[i * 3 + 2].filter(p.z, t);
    });
    const image = Float32Array.from(hand.image.flatMap((lm) => toUser(lm, aspect).toArray()));
    const at = palmOf(image);
    this.palm.set(this.palmAt[0].filter(at.x, t), this.palmAt[1].filter(at.y, t), this.palmAt[2].filter(at.z, t));
  }
  reset() {
    for (const f of [...this.shape, ...this.palmAt]) f.reset();
  }
}

/** A pair of One Euro filters for one point. */
class PointFilter {
  private x: OneEuroFilter;
  private y: OneEuroFilter;
  constructor(minCutoff?: number, beta?: number) {
    this.x = new OneEuroFilter(minCutoff, beta);
    this.y = new OneEuroFilter(minCutoff, beta);
  }
  filter(p: Point, t: number): Point {
    return { x: this.x.filter(p.x, t), y: this.y.filter(p.y, t) };
  }
  reset() {
    this.x.reset();
    this.y.reset();
  }
}

/**
 * While enabled and active: opens the camera, loads the hand model, and on every new
 * video frame turns up to two hands into gesture events for the scene. Per-frame work writes
 * to refs and `handInput` only; React state changes only when the status does.
 */
export function useHandControl(active: boolean, refs: HandControlRefs) {
  const enabled = useHandStore((s) => s.enabled);

  useEffect(() => {
    if (!enabled || !active) return;
    const { setStatus, setProgress, fail } = useHandStore.getState();
    let cancelled = false;
    let stream: MediaStream | null = null;
    let tracker: HandTracker | null = null;
    let frame = 0;

    setStatus('loading');
    setProgress(0);

    (async () => {
      try {
        stream = await openCamera('user');
        if (cancelled) return;
        tracker = await createHandTracker(setProgress);
        const video = refs.video.current;
        if (cancelled || !video) return;
        video.srcObject = stream;
        await video.play();
        if (!cancelled) run(video, tracker);
      } catch (e) {
        if (cancelled) return;
        fail(e instanceof CameraUnavailable ? e.message : 'Hand control could not start on this device.');
      }
    })();

    function run(video: HTMLVideoElement, t: HandTracker) {
      const filters = {
        left: { cursor: new PointFilter(), palm: new PointFilter() },
        right: { cursor: new PointFilter(), palm: new PointFilter() },
      };
      let hands: HandsState = INITIAL_HANDS;
      let air: AirState = INITIAL_AIR;
      let mode: HandMode = useHandStore.getState().mode;
      const handFilters = { left: new HandFilter(), right: new HandFilter() };
      let fists: FistState = INITIAL_FISTS;
      // Steadier than a pointer: a fist moving the cube should glide, not shake.
      const fistFilters = { left: new PointFilter(0.6, 3), right: new PointFilter(0.6, 3) };
      let lastVideoTime = -1;
      let lastDetect = 0;
      const skeleton = refs.skeleton.current;
      if (skeleton) {
        skeleton.width = video.videoWidth;
        skeleton.height = video.videoHeight;
      }

      const tick = () => {
        frame = requestAnimationFrame(tick);
        // Only new frames; if inference is slow, frames in between are simply skipped.
        if (video.readyState < 2 || video.currentTime === lastVideoTime) return;
        lastVideoTime = video.currentTime;
        const now = performance.now();
        const s = now / 1000;
        let found: DetectedHand[];
        try {
          found = t.detect(video, now);
        } catch (e) {
          // Stop and say so, instead of failing silently on every frame.
          cancelAnimationFrame(frame);
          console.error('Hand tracking failed', e);
          fail(`Hand tracking stopped: ${e instanceof Error ? e.message : String(e)}`);
          return;
        }
        const detected = found.map((h) => h.image);
        if (lastDetect) handInput.fps = 0.9 * handInput.fps + 0.1 * (1000 / (now - lastDetect));
        lastDetect = now;

        // Switching modes mid-way: drop whatever the other mode was holding.
        const nextMode = useHandStore.getState().mode;
        if (nextMode !== mode) {
          mode = nextMode;
          if (hands !== INITIAL_HANDS) releasePointer();
          hands = INITIAL_HANDS;
          air = INITIAL_AIR;
          fists = INITIAL_FISTS;
          handInput.fist = null;
          handInput.holding = false;
          handInput.air = null;
          handInput.points = { left: null, right: null };
          handInput.palms = { left: null, right: null };
        }
        if (mode === 'air') {
          const slots = airSlots(found);
          const aspect = video.videoWidth / video.videoHeight;

          // A fist repositions the cube; while one is closed, holding and tricks pause.
          const fistFrames = { left: null, right: null } as Record<HandId, HandFrame | null>;
          for (const id of HANDS) {
            const hand = slots[id];
            if (!hand) {
              fistFilters[id].reset();
              handInput.curl[id] = null;
              continue;
            }
            const f = handFeatures(hand.image as Landmark[]);
            handInput.curl[id] = f.curl;
            fistFrames[id] = { pinch: f.pinch, curl: f.curl, cursor: f.cursor, palm: fistFilters[id].filter(f.palm, s) };
          }
          const fistStep = stepFists(fists, fistFrames, s);
          fists = fistStep.state;
          handInput.events.push(...fistStep.events);
          handInput.fist = fists.owner;

          if (fists.owner) {
            air = INITIAL_AIR; // grab afresh after letting go
            handInput.holding = false;
          } else {
            const step = stepAir(air, slots, s, aspect);
            air = step.state;
            handInput.tricks.push(...step.tricks);
            for (const trick of step.tricks) handInput.trickAt[TRICK_HAND[trick]] = now;
            handInput.holding = step.holding;
            handInput.air = step.meters;
          }
          for (const id of HANDS) {
            const hand = slots[id];
            const f = handFilters[id];
            if (hand) {
              f.filter(hand, aspect, s);
              handInput.points[id] = f.points;
              handInput.palms[id] = f.palm;
            } else {
              f.reset();
              handInput.points[id] = null;
              handInput.palms[id] = null;
            }
          }
          handInput.hands = detected.length;
          handInput.cursors = { left: null, right: null };
          for (const id of HANDS) {
            const el = refs.cursors[id].current;
            if (el) placeCursor(el, id, 'hover');
          }
          if (skeleton) {
            drawSkeleton(
              skeleton,
              HANDS.flatMap((id) => {
                const hand = slots[id];
                const color = fists.owner === id ? COLOR.fist : air.holding ? COLOR.holding : COLOR.hover;
                return hand ? [{ landmarks: hand.image as Landmark[], color }] : [];
              }),
            );
          }
          setStatus(
            detected.length === 0 ? 'no-hand' : fists.owner ? 'rotating' : air.holding ? 'holding' : 'hover',
            detected.length,
          );
          return;
        }

        // Smooth each hand with the filters of the slot it has this frame. stepHands assigns
        // slots the same way from the same state, so filters and gestures stay paired.
        const rotateHand = useHandStore.getState().rotateHand;
        const seen = detected.map((landmarks) => ({ landmarks, ...handFeatures(landmarks) }));
        const slots = assignHands(seen, hands);
        const smoothed = [];
        for (const id of HANDS) {
          const hand = slots[id];
          const f = filters[id];
          handInput.pinch[id] = hand?.pinch ?? null;
          handInput.curl[id] = hand?.curl ?? null;
          if (!hand) {
            f.cursor.reset();
            f.palm.reset();
            continue;
          }
          smoothed.push({ ...hand, cursor: f.cursor.filter(hand.cursor, s), palm: f.palm.filter(hand.palm, s) });
        }

        const step = stepHands(hands, smoothed, s, rotateHand);
        hands = step.state;
        handInput.events.push(...step.events);
        handInput.hands = hands.count;
        handInput.cursors = { left: hands.left.cursor, right: hands.right.cursor };
        const grips = gripsOf(hands, rotateHand);

        if (skeleton) {
          drawSkeleton(
            skeleton,
            HANDS.flatMap((id) => {
              const hand = slots[id];
              return hand ? [{ landmarks: hand.landmarks, color: COLOR[grips[id]] }] : [];
            }),
          );
        }
        for (const id of HANDS) {
          const el = refs.cursors[id].current;
          if (el) placeCursor(el, id, grips[id]);
        }
        setStatus(statusOf(hands.count, grips), hands.count);
      };
      tick();
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      tracker?.close();
      closeCamera(stream);
      if (refs.video.current) refs.video.current.srcObject = null;
      // Let go of any grab in progress.
      resetHandInput();
      releasePointer();
      // Still enabled but no longer active (e.g. Learn left "Try it"): paused, not off.
      if (useHandStore.getState().status !== 'error') setStatus(useHandStore.getState().enabled ? 'paused' : 'off');
    };
  }, [enabled, active, refs]);
}
