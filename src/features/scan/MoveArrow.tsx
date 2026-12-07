import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Euler, Quaternion, Vector3, type Group } from 'three';
import { LAYERS, quarterTurns, type Move } from '../../core/moves';
import { VIEW } from '../../scene/Stage';

/** Clear of the corners (a layer's corners reach about 2.12 from its axis). */
const RADIUS = 2.25;
const TUBE = 0.075;
const COLOR = '#ff2e88';

/** Turns the arrow's own z axis (the one it circles) onto the layer's axis. */
const TO_AXIS: Record<0 | 1 | 2, [number, number, number]> = {
  0: [0, Math.PI / 2, 0],
  1: [-Math.PI / 2, 0, 0],
  2: [0, 0, 0],
};

/**
 * A curved arrow around the layer `move` turns, pointing the way it turns, on the side of the
 * cube facing the default view. Lives in the cube's space (as a child of <Cube>).
 */
export function MoveArrow({ move }: { move: Move }) {
  const { axis, layer } = LAYERS[move.face];
  const rotation = TO_AXIS[axis];
  const turns = quarterTurns(move);
  const half = Math.abs(turns) === 2;
  // Short enough that the heads point across the screen, not away from you.
  const arc = half ? Math.PI * 0.6 : Math.PI * 0.42;

  // Center the arc on the part of the ring nearest the viewer.
  const { start, heads } = useMemo(() => {
    const toLocal = new Quaternion().setFromEuler(new Euler(...rotation)).invert();
    const v = new Vector3(...VIEW).applyQuaternion(toLocal);
    const mid = Math.atan2(v.y, v.x);
    const s = mid - arc / 2;
    // Right-hand positive turns go counter-clockwise in the ring's plane: head at the end.
    // A half turn goes either way, so it gets a head at each end.
    const head = (at: number, forward: boolean) => ({
      position: [RADIUS * Math.cos(at), RADIUS * Math.sin(at), 0] as [number, number, number],
      angle: forward ? at : at + Math.PI,
    });
    const end = head(s + arc, true);
    const begin = head(s, false);
    return { start: s, heads: half ? [end, begin] : turns > 0 ? [end] : [begin] };
  }, [rotation, arc, turns, half]);

  const pulse = useRef<Group>(null);
  useFrame(({ clock }) => {
    const k = 1 + Math.sin(clock.elapsedTime * 4) * 0.035;
    pulse.current?.scale.set(k, k, 1);
  });

  const offset: [number, number, number] = [0, 0, 0];
  offset[axis] = layer;

  return (
    <group position={offset} rotation={rotation}>
      <group ref={pulse}>
        <mesh rotation={[0, 0, start]}>
          <torusGeometry args={[RADIUS, TUBE, 12, 64, arc]} />
          <meshBasicMaterial color={COLOR} toneMapped={false} />
        </mesh>
        {heads.map((h, i) => (
          <mesh key={i} position={h.position} rotation={[0, 0, h.angle]}>
            <coneGeometry args={[0.24, 0.5, 20]} />
            <meshBasicMaterial color={COLOR} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
