import { useLayoutEffect, useRef } from 'react';
import type { Move } from '../core/moves';
import { formatMove } from '../core/notation';

interface MoveStripProps {
  moves: readonly Move[];
  /** Moves before this index are done; the one at `current - 1` is highlighted. */
  current?: number;
  /** Show the move at `current` as up next. */
  showNext?: boolean;
  label: string;
  empty?: string;
}

/** A horizontal strip of move chips that keeps the current move in view. */
export function MoveStrip({ moves, current = moves.length, showNext = false, label, empty }: MoveStripProps) {
  const ref = useRef<HTMLOListElement>(null);

  useLayoutEffect(() => {
    // Scroll only the strip itself, never the page.
    const strip = ref.current;
    const el = strip?.children[Math.max(0, current - 1)] as HTMLElement | undefined;
    if (!strip || !el) return;
    strip.scrollTo({ left: el.offsetLeft - strip.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
  }, [current, moves.length]);

  if (moves.length === 0 && empty) return <p className="strip-empty">{empty}</p>;

  return (
    <ol className="strip" ref={ref} aria-label={label}>
      {moves.map((m, i) => {
        const state =
          i === current - 1 ? 'active' : i < current ? 'done' : showNext && i === current ? 'next' : 'todo';
        return (
          <li key={i} className={`chip chip-${state}`} aria-current={state === 'active' ? 'step' : undefined}>
            {formatMove(m)}
          </li>
        );
      })}
    </ol>
  );
}
