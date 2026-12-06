import { describe, expect, it } from 'vitest';
import { format, formatMove, parse } from './notation';

describe('parse', () => {
  it('parses face moves, primes and doubles', () => {
    expect(parse("R U2 F' M")).toEqual([
      { face: 'R', amount: 1 },
      { face: 'U', amount: 2 },
      { face: 'F', amount: -1 },
      { face: 'M', amount: 1 },
    ]);
  });

  it('accepts extra whitespace, an empty string and the R2\' spelling', () => {
    expect(parse('  R   U ')).toHaveLength(2);
    expect(parse('')).toEqual([]);
    expect(parse("R2'")).toEqual([{ face: 'R', amount: 2 }]);
    expect(parse('R’')).toEqual([{ face: 'R', amount: -1 }]);
  });

  it('rejects unknown tokens', () => {
    expect(() => parse('R Q')).toThrow(/Q/);
    expect(() => parse('r')).toThrow();
    expect(() => parse('R3')).toThrow();
  });
});

describe('format', () => {
  it('round-trips', () => {
    const s = "R U R' U' F2 M' E S2 D B L'";
    expect(format(parse(s))).toBe(s);
  });

  it('formats one move', () => {
    expect(formatMove({ face: 'B', amount: -1 })).toBe("B'");
    expect(formatMove({ face: 'B', amount: 2 })).toBe('B2');
  });
});
