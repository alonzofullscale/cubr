import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Spherical, Vector3, type Camera } from 'three';
import { createDragController } from '../../scene/dragController';
import { useCubeContext } from '../../scene/Cube';
import { handInput } from './handStore';

interface Controls {
  target: Vector3;
  update(): void;
}

const ORIGIN = new Vector3();

/** Orbit the camera around the controls' target by a pixel drag, like OrbitControls does. */
function orbit(camera: Camera, controls: Controls | null, dx: number, dy: number, height: number) {
  const target = controls?.target ?? ORIGIN;
  const offset = camera.position.clone().sub(target);
  const s = new Spherical().setFromVector3(offset);
  s.theta -= (2 * Math.PI * dx) / height;
  s.phi = Math.min(Math.PI - 0.15, Math.max(0.15, s.phi - (2 * Math.PI * dy) / height));
  camera.position.copy(target).add(offset.setFromSpherical(s));
  camera.lookAt(target);
  controls?.update();
}

/**
 * Child of <Cube>: applies the hand's gesture events to the cube through the same
 * drag controller the mouse uses, once per rendered frame.
 */
export function HandDriver() {
  const { cubiesRef, onMove } = useCubeContext();
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as Controls | null;
  const size = useThree((s) => s.size);
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  const drag = useMemo(
    () =>
      createDragController({
        camera,
        size: () => sizeRef.current,
        cubies: () => cubiesRef.current,
        onMove: (m) => onMoveRef.current?.(m),
        onOrbit: (dx, dy) => orbit(camera, controls, dx, dy, sizeRef.current.height),
      }),
    [camera, controls, cubiesRef],
  );

  useFrame(() => {
    const events = handInput.events.splice(0);
    if (!onMoveRef.current) {
      drag.up();
      handInput.overCube = false;
      return;
    }
    const { width, height } = sizeRef.current;
    for (const e of events) {
      if (e.type === 'up') drag.up();
      else if (e.type === 'down') drag.down(e.at.x * width, e.at.y * height);
      else drag.move(e.at.x * width, e.at.y * height);
    }
    const c = handInput.cursor;
    handInput.overCube = c ? drag.isOverCube(c.x * width, c.y * height) : false;
  });

  return null;
}
