import { Raycaster, Vector2, Vector3, type Camera, type Object3D } from 'three';
import type { Move } from '../core/moves';
import { findCubie, resolveDrag, snapToAxis, type Drag } from './dragMath';

/** Pixels a grab must travel before it picks a direction. */
export const DRAG_THRESHOLD = 10;

export interface DragControllerOptions {
  camera: Camera;
  /** Size of the viewport the points are measured in (CSS pixels, origin top-left). */
  size: () => { width: number; height: number };
  /** The group holding the cubies, or null while not mounted. */
  cubies: () => Object3D | null;
  onMove: (move: Move) => void;
  /** Called with pixel deltas while a grab on empty space moves. */
  onOrbit?: (dx: number, dy: number) => void;
}

export type Grab = 'cube' | 'space';

export interface DragController {
  /** Start a grab at (x, y). Returns what was grabbed. */
  down(x: number, y: number): Grab;
  move(x: number, y: number): void;
  up(): void;
  /** Whether (x, y) is over the cube, for hover feedback. */
  isOverCube(x: number, y: number): boolean;
}

/**
 * Turns "down / move / up at a screen point" into layer turns or orbiting, whatever
 * the points come from (mouse, touch or a tracked hand). A grab turns at most one layer.
 */
export function createDragController(opts: DragControllerOptions): DragController {
  const raycaster = new Raycaster();
  let cube: (Drag & { done: boolean }) | null = null;
  let space: { x: number; y: number } | null = null;

  function pick(x: number, y: number) {
    const root = opts.cubies();
    if (!root) return null;
    const { width, height } = opts.size();
    raycaster.setFromCamera(new Vector2((x / width) * 2 - 1, -(y / height) * 2 + 1), opts.camera);
    const hit = raycaster.intersectObject(root, true)[0];
    const cubie = hit && findCubie(hit.object);
    if (!hit?.face || !cubie) return null;
    return {
      normal: snapToAxis(hit.face.normal.clone().transformDirection(hit.object.matrixWorld)),
      pos: cubie.getWorldPosition(new Vector3()).round(),
    };
  }

  return {
    down(x, y) {
      this.up();
      const hit = pick(x, y);
      if (hit) {
        cube = { pointerId: 0, x, y, ...hit, done: false };
        return 'cube';
      }
      space = { x, y };
      return 'space';
    },

    move(x, y) {
      if (space) {
        opts.onOrbit?.(x - space.x, y - space.y);
        space = { x, y };
        return;
      }
      if (!cube || cube.done) return;
      const delta = new Vector2(x - cube.x, y - cube.y);
      if (delta.length() < DRAG_THRESHOLD) return;
      const { width, height } = opts.size();
      cube.done = true;
      opts.onMove(resolveDrag(cube, delta.normalize(), opts.camera, width, height));
    },

    up() {
      cube = null;
      space = null;
    },

    isOverCube: (x, y) => pick(x, y) !== null,
  };
}
