import { OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useLayoutEffect, type ReactNode } from 'react';
import { PerspectiveCamera } from 'three';

/** Where the camera looks from (before fitting its distance). */
export const VIEW = [1, 0.82, 1.25] as const;
/** Radius of a sphere around the cube with some breathing room. */
const FIT_RADIUS = 2.7;

/** Keeps the whole cube in view at any aspect ratio, portrait phones included. */
function FitCamera() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const aspect = useThree((s) => s.size.width / s.size.height);
  useLayoutEffect(() => {
    const vertical = (camera.fov * Math.PI) / 180;
    const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * aspect);
    const distance = FIT_RADIUS / Math.sin(Math.min(vertical, horizontal) / 2);
    camera.position.set(...VIEW).normalize().multiplyScalar(distance);
    camera.lookAt(0, 0, 0);
  }, [camera, aspect]);
  return null;
}

/** The 3D viewport: camera, lights and orbit controls around whatever cube it holds. */
export function Stage({ children }: { children: ReactNode }) {
  return (
    <Canvas dpr={[1, 2]} camera={{ fov: 30, position: [5, 4, 6] }} className="stage">
      <FitCamera />
      <ambientLight intensity={1.1} />
      <directionalLight position={[4, 8, 6]} intensity={1.8} />
      <directionalLight position={[-6, -4, -3]} intensity={0.6} />
      {children}
      <OrbitControls makeDefault enablePan={false} enableZoom={false} rotateSpeed={0.7} />
    </Canvas>
  );
}
