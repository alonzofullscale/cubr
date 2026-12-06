import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { invertMove, type Move } from '../../core/moves';
import { isIdle, type CubeStore } from '../../store/cubeStore';

/**
 * Plays a move list on a cube one move at a time, through the cube's dispatchMove.
 * The caller puts the cube in its start state and calls `reset` with it.
 */
export function useAlgorithmPlayer(moves: readonly Move[], cube: CubeStore, { gapMs = 250 } = {}) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const indexRef = useRef(0);
  const idle = useStore(cube, isIdle);

  const goTo = useCallback((i: number) => {
    indexRef.current = i;
    setIndex(i);
  }, []);

  const advance = useCallback(() => {
    const i = indexRef.current;
    if (i >= moves.length) return;
    cube.getState().dispatchMove(moves[i]);
    goTo(i + 1);
  }, [moves, cube, goTo]);

  const next = useCallback(() => {
    setPlaying(false);
    advance();
  }, [advance]);

  const back = useCallback(() => {
    setPlaying(false);
    const i = indexRef.current;
    if (i <= 0) return;
    cube.getState().dispatchMove(invertMove(moves[i - 1]));
    goTo(i - 1);
  }, [moves, cube, goTo]);

  const reset = useCallback(() => {
    setPlaying(false);
    goTo(0);
  }, [goTo]);

  const play = useCallback(() => setPlaying(indexRef.current < moves.length), [moves.length]);
  const pause = useCallback(() => setPlaying(false), []);

  // Autoplay: wait for the cube to finish turning, pause briefly, then play the next move.
  useEffect(() => {
    if (!playing || !idle) return;
    if (index >= moves.length) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(advance, index === 0 ? gapMs / 2 : gapMs);
    return () => clearTimeout(timer);
  }, [playing, idle, index, moves.length, gapMs, advance]);

  return { index, playing, atStart: index === 0, atEnd: index >= moves.length, next, back, play, pause, reset };
}
