import { useEffect } from 'react';
import { isSolved } from '../../core/cube';
import { playCube, usePlayStore } from './playStore';

/**
 * Drives the timer from the move stream: the first recorded move starts it,
 * and the turn that leaves the cube solved stops it at that move's timestamp.
 */
export function usePlaySession() {
  useEffect(() => {
    void usePlayStore.getState().loadTimes();
    return playCube.subscribe((cube, prev) => {
      const play = usePlayStore.getState();
      if (play.status === 'ready' && cube.recording.length > 0) play.start(cube.recording[0].t);
      if (
        usePlayStore.getState().status === 'running' &&
        cube.state !== prev.state &&
        cube.queue.length === 0 &&
        isSolved(cube.state)
      ) {
        play.finish(cube.recording.at(-1)!.t, cube.history.length);
      }
    });
  }, []);
}
