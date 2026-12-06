import { describe, expect, it } from 'vitest';
import { createLocalStorage } from './storage';

function memory() {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), map };
}

describe('localStorage Storage', () => {
  it('saves times newest first', async () => {
    const s = createLocalStorage(memory());
    await s.saveTime({ ms: 1, moves: 1, scramble: 'R', date: 1 });
    await s.saveTime({ ms: 2, moves: 2, scramble: 'U', date: 2 });
    expect((await s.getTimes()).map((t) => t.ms)).toEqual([2, 1]);
  });

  it('records each completed lesson once', async () => {
    const s = createLocalStorage(memory());
    await s.setLessonDone('a');
    await s.setLessonDone('a');
    expect(await s.getLessonProgress()).toEqual(['a']);
  });

  it('survives corrupt data', async () => {
    const kv = memory();
    kv.map.set('cube.times.v1', '{not json');
    expect(await createLocalStorage(kv).getTimes()).toEqual([]);
  });
});
