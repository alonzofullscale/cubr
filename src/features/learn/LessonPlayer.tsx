import type { Move } from '../../core/moves';
import { Button } from '../../ui/Button';
import { BackIcon, NextIcon, PauseIcon, PlayIcon, ResetIcon } from '../../ui/icons';
import { MoveStrip } from '../../ui/MoveStrip';
import { SPEEDS, useLearnStore, type Phase } from './learnStore';
import type { useAlgorithmPlayer } from './useAlgorithmPlayer';

interface LessonPlayerProps {
  moves: readonly Move[];
  phase: Phase;
  player: ReturnType<typeof useAlgorithmPlayer>;
  onRestart: () => void;
  onPlay: () => void;
}

/** Notation strip plus back / play / next / speed controls. */
export function LessonPlayer({ moves, phase, player, onRestart, onPlay }: LessonPlayerProps) {
  const speed = useLearnStore((s) => s.speed);
  const setSpeed = useLearnStore((s) => s.setSpeed);
  const watching = phase === 'watch';

  return (
    <section className="card player" aria-label="Algorithm player">
      <div className="player-head">
        <span className="card-title">{watching ? 'Algorithm' : 'Your turn: do these moves'}</span>
        {watching && (
          <span className="muted small mono">
            {player.index}/{moves.length}
          </span>
        )}
      </div>
      <MoveStrip moves={moves} current={watching ? player.index : 0} showNext={watching} label="Algorithm" />
      {watching && (
        <div className="controls">
          <Button aria-label="Restart" icon={<ResetIcon />} onClick={onRestart} disabled={player.atStart} />
          <Button aria-label="Step back" icon={<BackIcon />} onClick={player.back} disabled={player.atStart} />
          <Button
            variant="primary"
            className="play-btn"
            aria-label={player.playing ? 'Pause' : 'Play'}
            icon={player.playing ? <PauseIcon /> : <PlayIcon />}
            onClick={player.playing ? player.pause : onPlay}
          />
          <Button aria-label="Step forward" icon={<NextIcon />} onClick={player.next} disabled={player.atEnd} />
          <div className="speed" role="group" aria-label="Speed">
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                className={s === speed ? 'is-on' : ''}
                aria-pressed={s === speed}
                onClick={() => setSpeed(s)}
              >
                {s}×
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
