import { describe, expect, it } from 'vitest';
import { FACE_NORMALS } from '../../core/cube';
import { FACELETS, FACE_ORDER } from '../../core/facelets';
import { SCAN_STEPS } from './scanSteps';

describe('scan steps', () => {
  it('scans every face once', () => {
    expect(SCAN_STEPS.map((s) => s.face).sort()).toEqual([...FACE_ORDER].sort());
  });

  it('asks for the side on top that the facelet string reads each face with', () => {
    for (const { face, top } of SCAN_STEPS) {
      const own = FACELETS.filter((f) => f.face === face).sort((a, b) => a.index - b.index);
      // From the center to the top-middle sticker is the way up.
      const up = own[1].pos.map((v, k) => v - own[4].pos[k]);
      expect(up.map((v) => v + 0)).toEqual(FACE_NORMALS[top].map((v) => v + 0));
    }
  });
});
