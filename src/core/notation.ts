import type { Move } from './moves';

const TOKEN = /^([UDLRFBMES])(2['’]?|['’])?$/;

/** Parse standard notation such as "R U R' U' F2". Throws on anything it does not know. */
export function parse(text: string): Move[] {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => {
      const match = TOKEN.exec(token);
      if (!match) throw new Error(`Unknown move: ${token}`);
      const suffix = match[2] ?? '';
      const amount = suffix.startsWith('2') ? 2 : suffix ? -1 : 1;
      return { face: match[1] as Move['face'], amount };
    });
}

export function formatMove(move: Move): string {
  return move.face + (move.amount === 2 ? '2' : move.amount === -1 ? "'" : '');
}

export function format(moves: readonly Move[]): string {
  return moves.map(formatMove).join(' ');
}
