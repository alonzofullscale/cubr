import { useFrame } from '@react-three/fiber';
import { createContext, useContext, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { Matrix4, type Group, type Object3D } from 'three';
import { solvedState, type Cubie as CubieData, type CubeState, type StickerFace } from '../core/cube';
import { affectedCubies, moveAngle, type Move } from '../core/moves';
import type { Turn } from '../store/cubeStore';
import { cubieMatrix, easeOutCubic, turnAxis, turnDuration } from './animation';
import { Cubie, homeFaces } from './Cubie';
import { useCubeDrag } from './useCubeDrag';

export interface CubeProps {
  /** Any cube state. The component is not tied to a store. */
  state: CubeState;
  /** The turn to animate on top of `state`, if any. */
  turn?: Turn | null;
  /** Duration of a quarter turn. */
  turnMs?: number;
  /** Called once when `turn` has finished animating. */
  onTurnEnd?: (id: number) => void;
  /** Turning by drag is enabled when this is given. */
  onMove?: (move: Move) => void;
  /** Stickers for which this returns false are drawn gray. */
  isStickerColored?: (cubie: CubieData, face: StickerFace) => boolean;
  /** Overlays that live in the cube's space. */
  children?: ReactNode;
}

/** What child overlays and extra inputs (such as hand control) may use from their cube. */
export interface CubeContextValue {
  cubiesRef: RefObject<Group | null>;
  /** Set when the cube can be turned. */
  onMove?: (move: Move) => void;
}

const CubeContext = createContext<CubeContextValue | null>(null);

export function useCubeContext(): CubeContextValue {
  const ctx = useContext(CubeContext);
  if (!ctx) throw new Error('useCubeContext must be used inside <Cube>');
  return ctx;
}

interface Running {
  turn: Turn;
  elapsed: number;
  ids: number[];
  done: boolean;
}

// Homes never change, so sticker colors depend only on the filter.
const HOME = solvedState();

export function Cube({ state, turn, turnMs = 150, onTurnEnd, onMove, isStickerColored, children }: CubeProps) {
  const cubiesRef = useRef<Group>(null);
  const objects = useRef(new Map<number, Object3D>());
  const running = useRef<Running | null>(null);
  const rotation = useMemo(() => new Matrix4(), []);

  const colored = useMemo(
    () => HOME.map((c) => homeFaces(c).filter((f) => isStickerColored?.(c, f) ?? true)),
    [isStickerColored],
  );

  // Stable ref callbacks, so memoized cubies do not re-render for a new ref.
  const refs = useMemo(
    () =>
      HOME.map((c) => (obj: Group | null) => {
        if (obj) objects.current.set(c.id, obj);
        else objects.current.delete(c.id);
      }),
    [],
  );

  const resting = useMemo(() => new Map(state.map((c) => [c.id, cubieMatrix(c)])), [state]);

  // Put every cubie at rest whenever the committed state changes.
  useLayoutEffect(() => {
    for (const [id, matrix] of resting) {
      const obj = objects.current.get(id);
      if (!obj) continue;
      obj.matrix.copy(matrix);
      obj.matrixWorldNeedsUpdate = true;
    }
  }, [resting]);

  // Per-frame turn animation through refs: no React state changes until the turn ends.
  useFrame((_, delta) => {
    if (!turn) {
      running.current = null;
      return;
    }
    if (running.current?.turn !== turn) {
      running.current = { turn, elapsed: 0, ids: affectedCubies(state, turn.move), done: false };
    }
    const run = running.current;
    if (run.done) return;

    run.elapsed += delta * 1000;
    const progress = Math.min(1, run.elapsed / turnDuration(turn.move, turnMs));
    rotation.makeRotationAxis(turnAxis(turn.move), moveAngle(turn.move) * easeOutCubic(progress));
    for (const id of run.ids) {
      const obj = objects.current.get(id);
      if (!obj) continue;
      obj.matrix.multiplyMatrices(rotation, resting.get(id)!);
      obj.matrixWorldNeedsUpdate = true;
    }
    if (progress >= 1) {
      run.done = true;
      onTurnEnd?.(turn.id);
    }
  });

  useCubeDrag(cubiesRef, onMove);
  const context = useMemo(() => ({ cubiesRef, onMove }), [onMove]);

  return (
    <group>
      <group ref={cubiesRef}>
        {state.map((c) => (
          <Cubie
            key={c.id}
            cubie={c}
            colored={colored[c.id]}
            ref={refs[c.id]}
          />
        ))}
      </group>
      <CubeContext.Provider value={context}>{children}</CubeContext.Provider>
    </group>
  );
}
