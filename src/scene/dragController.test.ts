import { describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { solvedState } from '../core/cube';
import { formatMove } from '../core/notation';
import { createDragController } from './dragController';

const SIZE = { width: 800, height: 800 };

function scene() {
  const camera = new PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0.3, 0.4, 10);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();

  const root = new Group();
  for (const c of solvedState()) {
    const g = new Group();
    g.userData.cubieId = c.id;
    g.position.set(...c.pos);
    g.add(new Mesh(new BoxGeometry(0.94, 0.94, 0.94)));
    root.add(g);
  }
  root.updateMatrixWorld(true);
  return { camera, root };
}

/** Screen position (px) of a world point. */
function screen(camera: PerspectiveCamera, x: number, y: number, z: number) {
  const p = new Vector3(x, y, z).project(camera);
  return [((p.x + 1) / 2) * SIZE.width, ((1 - p.y) / 2) * SIZE.height] as const;
}

function setup() {
  const { camera, root } = scene();
  const onMove = vi.fn();
  const onOrbit = vi.fn();
  const drag = createDragController({ camera, size: () => SIZE, cubies: () => root, onMove, onOrbit });
  return { camera, drag, onMove, onOrbit };
}

describe('dragController', () => {
  it('grabbing the front right sticker and moving up turns R once', () => {
    const { camera, drag, onMove } = setup();
    const [x, y] = screen(camera, 1, 0, 1.47);
    expect(drag.down(x, y)).toBe('cube');
    drag.move(x, y - 4); // below the threshold
    expect(onMove).not.toHaveBeenCalled();
    drag.move(x, y - 30);
    drag.move(x, y - 80); // same grab: no second turn
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(formatMove(onMove.mock.calls[0][0])).toBe('R');
  });

  it('grabbing empty space orbits and never turns', () => {
    const { drag, onMove, onOrbit } = setup();
    expect(drag.down(10, 10)).toBe('space');
    drag.move(30, 15);
    drag.move(50, 15);
    expect(onMove).not.toHaveBeenCalled();
    expect(onOrbit.mock.calls).toEqual([
      [20, 5],
      [20, 0],
    ]);
  });

  it('up ends the grab: later moves do nothing until the next down', () => {
    const { camera, drag, onMove, onOrbit } = setup();
    const [x, y] = screen(camera, 1, 0, 1.47);
    drag.down(x, y);
    drag.up();
    drag.move(x, y - 50);
    expect(onMove).not.toHaveBeenCalled();
    expect(onOrbit).not.toHaveBeenCalled();
  });

  it('reports whether a point is over the cube', () => {
    const { camera, drag } = setup();
    expect(drag.isOverCube(...screen(camera, 0, 0, 1.47))).toBe(true);
    expect(drag.isOverCube(5, 5)).toBe(false);
  });
});

describe('dragController for a hand', () => {
  function handSetup() {
    const { camera, root } = scene();
    const onMove = vi.fn();
    const drag = createDragController({
      camera,
      size: () => SIZE,
      cubies: () => root,
      onMove,
      threshold: 24,
      snapRadius: 60,
      repeatDistance: 70,
    });
    return { camera, drag, moves: () => onMove.mock.calls.map((c) => formatMove(c[0])) };
  }

  it('snaps a grab just outside the cube to the nearest sticker', () => {
    const { camera, drag } = handSetup();
    const [x, y] = screen(camera, 1.5, 0, 1.47);
    expect(drag.isOverCube(x + 30, y)).toBe(true);
    expect(drag.down(x + 30, y)).toBe('cube');
    expect(drag.down(x + 300, y)).toBe('space');
  });

  it('waits for the larger threshold, then keeps turning while the grab moves on', () => {
    const { camera, drag, moves } = handSetup();
    const [x, y] = screen(camera, 1, 0, 1.47);
    drag.down(x, y);
    drag.move(x, y - 20);
    expect(moves()).toEqual([]);
    drag.move(x, y - 30); // first turn
    drag.move(x, y - 60); // 30 more: not yet
    drag.move(x, y - 110); // 80 more: second turn
    drag.move(x, y - 30); // back down 80: undoes one
    expect(moves()).toEqual(['R', 'R', "R'"]);
  });
});
