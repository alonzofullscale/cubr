import type { StickerFace } from '../../core/cube';

export interface ScanStep {
  face: StickerFace;
  /** Short name of the color toward the camera. */
  color: string;
  /** How to hold the cube, from the previous step. */
  hold: string;
  /** Rotation (radians, xyz) that turns the 3D preview so this face points at you. */
  preview: [number, number, number];
}

/**
 * Six holds that read every face in the orientation the facelet string wants: sides with
 * yellow on top, then yellow with blue at the top, then white with green at the top.
 */
export const SCAN_STEPS: readonly ScanStep[] = [
  { face: 'F', color: 'green', hold: 'Green center toward the camera, yellow center on top.', preview: [0, 0, 0] },
  { face: 'R', color: 'orange', hold: 'Turn the whole cube a quarter to the left: orange toward the camera, yellow still on top.', preview: [0, -Math.PI / 2, 0] },
  { face: 'B', color: 'blue', hold: 'A quarter to the left again: blue toward the camera, yellow on top.', preview: [0, Math.PI, 0] },
  { face: 'L', color: 'red', hold: 'Once more to the left: red toward the camera, yellow on top.', preview: [0, Math.PI / 2, 0] },
  { face: 'U', color: 'yellow', hold: 'Turn left again so green faces the camera, then tip the top toward the camera: yellow faces it, green at the bottom.', preview: [Math.PI / 2, 0, 0] },
  { face: 'D', color: 'white', hold: 'Go back to green facing the camera, then tip the bottom toward the camera: white faces it, green at the top.', preview: [-Math.PI / 2, 0, 0] },
];
