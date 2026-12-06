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
  /** Pixels to travel before the first turn. Default DRAG_THRESHOLD. */
  threshold?: number;
  /** A grab this close to the cube (pixels) takes the nearest sticker. Default 0: exact. */
  snapRadius?: number;
  /** If set, each further travel of this many pixels in the same grab turns again. */
  repeatDistance?: number;
}

// Directions searched when snapping: 8 around the point.
const SNAP_DIRECTIONS = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);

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
 * the points come from (mouse, touch or a tracked hand). By default a grab turns one layer
 * once; `repeatDistance` lets it keep turning.
 */
export function createDragController(opts: DragControllerOptions): DragController {
  const raycaster = new Raycaster();
  const threshold = opts.threshold ?? DRAG_THRESHOLD;
  const snapRadius = opts.snapRadius ?? 0;
  let cube: (Drag & { done: boolean }) | null = null;
  let space: { x: number; y: number } | null = null;

  /** The sticker at (x, y), or with snapping the nearest one within the snap radius. */
  function pickNear(x: number, y: number) {
    const exact = pick(x, y);
    if (exact || !snapRadius) return exact;
    for (let r = snapRadius / 3; r <= snapRadius + 0.01; r += snapRadius / 3) {
      for (const [dx, dy] of SNAP_DIRECTIONS) {
        const hit = pick(x + dx * r, y + dy * r);
        if (hit) return hit;
      }
    }
    return null;
  }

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
      const hit = pickNear(x, y);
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
      if (!cube || (cube.done && !opts.repeatDistance)) return;
      const delta = new Vector2(x - cube.x, y - cube.y);
      if (delta.length() < (cube.done ? opts.repeatDistance! : threshold)) return;
      const { width, height } = opts.size();
      cube.done = true;
      // Re-anchor here; the grabbed face stays the same, so moving on repeats the turn
      // and moving back undoes it.
      cube.x = x;
      cube.y = y;
      opts.onMove(resolveDrag(cube, delta.normalize(), opts.camera, width, height));
    },

    up() {
      cube = null;
      space = null;
    },

    isOverCube: (x, y) => pickNear(x, y) !== null,
  };
}
