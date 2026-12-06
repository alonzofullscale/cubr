import { Vector2, Vector3, type Camera, type Object3D } from 'three';
import { moveFromRotation, type Axis, type Layer, type Move } from '../core/moves';

export interface Drag {
  pointerId: number;
  x: number;
  y: number;
  /** Axis-aligned world normal of the face that was grabbed. */
  normal: Vector3;
  /** Rounded world position of the grabbed cubie. */
  pos: Vector3;
}

/** Snap a direction to the nearest axis (e.g. (0.1, 0.9, 0.2) becomes (0, 1, 0)). */
export function snapToAxis(v: Vector3): Vector3 {
  const abs = [Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)];
  const k = abs.indexOf(Math.max(...abs));
  const out = new Vector3();
  out.setComponent(k, Math.sign(v.getComponent(k)));
  return out;
}

export function findCubie(obj: Object3D | null): Object3D | null {
  while (obj && obj.userData.cubieId === undefined) obj = obj.parent;
  return obj;
}

/** Screen-space (pixels, y down) direction of a world direction `dir` starting at `from`. */
function screenDirection(from: Vector3, dir: Vector3, camera: Camera, width: number, height: number) {
  const a = from.clone().project(camera);
  const b = from.clone().add(dir).project(camera);
  return new Vector2(((b.x - a.x) * width) / 2, (-(b.y - a.y) * height) / 2);
}

/**
 * The move a drag means: of the two directions along the grabbed face, take the one whose
 * on-screen direction best matches the drag, then turn the layer that moves that way.
 */
export function resolveDrag(drag: Drag, delta: Vector2, camera: Camera, width: number, height: number): Move {
  const candidates = [0, 1, 2]
    .filter((k) => drag.normal.getComponent(k) === 0)
    .map((k) => new Vector3().setComponent(k, 1));

  let best = candidates[0];
  let bestScore = 0;
  for (const t of candidates) {
    const screen = screenDirection(drag.pos, t, camera, width, height).normalize();
    const score = screen.dot(delta);
    if (Math.abs(score) > Math.abs(bestScore)) {
      best = t;
      bestScore = score;
    }
  }

  // Surface moving along `dir` on face `normal` is a positive rotation about normal × dir.
  const dir = best.clone().multiplyScalar(Math.sign(bestScore) || 1);
  const rotationAxis = new Vector3().crossVectors(drag.normal, dir);
  const axis = [0, 1, 2].find((k) => rotationAxis.getComponent(k) !== 0) as Axis;
  const direction = Math.sign(rotationAxis.getComponent(axis)) as 1 | -1;
  const layer = Math.round(drag.pos.getComponent(axis)) as Layer;
  return moveFromRotation(axis, layer, direction);
}
