import { expect, it } from 'vitest';
import { formatTime } from './format';

it('formats seconds and minutes', () => {
  expect(formatTime(0)).toBe('0.00');
  expect(formatTime(9876)).toBe('9.87');
  expect(formatTime(72345)).toBe('1:12.34');
});
