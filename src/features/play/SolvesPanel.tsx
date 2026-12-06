import { formatTime } from '../../lib/format';
import { usePlayStore } from './playStore';

const RECENT = 8;

export function SolvesPanel() {
  const times = usePlayStore((s) => s.times);
  const scramble = usePlayStore((s) => s.scramble);
  const best = times.length ? Math.min(...times.map((t) => t.ms)) : null;

  return (
    <>
      <section className="card" aria-label="Recent solves">
        <h2 className="card-title">Recent solves</h2>
        <div className="best">
          <span className="muted">Best</span>
          <span className="mono">{best === null ? '–' : formatTime(best)}</span>
        </div>
        {times.length === 0 ? (
          <p className="muted small">No solves yet. Scramble and solve to set a time.</p>
        ) : (
          <ol className="solves">
            {times.slice(0, RECENT).map((t) => (
              <li key={t.date} className={t.ms === best ? 'is-best' : undefined}>
                <span className="mono">{formatTime(t.ms)}</span>
                <span className="muted small">{t.moves} moves</span>
              </li>
            ))}
          </ol>
        )}
      </section>
      <section className="card" aria-label="Scramble">
        <h2 className="card-title">Scramble</h2>
        <p className="mono scramble">{scramble || <span className="muted">None yet</span>}</p>
      </section>
    </>
  );
}
