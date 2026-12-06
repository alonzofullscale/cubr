import { Button } from '../../ui/Button';
import type { TurnHand } from './gestureMath';
import { useHandStore, type HandStatus } from './handStore';
import { PinchMeter } from './PinchMeter';

const other = (hand: TurnHand): TurnHand => (hand === 'right' ? 'left' : 'right');
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function statusText(status: HandStatus, hands: number, turnHand: TurnHand): string {
  switch (status) {
    case 'off':
      return 'Turn the cube with your hands in front of the webcam.';
    case 'loading':
      return 'Starting the camera and hand model…';
    case 'paused':
      return 'Paused until the cube can be turned.';
    case 'no-hand':
      return 'Show your hands to the camera.';
    case 'hover':
      return hands >= 2
        ? `${cap(turnHand)} hand: pinch a sticker to turn. ${cap(other(turnHand))} hand: pinch to rotate.`
        : 'Pinch a sticker and move to turn. Bring in your other hand to rotate.';
    case 'pinched':
      return 'Move to turn; keep moving to turn again. Open your fingers to let go.';
    case 'holding':
      return 'Rotating the cube. Open your fingers to let go.';
    case 'error':
      return '';
  }
}

/** On/off switch for hand control, with status, turning-hand choice, tips and errors. */
export function HandControlToggle() {
  const { enabled, status, hands, progress, error, seenTips, turnHand, setEnabled, dismissTips, setTurnHand } =
    useHandStore();
  const tracking = enabled && ['no-hand', 'hover', 'pinched', 'holding'].includes(status);
  const tips = [
    ['Turn', `${cap(turnHand)} hand: pinch a sticker and move. Keep moving to turn again, move back to undo.`],
    ['Rotate', `${cap(other(turnHand))} hand: pinch anywhere and move to rotate the whole cube.`],
    ['One hand?', 'Works too: pinch empty space to rotate, a sticker to turn.'],
  ] as const;

  return (
    <section className="card hand-card" aria-label="Hand control">
      <div className="hand-head">
        <h2 className="card-title">Hand control</h2>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Hand control"
          className={`switch ${enabled ? 'is-on' : ''}`}
          onClick={() => setEnabled(!enabled)}
        >
          <span />
        </button>
      </div>

      {status === 'error' ? (
        <p className="hand-error" role="alert">
          {error}
        </p>
      ) : (
        <p className={`hand-status status-${status}`} aria-live="polite">
          <span className="dot" />
          {statusText(status, hands, turnHand)}
        </p>
      )}

      {status === 'loading' && progress < 1 && (
        <div
          className="progress"
          role="progressbar"
          aria-valuenow={Math.round(progress * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}

      {tracking && <PinchMeter turnHand={turnHand} />}

      {enabled && !seenTips && (
        <div className="tips">
          <ul>
            {tips.map(([name, text]) => (
              <li key={name}>
                <strong>{name}</strong> {text}
              </li>
            ))}
          </ul>
          <Button onClick={dismissTips}>Got it</Button>
        </div>
      )}

      {enabled && (
        <div className="hand-setting">
          <span className="muted small">Turning hand</span>
          <div className="speed" role="group" aria-label="Turning hand">
            {(['left', 'right'] as const).map((h) => (
              <button
                key={h}
                type="button"
                className={turnHand === h ? 'is-on' : ''}
                aria-pressed={turnHand === h}
                onClick={() => setTurnHand(h)}
              >
                {cap(h)}
              </button>
            ))}
          </div>
        </div>
      )}

      {!enabled && status !== 'error' && (
        <p className="muted small">Uses about 23 MB the first time. Video stays on this device.</p>
      )}
    </section>
  );
}
