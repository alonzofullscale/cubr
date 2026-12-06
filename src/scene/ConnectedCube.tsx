import type { ReactNode } from 'react';
import { useStore } from 'zustand';
import type { CubeProps } from './Cube';
import { Cube } from './Cube';
import type { CubeStore } from '../store/cubeStore';

interface ConnectedCubeProps {
  store: CubeStore;
  /** Allow turning by drag. */
  interactive?: boolean;
  isStickerColored?: CubeProps['isStickerColored'];
  children?: ReactNode;
}

/** A <Cube> fed by a cube store. Re-renders once per turn, never per frame. */
export function ConnectedCube({ store, interactive, isStickerColored, children }: ConnectedCubeProps) {
  const state = useStore(store, (s) => s.state);
  const turn = useStore(store, (s) => s.queue[0] ?? null);
  // Speed up while turns are piling up, so fast input never feels laggy.
  const turnMs = useStore(store, (s) => (s.queue.length > 2 ? s.turnMs * 0.6 : s.turnMs));
  const { commitTurn, dispatchMove } = store.getState();

  return (
    <Cube
      state={state}
      turn={turn}
      turnMs={turnMs}
      onTurnEnd={commitTurn}
      onMove={interactive ? dispatchMove : undefined}
      isStickerColored={isStickerColored}
    >
      {children}
    </Cube>
  );
}
