import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { HAND_SIZE, cubeReach, palmOf, placement, type Placement } from './airMath';
import type { HandId } from './gestureMath';
import { handInput, useHandStore } from './handStore';
import { BONES } from './useHandControl';

interface Controls {
  target: Vector3;
}

const HANDS: HandId[] = ['left', 'right'];
const JOINTS = 21;
/** Bones that make up the palm are drawn thicker, so it reads as a hand, not a wireframe. */
const PALM_BONES = new Set(['0,1', '0,5', '5,9', '9,13', '13,17', '0,17']);
const FREE = new Color('#C9D3E6');
const HELD = new Color('#8FE0B3');
const FLASH = new Color('#4C8DFF');
const FIST = new Color('#F5B83D');
const FLASH_MS = 250;
/** How fast the hands move between free and holding placement, per second. */
const EASE = 10;

const ORIGIN = new Vector3();
const UP = new Vector3(0, 1, 0);
const ZERO = new Matrix4().makeScale(0, 0, 0);

/**
 * Two 3D hands that copy the user's, drawn in the camera's frame around the cube. Free
 * hands float in front of the cube where the camera sees them; holding hands glide in so
 * the palms rest on the cube's sides and the cube hides the fingers behind it.
 */
export function AirHands() {
  const mode = useHandStore((s) => s.mode);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as Controls | null;
  const group = useRef<Group>(null);
  const joints = useRef<InstancedMesh>(null);
  const bones = useRef<InstancedMesh>(null);
  const current = useRef<Record<HandId, Placement | null>>({ left: null, right: null });
  const tmp = useMemo(
    () => ({ a: new Vector3(), b: new Vector3(), m: new Matrix4(), q: new Quaternion(), s: new Vector3(), c: new Color() }),
    [],
  );

  // Hidden until tracked, with colors set up front so the material is built with them.
  useLayoutEffect(() => {
    for (const m of [joints.current, bones.current]) {
      if (!m) continue;
      for (let i = 0; i < m.count; i++) {
        m.setMatrixAt(i, ZERO);
        m.setColorAt(i, FREE);
      }
      m.instanceMatrix.needsUpdate = true;
    }
  }, [mode]);

  useFrame((_, dt) => {
    const g = group.current;
    const jm = joints.current;
    const bm = bones.current;
    if (!g || !jm || !bm) return;
    // The hands live in the camera's frame, centered on the cube: they stay in front of you
    // while the cube turns between them.
    g.position.copy(controls?.target ?? ORIGIN);
    g.quaternion.copy(camera.quaternion);

    const k = 1 - Math.exp(-EASE * dt);
    const holding = handInput.view !== null;
    // Directions here are in the camera's frame; the cube's outline is measured in its own.
    const reach = (dir: Vector3) => cubeReach(dir.clone().applyQuaternion(camera.quaternion));
    const now = performance.now();
    HANDS.forEach((id, h) => {
      const pts = handInput.points[id];
      const palmAt = handInput.palms[id];
      const base = h * JOINTS;
      if (!pts || !palmAt) {
        current.current[id] = null;
        for (let i = 0; i < JOINTS; i++) jm.setMatrixAt(base + i, ZERO);
        for (let i = 0; i < BONES.length; i++) bm.setMatrixAt(h * BONES.length + i, ZERO);
        return;
      }
      // Ease between free and holding placement so the hands glide onto the cube.
      const goal = placement(pts, palmAt, handInput.palms[id === 'left' ? 'right' : 'left'], holding, reach);
      const p = current.current[id] ?? { at: goal.at.clone(), scale: goal.scale };
      p.at.lerp(goal.at, k);
      p.scale += (goal.scale - p.scale) * k;
      current.current[id] = p;
      const palm = palmOf(pts);
      const toScene = (i: number, out: Vector3) =>
        out.set(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]).sub(palm).multiplyScalar(p.scale).add(p.at);
      const size = HAND_SIZE;
      const color = tmp.c
        .copy(handInput.fist === id ? FIST : handInput.view ? HELD : FREE)
        .lerp(FLASH, Math.max(0, 1 - (now - handInput.trickAt[id]) / FLASH_MS));

      for (let i = 0; i < JOINTS; i++) {
        const r = size * (i === 0 ? 0.17 : [4, 8, 12, 16, 20].includes(i) ? 0.1 : 0.11);
        tmp.m.compose(toScene(i, tmp.a), tmp.q.identity(), tmp.s.setScalar(r));
        jm.setMatrixAt(base + i, tmp.m);
        jm.setColorAt(base + i, color);
      }
      BONES.forEach(([from, to], i) => {
        const a = toScene(from, tmp.a);
        const b = toScene(to, tmp.b);
        const length = a.distanceTo(b);
        const r = size * (PALM_BONES.has(`${from},${to}`) ? 0.16 : 0.1);
        tmp.q.setFromUnitVectors(UP, b.clone().sub(a).normalize());
        tmp.m.compose(a.add(b).multiplyScalar(0.5), tmp.q, tmp.s.set(r, length, r));
        bm.setMatrixAt(h * BONES.length + i, tmp.m);
        bm.setColorAt(h * BONES.length + i, color);
      });
    });
    for (const m of [jm, bm]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  });

  if (mode !== 'air') return null;
  return (
    <group ref={group}>
      <instancedMesh ref={joints} args={[undefined, undefined, JOINTS * 2]} frustumCulled={false}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshStandardMaterial roughness={0.6} />
      </instancedMesh>
      <instancedMesh ref={bones} args={[undefined, undefined, BONES.length * 2]} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 12]} />
        <meshStandardMaterial roughness={0.6} />
      </instancedMesh>
    </group>
  );
}
