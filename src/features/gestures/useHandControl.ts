import { useEffect, type RefObject } from 'react';
import { CameraUnavailable, closeCamera, openCamera } from '../../lib/camera';
import {
  INITIAL_HANDS,
  OneEuroFilter,
  assignRoles,
  handFeatures,
  stepHands,
  type HandFeatures,
  type HandsState,
  type Landmark,
  type Role,
} from './gestureMath';
import { handInput, resetHandInput, useHandStore, type HandStatus } from './handStore';
import { createHandTracker, type HandTracker } from './handTracker';

export interface HandControlRefs {
  video: RefObject<HTMLVideoElement | null>;
  skeleton: RefObject<HTMLCanvasElement | null>;
  cursors: Record<Role, RefObject<HTMLDivElement | null>>;
}

// Finger bones between MediaPipe landmark indices.
const BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

const ROLE_COLOR: Record<Role, string> = { turn: '#4C8DFF', hold: '#F5B83D' };
const PINCHED_COLOR = '#2DBE6C';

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

function placeCursor(el: HTMLDivElement, role: Role, pinched: boolean) {
  const parent = el.parentElement;
  const c = handInput.cursors[role];
  if (!parent || !c) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.style.transform = `translate(${c.x * parent.clientWidth}px, ${c.y * parent.clientHeight}px)`;
  el.classList.toggle('is-pinched', pinched);
  if (role === 'turn') el.classList.toggle('is-over', handInput.overCube);
}

function statusOf(state: HandsState): HandStatus {
  if (state.count === 0) return 'no-hand';
  if (state.hold.phase === 'pinched') return 'holding';
  return state.turn.phase === 'pinched' ? 'pinched' : 'hover';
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
      const filters: Record<Role, [OneEuroFilter, OneEuroFilter]> = {
        turn: [new OneEuroFilter(), new OneEuroFilter()],
        hold: [new OneEuroFilter(), new OneEuroFilter()],
      };
      let hands: HandsState = INITIAL_HANDS;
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
        let detected: Landmark[][];
        try {
          detected = t.detect(video, now);
        } catch (e) {
          // Stop and say so, instead of failing silently on every frame.
          cancelAnimationFrame(frame);
          console.error('Hand tracking failed', e);
          fail(`Hand tracking stopped: ${e instanceof Error ? e.message : String(e)}`);
          return;
        }
        if (lastDetect) handInput.fps = 0.9 * handInput.fps + 0.1 * (1000 / (now - lastDetect));
        lastDetect = now;

        // Smooth each hand's cursor with the filter of the role it has this frame.
        const turnHand = useHandStore.getState().turnHand;
        const seen = detected.map((landmarks) => ({ landmarks, ...handFeatures(landmarks) }));
        const roles = assignRoles(seen, turnHand);
        const smoothed: HandFeatures[] = [];
        for (const role of ['turn', 'hold'] as const) {
          const hand = roles[role];
          const [fx, fy] = filters[role];
          handInput.pinch[role] = hand?.pinch ?? null;
          if (!hand) {
            fx.reset();
            fy.reset();
            continue;
          }
          smoothed.push({
            ...hand,
            cursor: { x: fx.filter(hand.cursor.x, now / 1000), y: fy.filter(hand.cursor.y, now / 1000) },
          });
        }

        const step = stepHands(hands, smoothed, now / 1000, turnHand);
        hands = step.state;
        handInput.events.push(...step.events);
        handInput.hands = hands.count;
        handInput.cursors = { turn: hands.turn.cursor, hold: hands.hold.cursor };

        if (skeleton) {
          drawSkeleton(
            skeleton,
            (['turn', 'hold'] as const).flatMap((role) => {
              const hand = roles[role];
              if (!hand) return [];
              return [{ landmarks: hand.landmarks, color: hands[role].phase === 'pinched' ? PINCHED_COLOR : ROLE_COLOR[role] }];
            }),
          );
        }
        for (const role of ['turn', 'hold'] as const) {
          const el = refs.cursors[role].current;
          if (el) placeCursor(el, role, hands[role].phase === 'pinched');
        }
        setStatus(statusOf(hands), hands.count);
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
      handInput.events.push({ type: 'up', hand: 'turn' }, { type: 'up', hand: 'hold' });
      // Still enabled but no longer active (e.g. Learn left "Try it"): paused, not off.
      if (useHandStore.getState().status !== 'error') setStatus(useHandStore.getState().enabled ? 'paused' : 'off');
    };
  }, [enabled, active, refs]);
}
