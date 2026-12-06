import { Button } from '../../ui/Button';
import type { HandId } from './gestureMath';
import { useHandStore, type HandStatus } from './handStore';
import { PinchMeter } from './PinchMeter';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function statusText(status: HandStatus, hands: number, rotateHand: HandId): string {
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
        ? `Pinch a sticker with either hand to turn. Close your ${rotateHand} hand to grab and rotate the cube.`
        : 'Pinch a sticker to turn. Make a fist to grab and rotate the cube.';
    case 'turning':
      return 'Move to turn; keep moving to turn again. Open your fingers to let go.';
    case 'rotating':
      return 'Rotating the cube. Open your hand to let go.';
    case 'error':
      return '';
  }
}

/** On/off switch for hand control, with status, rotating-hand choice, tips and errors. */
export function HandControlToggle() {
  const { enabled, status, hands, progress, error, seenTips, rotateHand, setEnabled, dismissTips, setRotateHand } =
    useHandStore();
  const tracking = enabled && ['no-hand', 'hover', 'turning', 'rotating'].includes(status);
  const tips = [
    ['Turn', 'Pinch a sticker with either hand and move. Keep moving to turn again, move back to undo.'],
    ['Rotate', `Close your ${rotateHand} hand into a fist and move it to rotate the whole cube. Open it to let go.`],
    ['One hand?', 'Works too: pinch to turn, fist to rotate.'],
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
          {statusText(status, hands, rotateHand)}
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

      {tracking && <PinchMeter rotateHand={rotateHand} />}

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
          <span className="muted small">Fist to rotate</span>
          <div className="speed" role="group" aria-label="Fist to rotate">
            {(['left', 'right'] as const).map((h) => (
              <button
                key={h}
                type="button"
                className={rotateHand === h ? 'is-on' : ''}
                aria-pressed={rotateHand === h}
                onClick={() => setRotateHand(h)}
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
