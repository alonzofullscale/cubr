import { useEffect, type RefObject } from 'react';
import { CameraUnavailable, closeCamera, openCamera } from '../../lib/camera';
import { INITIAL_GESTURE, OneEuroFilter, handFeatures, stepGesture, type GesturePhase, type Landmark } from './gestureMath';
import { handInput, resetHandInput, useHandStore } from './handStore';
import { createHandTracker, type HandTracker } from './handTracker';

export interface HandControlRefs {
  video: RefObject<HTMLVideoElement | null>;
  skeleton: RefObject<HTMLCanvasElement | null>;
  cursor: RefObject<HTMLDivElement | null>;
}

// Finger bones between MediaPipe landmark indices.
const BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

function drawSkeleton(canvas: HTMLCanvasElement, landmarks: Landmark[] | null, pinched: boolean) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  if (!landmarks) return;
  const color = pinched ? '#2DBE6C' : '#4C8DFF';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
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

function placeCursor(el: HTMLDivElement, phase: GesturePhase) {
  const parent = el.parentElement;
  const c = handInput.cursor;
  if (!parent || !c) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.style.transform = `translate(${c.x * parent.clientWidth}px, ${c.y * parent.clientHeight}px)`;
  el.classList.toggle('is-pinched', phase === 'pinched');
  el.classList.toggle('is-over', handInput.overCube);
}

/**
 * While enabled and active: opens the camera, loads the hand model, and on every new
 * video frame turns the hand into gesture events for the scene. Per-frame work writes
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
      const fx = new OneEuroFilter();
      const fy = new OneEuroFilter();
      let gesture = INITIAL_GESTURE;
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
        let landmarks;
        try {
          landmarks = t.detect(video, now);
        } catch (e) {
          // Stop and say so, instead of failing silently on every frame.
          cancelAnimationFrame(frame);
          console.error('Hand tracking failed', e);
          fail(`Hand tracking stopped: ${e instanceof Error ? e.message : String(e)}`);
          return;
        }
        if (lastDetect) handInput.fps = 0.9 * handInput.fps + 0.1 * (1000 / (now - lastDetect));
        lastDetect = now;

        let hand = null;
        if (landmarks) {
          const f = handFeatures(landmarks);
          hand = {
            pinch: f.pinch,
            cursor: { x: fx.filter(f.cursor.x, now / 1000), y: fy.filter(f.cursor.y, now / 1000) },
          };
        } else {
          fx.reset();
          fy.reset();
        }

        handInput.pinch = hand?.pinch ?? null;
        const step = stepGesture(gesture, hand, now / 1000);
        gesture = step.state;
        handInput.events.push(...step.events);
        handInput.cursor = gesture.cursor;

        if (skeleton) drawSkeleton(skeleton, landmarks, gesture.phase === 'pinched');
        if (refs.cursor.current) placeCursor(refs.cursor.current, gesture.phase);
        setStatus(gesture.phase === 'none' ? 'no-hand' : gesture.phase);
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
      handInput.events.push({ type: 'up' });
      // Still enabled but no longer active (e.g. Learn left "Try it"): paused, not off.
      if (useHandStore.getState().status !== 'error') setStatus(useHandStore.getState().enabled ? 'paused' : 'off');
    };
  }, [enabled, active, refs]);
}
