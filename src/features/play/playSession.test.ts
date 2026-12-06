import { afterEach, describe, expect, it } from 'vitest';
import { playCube, usePlayStore } from './playStore';
import { startPlaySession } from './usePlaySession';

describe('play session', () => {
  let stop = () => {};
  afterEach(() => {
    stop();
    usePlayStore.getState().reset();
  });

  it('the first move starts the clock', () => {
    stop = startPlaySession();
    usePlayStore.getState().newScramble();
    expect(usePlayStore.getState().status).toBe('ready');
    playCube.getState().dispatchMove({ face: 'R', amount: 1 });
    expect(usePlayStore.getState().status).toBe('running');
  });

  it('Reset in the middle of a solve stops it without counting a solve', () => {
    stop = startPlaySession();
    usePlayStore.getState().newScramble();
    playCube.getState().dispatchMove({ face: 'R', amount: 1 });
    expect(() => usePlayStore.getState().reset()).not.toThrow();
    expect(usePlayStore.getState().status).toBe('idle');
    expect(usePlayStore.getState().times).toEqual([]);
  });
});
