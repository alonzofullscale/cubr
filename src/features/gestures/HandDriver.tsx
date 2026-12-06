import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Spherical, Vector3, type Camera } from 'three';
import { createDragController, type DragController } from '../../scene/dragController';
import { useCubeContext } from '../../scene/Cube';
import type { Role } from './gestureMath';
import { handInput } from './handStore';

interface Controls {
  target: Vector3;
  update(): void;
}

/** Hand tuning, in viewport pixels. Hands jitter more than a mouse, so everything is wider. */
const HAND_THRESHOLD = 24;
const HAND_SNAP_RADIUS = 60;
const HAND_REPEAT_DISTANCE = 70;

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
 * Child of <Cube>: applies hand gesture events to the cube once per rendered frame.
 * The turning hand uses the same drag controller as the mouse (with snapping and
 * repeat turns); the holding hand only rotates the view.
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

  const drags = useMemo((): Record<Role, DragController> => {
    const rotate = (dx: number, dy: number) => orbit(camera, controls, dx, dy, sizeRef.current.height);
    return {
      turn: createDragController({
        camera,
        size: () => sizeRef.current,
        cubies: () => cubiesRef.current,
        onMove: (m) => onMoveRef.current?.(m),
        // Alone, the turning hand also rotates the view from empty space; with a
        // holding hand in view, rotating is that hand's job.
        onOrbit: (dx, dy) => handInput.hands <= 1 && rotate(dx, dy),
        threshold: HAND_THRESHOLD,
        snapRadius: HAND_SNAP_RADIUS,
        repeatDistance: HAND_REPEAT_DISTANCE,
      }),
      hold: createDragController({
        camera,
        size: () => sizeRef.current,
        cubies: () => null, // never grabs a sticker: every grab rotates
        onMove: () => {},
        onOrbit: rotate,
      }),
    };
  }, [camera, controls, cubiesRef]);

  useFrame(() => {
    const events = handInput.events.splice(0);
    if (!onMoveRef.current) {
      drags.turn.up();
      drags.hold.up();
      handInput.overCube = false;
      return;
    }
    const { width, height } = sizeRef.current;
    for (const e of events) {
      const drag = drags[e.hand];
      if (e.type === 'up') drag.up();
      else if (e.type === 'down') drag.down(e.at.x * width, e.at.y * height);
      else drag.move(e.at.x * width, e.at.y * height);
    }
    const c = handInput.cursors.turn;
    handInput.overCube = c ? drags.turn.isOverCube(c.x * width, c.y * height) : false;
  });

  return null;
}
