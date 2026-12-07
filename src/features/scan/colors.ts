import { CENTER_INDEX, FACE_ORDER } from '../../core/facelets';
import type { StickerFace } from '../../core/cube';

/** A color in CIE Lab: L lightness 0..100, a green(-) to red(+), b blue(-) to yellow(+). */
export interface Lab {
  L: number;
  a: number;
  b: number;
}

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** sRGB (0..255) to CIE Lab (D65). */
export function rgbToLab({ r, g, b }: Rgb): Lab {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const x = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047;
  const y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const [fx, fy, fz] = [f(x), f(y), f(z)];
  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

/**
 * How different two sticker colors look. Light on a face (each face is scanned on its own,
 * often in different light) changes a sticker's lightness and how strong its color is, much
 * more than its hue. So hue counts fully, color strength half, lightness a third: a dimly lit
 * orange stays nearer orange than a brightly lit red.
 */
export function colorDistance(p: Lab, q: Lab): number {
  const c1 = Math.hypot(p.a, p.b);
  const c2 = Math.hypot(q.a, q.b);
  // Hue difference as a distance (the part of Δa,Δb that is not a change in strength).
  const dH = Math.sqrt(Math.max(0, (p.a - q.a) ** 2 + (p.b - q.b) ** 2 - (c1 - c2) ** 2));
  return Math.hypot((p.L - q.L) * 0.3, (c1 - c2) * 0.5, dH);
}

export type ColorFamily = 'white' | 'yellow' | 'green' | 'blue' | 'red' | 'orange';

/** The family each face's center belongs to on a standard cube. */
export const FAMILY_OF: Readonly<Record<StickerFace, ColorFamily>> = {
  U: 'yellow',
  D: 'white',
  F: 'green',
  B: 'blue',
  R: 'orange',
  L: 'red',
};

/**
 * A rough guess at which color a single reading is, from its hue alone. Only good enough to
 * notice that the wrong face is toward the camera; the real assignment uses your own centers.
 */
export function guessFamily({ L, a, b }: Lab): ColorFamily | null {
  const chroma = Math.hypot(a, b);
  if (chroma < 20) return L > 45 ? 'white' : null;
  const hue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  if (hue < 45 || hue >= 330) return 'red';
  if (hue < 70) return 'orange';
  if (hue < 115) return 'yellow';
  if (hue < 200) return 'green';
  if (hue < 300) return 'blue';
  return 'red';
}

/** Whether a reading could be the expected center. Red and orange are too alike to tell apart here. */
export function couldBe(lab: Lab, face: StickerFace): boolean {
  const family = guessFamily(lab);
  if (family === null) return true;
  const want = FAMILY_OF[face];
  const warm = (f: ColorFamily) => f === 'red' || f === 'orange';
  return family === want || (warm(family) && warm(want));
}

export interface Assignment {
  /** The facelet string read from the 54 colors. */
  facelets: string;
  /** Per sticker, how sure the reading is: 0 (a toss-up) to 1 (clearly its color). */
  confidence: number[];
}

/**
 * Turn 54 readings (facelet order) into face letters. The six centers are the reference
 * colors, so whatever the camera and light do to colors, they do to the references too. Each
 * color takes exactly 9 stickers: the closest sticker-color pairs are settled first, so a
 * sticker that looks a bit red but is the 10th "red" goes to orange, its next best.
 */
export function assignColors(readings: readonly Lab[]): Assignment {
  // Start from the centers; then, as one center is a noisy reference, use the average of the
  // nine stickers each color got, and assign again until nothing changes.
  let refs = FACE_ORDER.map((f) => ({ face: f, lab: readings[CENTER_INDEX[f]] }));
  let result = assignTo(readings, refs);
  for (let round = 0; round < 5; round++) {
    refs = FACE_ORDER.map((f) => ({ face: f, lab: mean(readings.filter((_, i) => result.facelets[i] === f)) }));
    const next = assignTo(readings, refs);
    if (next.facelets === result.facelets) return next;
    result = next;
  }
  return result;
}

function mean(labs: Lab[]): Lab {
  const n = labs.length || 1;
  return {
    L: labs.reduce((s, x) => s + x.L, 0) / n,
    a: labs.reduce((s, x) => s + x.a, 0) / n,
    b: labs.reduce((s, x) => s + x.b, 0) / n,
  };
}

/** One balanced pass: centers keep their own face, then the closest sticker-color pairs first. */
function assignTo(readings: readonly Lab[], refs: { face: StickerFace; lab: Lab }[]): Assignment {
  const letters: (StickerFace | null)[] = readings.map(() => null);
  const left = new Map(FACE_ORDER.map((f) => [f, 9]));
  for (const f of FACE_ORDER) {
    letters[CENTER_INDEX[f]] = f;
    left.set(f, 8);
  }

  const pairs: { i: number; face: StickerFace; d: number }[] = [];
  readings.forEach((lab, i) => {
    if (letters[i]) return;
    for (const ref of refs) pairs.push({ i, face: ref.face, d: colorDistance(lab, ref.lab) });
  });
  pairs.sort((p, q) => p.d - q.d);
  for (const { i, face } of pairs) {
    if (letters[i] || left.get(face)! === 0) continue;
    letters[i] = face;
    left.set(face, left.get(face)! - 1);
  }

  const confidence = readings.map((lab, i) => {
    const ds = refs.map((r) => colorDistance(lab, r.lab)).sort((p, q) => p - q);
    const own = colorDistance(lab, refs.find((r) => r.face === letters[i])!.lab);
    // How much nearer its own color is than the closest other one.
    const other = own === ds[0] ? ds[1] : ds[0];
    return Math.max(0, Math.min(1, (other - own) / (other + own + 1e-6)));
  });
  return { facelets: letters.join(''), confidence };
}
