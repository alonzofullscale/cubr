import type { StickerFace } from '../../core/cube';

export interface ScanStep {
  /** The side to point at the camera, named by its middle square. */
  face: StickerFace;
  /** The side that must be on top while scanning it. */
  top: StickerFace;
}

/**
 * Six holds that read every face in the orientation the facelet string wants: the four sides
 * with yellow on top, then yellow with blue on top, then white with green on top. Told by
 * color only, never by left or right: those flip with a selfie camera.
 */
export const SCAN_STEPS: readonly ScanStep[] = [
  { face: 'F', top: 'U' },
  { face: 'R', top: 'U' },
  { face: 'B', top: 'U' },
  { face: 'L', top: 'U' },
  { face: 'U', top: 'B' },
  { face: 'D', top: 'F' },
];
