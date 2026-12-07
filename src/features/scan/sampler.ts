import type { Rgb } from './colors';

/** Pixels, as in ImageData: RGBA bytes, row by row. */
export interface Pixels {
  data: ArrayLike<number>;
  width: number;
  height: number;
}

/** Share of each cell, around its middle, that is sampled: the edges are black plastic and shadow. */
const CORE = 0.4;

/**
 * The nine sticker colors in a square image of one face: the median of the middle of each
 * cell (a median ignores a glint or a fingertip in part of the cell). Cells in reading
 * order: top row left to right, then the middle row, then the bottom.
 */
export function readFace(px: Pixels): Rgb[] {
  const cell = px.width / 3;
  const out: Rgb[] = [];
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 3; col++) {
      const x0 = Math.floor((col + (1 - CORE) / 2) * cell);
      const y0 = Math.floor(((row + (1 - CORE) / 2) * px.height) / 3);
      const x1 = Math.ceil((col + (1 + CORE) / 2) * cell);
      const y1 = Math.ceil(((row + (1 + CORE) / 2) * px.height) / 3);
      const rs: number[] = [];
      const gs: number[] = [];
      const bs: number[] = [];
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const i = (y * px.width + x) * 4;
          rs.push(px.data[i]);
          gs.push(px.data[i + 1]);
          bs.push(px.data[i + 2]);
        }
      out.push({ r: median(rs), g: median(gs), b: median(bs) });
    }
  return out;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

/**
 * Whether the square shows a cube face: the lines between stickers (the cube's black
 * plastic) are clearly darker than the stickers. A wall or a hand does not have that grid,
 * so auto-capture waits. (A stickerless cube has no dark grid; Capture still works.)
 */
export function looksLikeFace(px: Pixels): boolean {
  const lum = (i: number) => 0.299 * px.data[i] + 0.587 * px.data[i + 1] + 0.114 * px.data[i + 2];
  const lines: number[] = [];
  const cells: number[] = [];
  const third = px.width / 3;
  for (let y = 0; y < px.height; y++)
    for (let x = 0; x < px.width; x++) {
      const i = (y * px.width + x) * 4;
      const cx = (x % third) / third;
      const cy = (y % (px.height / 3)) / (px.height / 3);
      const nearLine = (v: number, t: number) => Math.abs(v - t) <= px.width * 0.02;
      const onInnerLine = nearLine(x, third) || nearLine(x, 2 * third) || nearLine(y, px.height / 3) || nearLine(y, (2 * px.height) / 3);
      if (onInnerLine) lines.push(lum(i));
      else if (cx > 0.3 && cx < 0.7 && cy > 0.3 && cy < 0.7) cells.push(lum(i));
    }
  return median(lines) < median(cells) * 0.62;
}
