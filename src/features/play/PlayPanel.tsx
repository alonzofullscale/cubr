import { useStore } from 'zustand';
import type { Move } from '../../core/moves';
import { formatMove } from '../../core/notation';
import { Button } from '../../ui/Button';
import { ResetIcon, ShuffleIcon, UndoIcon } from '../../ui/icons';
import { playCube, usePlayStore, type PlayStatus } from './playStore';
import { useTimer } from './useTimer';

const STATUS_TEXT: Record<PlayStatus, string> = {
  idle: 'Scramble to start a solve',
  ready: 'Timer starts on your first turn',
  running: 'Solving…',
  solved: 'Solved!',
};

const TURNS: Move[] = (['U', 'D', 'L', 'R', 'F', 'B'] as const).flatMap((face) => [
  { face, amount: 1 as const },
  { face, amount: -1 as const },
]);

export function TimerCard() {
  const ref = useTimer();
  const status = usePlayStore((s) => s.status);
  const moves = useStore(playCube, (s) => s.history.length);
  return (
    <section className={`card timer-card status-${status}`} aria-label="Timer">
      <span ref={ref} className="timer" role="timer">
        0.00
      </span>
      <div className="timer-meta">
        <span className="status-text">{STATUS_TEXT[status]}</span>
        <span className="move-count">
          <strong>{moves}</strong> {moves === 1 ? 'move' : 'moves'}
        </span>
      </div>
    </section>
  );
}

export function PlayActions() {
  const newScramble = usePlayStore((s) => s.newScramble);
  const reset = usePlayStore((s) => s.reset);
  const canUndo = useStore(playCube, (s) => s.history.length > 0);
  return (
    <section className="card actions" aria-label="Actions">
      <Button variant="primary" icon={<ShuffleIcon />} onClick={newScramble}>
        Scramble
      </Button>
      <Button icon={<UndoIcon />} onClick={() => playCube.getState().undo()} disabled={!canUndo}>
        Undo
      </Button>
      <Button icon={<ResetIcon />} onClick={reset}>
        Reset
      </Button>
    </section>
  );
}

export function TurnButtons() {
  const dispatchMove = playCube.getState().dispatchMove;
  return (
    <section className="card" aria-label="Turn buttons">
      <h2 className="card-title">Turns</h2>
      <div className="turns">
        {TURNS.map((m) => (
          <Button key={formatMove(m)} variant="turn" onClick={() => dispatchMove(m)}>
            {formatMove(m)}
          </Button>
        ))}
      </div>
      <p className="hint">Keys: U D L R F B M E S, Shift for prime, Ctrl+Z to undo</p>
    </section>
  );
}
