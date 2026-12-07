import type { Move } from '../../core/moves';

/**
 * What a move asks you to do, for someone holding the cube with yellow on top and green
 * facing them. Directions are what the front stickers of that layer do.
 */
const WORDS: Record<string, [string, string]> = {
  U: ['Top layer', 'to the left'],
  D: ['Bottom layer', 'to the right'],
  R: ['Right side', 'up'],
  L: ['Left side', 'down'],
  F: ['Front face', 'clockwise'],
  // Seen from the front, a clockwise B moves the back layer's top to the left.
  B: ['Back face', 'so its top goes left'],
  M: ['Middle slice (between left and right)', 'down'],
  E: ['Middle row (between top and bottom)', 'to the right'],
  S: ['Middle slice (between front and back)', 'clockwise'],
};

const OPPOSITE: Record<string, string> = {
  'to the left': 'to the right',
  'to the right': 'to the left',
  up: 'down',
  down: 'up',
  clockwise: 'counter-clockwise',
  'so its top goes left': 'so its top goes right',
};

export function moveWords(move: Move): string {
  const [layer, dir] = WORDS[move.face];
  if (move.amount === 2) return `${layer}: turn it twice (a half turn)`;
  return `${layer}: turn it ${move.amount === 1 ? dir : OPPOSITE[dir]}`;
}
