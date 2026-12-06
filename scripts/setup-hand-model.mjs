// Copies the MediaPipe wasm runtime into public/ and downloads the hand model once,
// so hand control is served from our own static files (no CDN at runtime).
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'mediapipe');
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

mkdirSync(out, { recursive: true });
for (const file of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  copyFileSync(join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm', file), join(out, file));
}

const model = join(out, 'hand_landmarker.task');
if (!existsSync(model)) {
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`Could not download the hand model (${res.status}) from ${MODEL_URL}`);
  writeFileSync(model, Buffer.from(await res.arrayBuffer()));
}
console.log('Hand model ready in public/mediapipe');
