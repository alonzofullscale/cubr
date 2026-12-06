import type { Landmark } from './gestureMath';

/** One tracked hand. */
export interface DetectedHand {
  /** Points in the camera image: x and y from 0 to 1, z a rough depth. Good for where the hand is. */
  image: Landmark[];
  /** The same points in meters around the hand's center, with real depth. Good for its shape and angle. */
  world: Landmark[];
}

export interface HandTracker {
  /** Every hand in this video frame (up to two). */
  detect(video: HTMLVideoElement, timestampMs: number): DetectedHand[];
  close(): void;
}

const BASE = `${import.meta.env.BASE_URL}mediapipe`;

/** Download the model with progress reporting; the browser caches it after the first time. */
async function fetchModel(onProgress: (fraction: number) => void): Promise<Uint8Array> {
  const res = await fetch(`${BASE}/hand_landmarker.task`);
  if (!res.ok || !res.body) throw new Error(`Hand model failed to load (${res.status})`);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    if (total) onProgress(received / total);
  }
  const out = new Uint8Array(received);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/**
 * Load MediaPipe Hand Landmarker from our own static files. The library is imported
 * here, on demand, so it is not part of the main bundle.
 */
export async function createHandTracker(onProgress: (fraction: number) => void): Promise<HandTracker> {
  const [{ FilesetResolver, HandLandmarker }, model] = await Promise.all([
    import('@mediapipe/tasks-vision'),
    fetchModel(onProgress),
  ]);
  const fileset = await FilesetResolver.forVisionTasks(BASE);
  const create = (delegate: 'GPU' | 'CPU') =>
    HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: model, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.6,
      minTrackingConfidence: 0.5,
    });

  let landmarker: Awaited<ReturnType<typeof create>>;
  try {
    landmarker = await create('GPU');
  } catch {
    landmarker = await create('CPU');
  }

  return {
    detect(video, timestampMs) {
      const result = landmarker.detectForVideo(video, timestampMs);
      return result.landmarks.map((image, i) => ({ image, world: result.worldLandmarks[i] ?? image }));
    },
    close: () => landmarker.close(),
  };
}
