import { describe, expect, it } from 'vitest';
import { applyMove, isSolved, solvedState } from '../core/cube';
import { parse } from '../core/notation';
import { createCubeStore } from './cubeStore';

const R = parse('R')[0];
const U = parse('U')[0];

function setup() {
  let t = 1000;
  const store = createCubeStore(solvedState(), () => (t += 10));
  const commitAll = () => {
    while (store.getState().queue.length) store.getState().commitTurn(store.getState().queue[0].id);
  };
  return { store, commitAll };
}

describe('cubeStore', () => {
  it('queues a dispatched move and commits it only when its turn ends', () => {
    const { store } = setup();
    store.getState().dispatchMove(R);
    expect(store.getState().queue).toHaveLength(1);
    expect(isSolved(store.getState().state)).toBe(true);

    store.getState().commitTurn(store.getState().queue[0].id);
    expect(store.getState().queue).toHaveLength(0);
    expect(store.getState().state).toEqual(applyMove(solvedState(), R));
  });

  it('ignores a commit for a turn that is not first in the queue', () => {
    const { store } = setup();
    store.getState().dispatchMove(R);
    store.getState().commitTurn(-1);
    expect(store.getState().queue).toHaveLength(1);
  });

  it('records every move with a timestamp', () => {
    const { store } = setup();
    store.getState().dispatchMove(R);
    store.getState().dispatchMove(U);
    expect(store.getState().recording).toEqual([
      { move: R, t: 1010 },
      { move: U, t: 1020 },
    ]);
  });

  it('undoes through dispatchMove: the inverse is recorded and history shrinks', () => {
    const { store, commitAll } = setup();
    store.getState().dispatchMove(R);
    store.getState().dispatchMove(U);
    store.getState().undo();
    store.getState().undo();
    store.getState().undo(); // nothing left: no-op
    commitAll();
    expect(store.getState().history).toEqual([]);
    expect(store.getState().recording.map((r) => r.move)).toEqual(parse("R U U' R'"));
    expect(store.getState().state).toEqual(solvedState());
  });

  it('load replaces the state and clears queue, recording and history', () => {
    const { store } = setup();
    store.getState().dispatchMove(R);
    const scrambled = applyMove(solvedState(), U);
    store.getState().load(scrambled);
    expect(store.getState()).toMatchObject({ state: scrambled, queue: [], recording: [], history: [] });
  });
});
