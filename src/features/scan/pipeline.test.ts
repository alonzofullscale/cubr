import { describe, expect, it } from 'vitest';
import { applyMoves, isSolved, solvedState, type StickerFace } from '../../core/cube';
import { fromFacelets, toFacelets } from '../../core/facelets';
import { mulberry32, scramble } from '../../core/scramble';
import { assignColors, couldBe, rgbToLab, type Rgb } from './colors';
import { looksLikeFace, readFace, type Pixels } from './sampler';
import { solveFacelets } from './solver';
import { SCAN_STEPS } from './scanSteps';

const STICKER: Record<StickerFace, Rgb> = {
  U: { r: 255, g: 213, b: 0 },
  D: { r: 236, g: 238, b: 232 },
  F: { r: 0, g: 150, b: 70 },
  B: { r: 10, g: 70, b: 175 },
  R: { r: 255, g: 95, b: 10 },
  L: { r: 190, g: 25, b: 45 },
};
const ORDER = 'URFDLB';
const SIZE = 60;

/** What the scanner samples: one face filling the guide square, black plastic between stickers. */
function photo(letters: string, light: number, rand: () => number): Pixels {
  const data = new Uint8ClampedArray(SIZE * SIZE * 4);
  const cell = SIZE / 3;
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      const cx = x % cell;
      const cy = y % cell;
      const plastic = cx < 2 || cx >= cell - 2 || cy < 2 || cy >= cell - 2;
      const c = plastic ? { r: 12, g: 12, b: 14 } : STICKER[letters[Math.floor(y / cell) * 3 + Math.floor(x / cell)] as StickerFace];
      const n = () => (rand() - 0.5) * 20;
      data[i] = c.r * light + n();
      data[i + 1] = c.g * light + n();
      data[i + 2] = c.b * light + n();
      data[i + 3] = 255;
    }
  return { data, width: SIZE, height: SIZE };
}

describe('scan pipeline', () => {
  it('scans a scrambled cube face by face and solves it', () => {
    const rand = mulberry32(5);
    for (let k = 0; k < 15; k++) {
      const start = applyMoves(solvedState(), scramble(25, rand));
      const truth = toFacelets(start);
      const readings = new Array(54);
      for (const step of SCAN_STEPS) {
        const f = ORDER.indexOf(step.face);
        const px = photo(truth.slice(f * 9, f * 9 + 9), 0.65 + rand() * 0.45, rand);
        expect(looksLikeFace(px)).toBe(true);
        const labs = readFace(px).map(rgbToLab);
        expect(couldBe(labs[4], step.face)).toBe(true);
        labs.forEach((lab, j) => (readings[f * 9 + j] = lab));
      }
      const { facelets } = assignColors(readings);
      expect(facelets).toBe(truth);
      const parsed = fromFacelets(facelets);
      expect(parsed.ok).toBe(true);
      expect(isSolved(applyMoves(start, solveFacelets(facelets)))).toBe(true);
    }
  });

  it('does not take a blank wall for a face', () => {
    const data = new Uint8ClampedArray(SIZE * SIZE * 4).fill(110);
    expect(looksLikeFace({ data, width: SIZE, height: SIZE })).toBe(false);
  });
});
