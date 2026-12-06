import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector2, Vector3 } from 'three';
import { formatMove } from '../core/notation';
import { resolveDrag, snapToAxis } from './dragMath';

function cameraAt(x: number, y: number, z: number) {
  const camera = new PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(x, y, z);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

/** Drag a sticker on face `normal` of the cubie at `pos` in screen direction (dx, dy), y down. */
function drag(camera: PerspectiveCamera, normal: number[], pos: number[], dx: number, dy: number) {
  const d = {
    pointerId: 1,
    x: 0,
    y: 0,
    normal: new Vector3(...normal),
    pos: new Vector3(...pos),
  };
  return formatMove(resolveDrag(d, new Vector2(dx, dy).normalize(), camera, 800, 800));
}

describe('resolveDrag', () => {
  const front = cameraAt(0.3, 0.4, 10);

  it('dragging the right column of the front face up is R, down is R\'', () => {
    expect(drag(front, [0, 0, 1], [1, 0, 1], 0, -1)).toBe('R');
    expect(drag(front, [0, 0, 1], [1, -1, 1], 0, 1)).toBe("R'");
  });

  it('dragging the top row of the front face right is U\', left is U', () => {
    expect(drag(front, [0, 0, 1], [0, 1, 1], 1, 0)).toBe("U'");
    expect(drag(front, [0, 0, 1], [-1, 1, 1], -1, 0)).toBe('U');
  });

  it('dragging the middle column turns M', () => {
    // M follows L: front goes down.
    expect(drag(front, [0, 0, 1], [0, 0, 1], 0, 1)).toBe('M');
  });

  it('dragging the top face toward the viewer on the right is R\'', () => {
    const above = cameraAt(0.5, 8, 6);
    expect(drag(above, [0, 1, 0], [1, 1, 0], 0, 1)).toBe("R'");
  });

  it('dragging the front column of the right face up is F\'', () => {
    const right = cameraAt(8, 1, 3);
    expect(drag(right, [1, 0, 0], [1, 1, 1], 0, -1)).toBe("F'");
  });
});

describe('snapToAxis', () => {
  it('keeps only the dominant component', () => {
    expect(snapToAxis(new Vector3(0.1, -0.9, 0.2)).toArray()).toEqual([0, -1, 0]);
  });
});
