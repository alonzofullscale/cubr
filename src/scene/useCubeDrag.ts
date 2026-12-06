import { useThree } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import type { Group } from 'three';
import type { Move } from '../core/moves';
import { createDragController } from './dragController';

interface Controls {
  enabled: boolean;
}

/**
 * Turn layers by dragging stickers with a mouse or finger. A drag that starts on the cube
 * disables the orbit controls; a drag on empty space is left to OrbitControls.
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
    const drag = createDragController({
      camera,
      size: () => canvas.getBoundingClientRect(),
      cubies: () => cubiesRef.current,
      onMove: (m) => onMoveRef.current?.(m),
    });
    let pointerId: number | null = null;

    const local = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return [e.clientX - rect.left, e.clientY - rect.top] as const;
    };

    const release = () => {
      pointerId = null;
      drag.up();
      if (controls) controls.enabled = true;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };

    function down(e: PointerEvent) {
      if (pointerId !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (drag.down(...local(e)) !== 'cube') {
        drag.up();
        return;
      }
      pointerId = e.pointerId;
      if (controls) controls.enabled = false;
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    }

    function move(e: PointerEvent) {
      if (e.pointerId === pointerId) drag.move(...local(e));
    }

    function up(e: PointerEvent) {
      if (e.pointerId === pointerId) release();
    }

    target.addEventListener('pointerdown', down, { capture: true });
    return () => {
      target.removeEventListener('pointerdown', down, { capture: true });
      release();
    };
  }, [enabled, camera, gl, events.connected, controls, cubiesRef]);
}
