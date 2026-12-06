import { RoundedBox } from '@react-three/drei';
import { memo, type Ref } from 'react';
import { MeshStandardMaterial, Shape, ShapeGeometry, type Group } from 'three';
import type { Cubie as CubieData, StickerFace } from '../core/cube';

export const STICKER_COLORS: Record<StickerFace, string> = {
  U: '#FFD500',
  D: '#F4F6FA',
  F: '#16A34A',
  B: '#2563EB',
  R: '#FF7A1A',
  L: '#DC2640',
};

const GRAY = '#3A404D';
const BODY = '#0A0C10';

const material = (color: string) => new MeshStandardMaterial({ color, roughness: 0.35, metalness: 0 });
const MATERIALS = Object.fromEntries(
  Object.entries(STICKER_COLORS).map(([face, color]) => [face, material(color)]),
) as Record<StickerFace, MeshStandardMaterial>;
const GRAY_MATERIAL = material(GRAY);
const BODY_MATERIAL = new MeshStandardMaterial({ color: BODY, roughness: 0.6 });

function roundedSquare(size: number, radius: number) {
  const h = size / 2;
  const s = new Shape();
  s.moveTo(-h + radius, -h);
  s.lineTo(h - radius, -h);
  s.quadraticCurveTo(h, -h, h, -h + radius);
  s.lineTo(h, h - radius);
  s.quadraticCurveTo(h, h, h - radius, h);
  s.lineTo(-h + radius, h);
  s.quadraticCurveTo(-h, h, -h, h - radius);
  s.lineTo(-h, -h + radius);
  s.quadraticCurveTo(-h, -h, -h + radius, -h);
  return new ShapeGeometry(s, 4);
}

const STICKER_GEOMETRY = roundedSquare(0.8, 0.12);
const SURFACE = 0.472;

// Position and rotation that put a +z-facing sticker on each side of the cubie.
const PLACEMENT: Record<StickerFace, { position: [number, number, number]; rotation: [number, number, number] }> = {
  R: { position: [SURFACE, 0, 0], rotation: [0, Math.PI / 2, 0] },
  L: { position: [-SURFACE, 0, 0], rotation: [0, -Math.PI / 2, 0] },
  U: { position: [0, SURFACE, 0], rotation: [-Math.PI / 2, 0, 0] },
  D: { position: [0, -SURFACE, 0], rotation: [Math.PI / 2, 0, 0] },
  F: { position: [0, 0, SURFACE], rotation: [0, 0, 0] },
  B: { position: [0, 0, -SURFACE], rotation: [0, Math.PI, 0] },
};

/** Faces a cubie has stickers on, from its home position. */
export function homeFaces(cubie: CubieData): StickerFace[] {
  const [x, y, z] = cubie.home;
  const faces: StickerFace[] = [];
  if (x) faces.push(x > 0 ? 'R' : 'L');
  if (y) faces.push(y > 0 ? 'U' : 'D');
  if (z) faces.push(z > 0 ? 'F' : 'B');
  return faces;
}

interface CubieProps {
  cubie: CubieData;
  /** Faces drawn in color; the rest are gray. */
  colored: readonly StickerFace[];
  ref?: Ref<Group>;
}

/** One piece. Its transform is set by <Cube> through the ref, never through props. */
export const Cubie = memo(function Cubie({ cubie, colored, ref }: CubieProps) {
  return (
    <group ref={ref} matrixAutoUpdate={false} userData={{ cubieId: cubie.id }}>
      <RoundedBox args={[0.94, 0.94, 0.94]} radius={0.08} smoothness={3} material={BODY_MATERIAL} />
      {homeFaces(cubie).map((face) => (
        <mesh
          key={face}
          geometry={STICKER_GEOMETRY}
          material={colored.includes(face) ? MATERIALS[face] : GRAY_MATERIAL}
          {...PLACEMENT[face]}
        />
      ))}
    </group>
  );
});
