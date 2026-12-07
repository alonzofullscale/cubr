import { describe, expect, it } from 'vitest';
import { applyMoves, solvedState, type StickerFace } from '../../core/cube';
import { toFacelets } from '../../core/facelets';
import { mulberry32, scramble } from '../../core/scramble';
import { assignColors, colorDistance, couldBe, guessFamily, rgbToLab, type Rgb } from './colors';
import { readFace } from './sampler';

/** Typical sticker colors of a standard cube, in sRGB. */
const STICKER: Record<StickerFace, Rgb> = {
  U: { r: 255, g: 213, b: 0 }, // yellow
  D: { r: 240, g: 240, b: 236 }, // white
  F: { r: 0, g: 155, b: 72 }, // green
  B: { r: 0, g: 70, b: 173 }, // blue
  R: { r: 255, g: 88, b: 0 }, // orange
  L: { r: 196, g: 20, b: 40 }, // red
};

const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

/** A camera's view of a sticker: a color cast, a brightness change and noise. */
function photograph(c: Rgb, rand: () => number, cast = { r: 1, g: 1, b: 1 }, light = 1): Rgb {
  const n = () => (rand() - 0.5) * 24;
  return { r: clamp(c.r * cast.r * light + n()), g: clamp(c.g * cast.g * light + n()), b: clamp(c.b * cast.b * light + n()) };
}

function readCube(facelets: string, rand: () => number, cast?: Rgb, light?: (i: number) => number) {
  return facelets.split('').map((f, i) => rgbToLab(photograph(STICKER[f as StickerFace], rand, cast, light?.(i) ?? 1)));
}

describe('rgbToLab', () => {
  it('gives the known values for white, black and pure red', () => {
    const white = rgbToLab({ r: 255, g: 255, b: 255 });
    expect(white.L).toBeCloseTo(100, 0);
    expect(Math.abs(white.a) + Math.abs(white.b)).toBeLessThan(0.5);
    expect(rgbToLab({ r: 0, g: 0, b: 0 }).L).toBeCloseTo(0, 5);
    const red = rgbToLab({ r: 255, g: 0, b: 0 });
    expect(red.L).toBeCloseTo(53.2, 0);
    expect(red.a).toBeCloseTo(80.1, 0);
    expect(red.b).toBeCloseTo(67.2, 0);
  });
});

describe('guessing a center', () => {
  it('knows each standard color roughly', () => {
    const fam = (f: StickerFace) => guessFamily(rgbToLab(STICKER[f]));
    expect([fam('U'), fam('D'), fam('F'), fam('B'), fam('R'), fam('L')]).toEqual(['yellow', 'white', 'green', 'blue', 'orange', 'red']);
  });

  it('accepts red for orange and the other way, but not blue for green', () => {
    expect(couldBe(rgbToLab(STICKER.L), 'R')).toBe(true);
    expect(couldBe(rgbToLab(STICKER.B), 'F')).toBe(false);
    expect(couldBe(rgbToLab(STICKER.D), 'U')).toBe(false);
  });
});

describe('assigning colors', () => {
  it('reads scrambled cubes right through noise, a warm cast and uneven light', () => {
    const rand = mulberry32(3);
    const warm = { r: 1.08, g: 0.95, b: 0.7 };
    for (let k = 0; k < 30; k++) {
      const facelets = toFacelets(applyMoves(solvedState(), scramble(25, rand)));
      // Each face lit differently, as when one side is toward a window.
      const readings = readCube(facelets, rand, warm, (i) => 0.75 + 0.25 * ((Math.floor(i / 9) % 3) / 2));
      expect(assignColors(readings).facelets).toBe(facelets);
    }
  });

  it('nine per color fixes what the nearest color gets wrong', () => {
    const rand = mulberry32(5);
    const facelets = toFacelets(applyMoves(solvedState(), scramble(25, rand)));
    const readings = readCube(facelets, rand);
    // One orange sticker, in bad light, looks nearer red than orange.
    const i = facelets.split('').findIndex((f, j) => f === 'R' && j !== 13);
    const red = readings[40];
    const orange = readings[13];
    readings[i] = { L: (red.L * 0.6 + orange.L * 0.4), a: red.a * 0.6 + orange.a * 0.4, b: red.b * 0.6 + orange.b * 0.4 };
    expect(colorDistance(readings[i], red)).toBeLessThan(colorDistance(readings[i], orange));
    const out = assignColors(readings);
    expect(out.facelets).toBe(facelets);
    // ...and flags it as the sticker it is least sure of.
    expect(out.confidence[i]).toBe(Math.min(...out.confidence));
  });
});

describe('reading a face', () => {
  it('samples the middle of each of the nine cells, in reading order', () => {
    const size = 90;
    const order: StickerFace[] = ['U', 'R', 'F', 'D', 'L', 'B', 'U', 'F', 'R'];
    const data = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const cell = Math.floor(y / 30) * 3 + Math.floor(x / 30);
        // A black border round every sticker, and a white glint in one corner of the middle one.
        const edge = x % 30 < 3 || x % 30 > 26 || y % 30 < 3 || y % 30 > 26;
        const glint = cell === 4 && x % 30 > 13 && x % 30 < 16 && y % 30 > 13 && y % 30 < 16;
        const c = edge ? { r: 10, g: 10, b: 10 } : glint ? { r: 255, g: 255, b: 255 } : STICKER[order[cell]];
        data.set([c.r, c.g, c.b, 255], (y * size + x) * 4);
      }
    expect(readFace({ data, width: size, height: size })).toEqual(order.map((f) => STICKER[f]));
  });
});
