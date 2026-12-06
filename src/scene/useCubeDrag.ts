import { useThree } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import { Raycaster, Vector2, Vector3, type Group } from 'three';
import type { Move } from '../core/moves';
import { findCubie, resolveDrag, snapToAxis, type Drag } from './dragMath';

/** Pixels the pointer must travel before a drag picks its direction. */
const THRESHOLD = 10;

interface Controls {
  enabled: boolean;
}

/**
 * Turn layers by dragging stickers. A drag that starts on the cube disables the orbit
 * controls; a drag on empty space orbits the camera as usual.
 */
export function useCubeDrag(cubiesRef: RefObject<Group | null>, onMove?: (move: Move) => void) {
  const { camera, gl, events } = useThree();
  const controls = useThree((s) => s.controls) as unknown as Controls | null;
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;
  const enabled = Boolean(onMove);

  useEffect(() => {
    if (!enabled) return;
    const canvas = gl.domElement;
    // OrbitControls listens on this element; a capture listener runs before it.
    const target = (events.connected as HTMLElement | undefined) ?? canvas;
    const raycaster = new Raycaster();
    let drag: Drag | null = null;

    const release = () => {
      drag = null;
      if (controls) controls.enabled = true;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };

    function down(e: PointerEvent) {
      if (drag || (e.pointerType === 'mouse' && e.button !== 0) || !cubiesRef.current) return;
      const rect = canvas.getBoundingClientRect();
      const ndc = new Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.intersectObject(cubiesRef.current, true)[0];
      const cubie = hit && findCubie(hit.object);
      if (!hit?.face || !cubie) return;

      const normal = snapToAxis(hit.face.normal.clone().transformDirection(hit.object.matrixWorld));
      const pos = cubie.getWorldPosition(new Vector3()).round();
      drag = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, normal, pos };
      if (controls) controls.enabled = false;
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    }

    function move(e: PointerEvent) {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const delta = new Vector2(e.clientX - drag.x, e.clientY - drag.y);
      if (delta.length() < THRESHOLD) return;
      const rect = canvas.getBoundingClientRect();
      const m = resolveDrag(drag, delta.normalize(), camera, rect.width, rect.height);
      release();
      onMoveRef.current?.(m);
    }

    function up(e: PointerEvent) {
      if (drag && e.pointerId === drag.pointerId) release();
    }

    target.addEventListener('pointerdown', down, { capture: true });
    return () => {
      target.removeEventListener('pointerdown', down, { capture: true });
      release();
    };
  }, [enabled, camera, gl, events.connected, controls, cubiesRef]);
}
