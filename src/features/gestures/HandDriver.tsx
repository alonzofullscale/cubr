import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Spherical, Vector3, type Camera } from 'three';
import { createDragController, type DragController } from '../../scene/dragController';
import { useCubeContext } from '../../scene/Cube';
import { AirHands } from './AirHands';
import { trickMove } from './airMath';
import { createOrbitFilter, type HandId } from './gestureMath';
import { handInput } from './handStore';

interface Controls {
  target: Vector3;
  update(): void;
}

/** Hand tuning, in viewport pixels. Hands jitter more than a mouse, so everything is wider. */
const HAND_THRESHOLD = 24;
const HAND_SNAP_RADIUS = 60;
const HAND_REPEAT_DISTANCE = 70;
/**
 * Camera frames arrive only 10 to 30 times a second (fewer in a dark room or on a slow
 * device), so a grabbing hand's movement is spread evenly over the time until the next
 * frame instead of applied at once, which made the cube step. Easing it out instead still
 * surged once per frame. The frame time comes from the measured rate, floored at this.
 */
const MIN_GLIDE_FPS = 5;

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

/**
 * Child of <Cube>: applies hand gesture events to the cube once per rendered frame.
 * Each hand's pinch drives its own drag controller, the same one the mouse uses (with
 * snapping and repeat turns). A fist drives one more controller that only rotates the view.
 * Air cube finger tricks turn the face on that side of the screen.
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

  /** Calms a grabbing hand before it turns the view; fresh for each grab. */
  const calm = useMemo(() => createOrbitFilter(), []);
  /** View movement (pixels) the hand has asked for but that has not glided in yet, and seconds left to glide it. */
  const glide = useRef({ x: 0, y: 0, left: 0 });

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
        onOrbit: (dx, dy) => {
          const [x, y] = calm.step(dx, dy);
          glide.current.x += x;
          glide.current.y += y;
          glide.current.left = 1 / Math.max(handInput.fps, MIN_GLIDE_FPS);
        },
      }),
    };
  }, [camera, controls, cubiesRef, calm]);

  useFrame((_, dt) => {
    const events = handInput.events.splice(0);
    const tricks = handInput.tricks.splice(0);
    if (!onMoveRef.current) {
      drags.left.up();
      drags.right.up();
      drags.rotate.up();
      glide.current = { x: 0, y: 0, left: 0 };
      handInput.overCube = { left: false, right: false };
      return;
    }
    const { width, height } = sizeRef.current;
    for (const e of events) {
      const drag = e.grip === 'fist' ? drags.rotate : drags[e.hand];
      if (e.grip === 'fist' && e.type === 'down') calm.reset();
      if (e.type === 'up') drag.up();
      else if (e.type === 'down') drag.down(e.at.x * width, e.at.y * height);
      else drag.move(e.at.x * width, e.at.y * height);
    }

    const g = glide.current;
    if (g.x || g.y) {
      // This frame's even share of what is left; the last share takes all of it.
      const k = g.left > dt ? dt / g.left : 1;
      orbit(camera, controls, g.x * k, g.y * k, height);
      g.x -= g.x * k;
      g.y -= g.y * k;
      g.left -= dt;
    }

    // Air cube: each trick turns whatever face is on that side of the screen.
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
