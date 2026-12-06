import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Spherical, Vector3, type Camera } from 'three';
import { createDragController, type DragController } from '../../scene/dragController';
import { useCubeContext } from '../../scene/Cube';
import { AirHands } from './AirHands';
import { trickMove } from './airMath';
import type { HandId } from './gestureMath';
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
const HANDS: HandId[] = ['left', 'right'];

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

/** Put the camera at an angle around the controls' target, like OrbitControls does. */
function placeCamera(camera: Camera, controls: Controls | null, theta: number, phi: number) {
  const target = controls?.target ?? ORIGIN;
  const offset = camera.position.clone().sub(target);
  const s = new Spherical().setFromVector3(offset);
  s.theta = theta;
  s.phi = Math.min(Math.PI - 0.15, Math.max(0.15, phi));
  camera.position.copy(target).add(offset.setFromSpherical(s));
  camera.lookAt(target);
  controls?.update();
}

/**
 * Child of <Cube>: applies hand gesture events to the cube once per rendered frame.
 * Each hand's pinch drives its own drag controller, the same one the mouse uses (with
 * snapping and repeat turns). A fist drives one more controller that only rotates the view.
 * Air cube finger tricks turn the face on that side of the screen, and holding turns the view.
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

  const drags = useMemo(() => {
    const turn = (): DragController =>
      createDragController({
        camera,
        size: () => sizeRef.current,
        cubies: () => cubiesRef.current,
        onMove: (m) => onMoveRef.current?.(m),
        // No onOrbit: a pinch in empty space does nothing; rotating is the fist's job.
        threshold: HAND_THRESHOLD,
        snapRadius: HAND_SNAP_RADIUS,
        repeatDistance: HAND_REPEAT_DISTANCE,
      });
    return {
      left: turn(),
      right: turn(),
      rotate: createDragController({
        camera,
        size: () => sizeRef.current,
        cubies: () => null, // never grabs a sticker: every grab rotates
        onMove: () => {},
        onOrbit: (dx, dy) => orbit(camera, controls, dx, dy, sizeRef.current.height),
      }),
    };
  }, [camera, controls, cubiesRef]);

  /** Camera angle when the air cube was grabbed. */
  const grab = useRef<{ theta: number; phi: number } | null>(null);

  useFrame(() => {
    const events = handInput.events.splice(0);
    const tricks = handInput.tricks.splice(0);
    const view = handInput.view;
    if (!view) grab.current = null;
    if (!onMoveRef.current) {
      grab.current = null;
      drags.left.up();
      drags.right.up();
      drags.rotate.up();
      handInput.overCube = { left: false, right: false };
      return;
    }
    const { width, height } = sizeRef.current;
    for (const e of events) {
      const drag = e.grip === 'fist' ? drags.rotate : drags[e.hand];
      if (e.type === 'up') drag.up();
      else if (e.type === 'down') drag.down(e.at.x * width, e.at.y * height);
      else drag.move(e.at.x * width, e.at.y * height);
    }

    // Air cube: turn the view with the hands, then each trick turns whatever face is on that side.
    if (view) {
      const target = controls?.target ?? ORIGIN;
      if (!grab.current) {
        const s = new Spherical().setFromVector3(camera.position.clone().sub(target));
        grab.current = { theta: s.theta, phi: s.phi };
      }
      placeCamera(camera, controls, grab.current.theta - view.yaw, grab.current.phi - view.pitch);
    }
    if (tricks.length) {
      camera.updateMatrixWorld();
      const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      for (const trick of tricks) onMoveRef.current(trickMove(trick, [right.x, right.y, right.z], [up.x, up.y, up.z]));
    }

    for (const id of HANDS) {
      const c = handInput.cursors[id];
      handInput.overCube[id] = c ? drags[id].isOverCube(c.x * width, c.y * height) : false;
    }
  });

  return <AirHands />;
}
