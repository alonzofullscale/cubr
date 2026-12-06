import { Button } from '../../ui/Button';
import { useHandStore, type HandStatus } from './handStore';
import { PinchMeter } from './PinchMeter';

const STATUS_TEXT: Record<HandStatus, string> = {
  off: 'Turn the cube with your hand in front of the webcam.',
  loading: 'Starting the camera and hand model…',
  paused: 'Paused until the cube can be turned.',
  'no-hand': 'Show your hand to the camera.',
  hover: 'Pinch a sticker and move it to turn.',
  pinched: 'Move to turn, open your fingers to let go.',
  error: '',
};

const TIPS = [
  ['Point', 'An open hand moves the cursor.'],
  ['Pinch and move', 'On a sticker it turns that layer; on empty space it rotates the view.'],
  ['Release', 'Open your fingers to let go. Each pinch turns one layer.'],
] as const;

/** On/off switch for hand control, with status, first-run tips and errors. */
export function HandControlToggle() {
  const { enabled, status, progress, error, seenTips, setEnabled, dismissTips } = useHandStore();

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
          {STATUS_TEXT[status]}
        </p>
      )}

      {status === 'loading' && progress < 1 && (
        <div className="progress" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}

      {enabled && ['no-hand', 'hover', 'pinched'].includes(status) && <PinchMeter />}

      {enabled && !seenTips && (
        <div className="tips">
          <ul>
            {TIPS.map(([name, text]) => (
              <li key={name}>
                <strong>{name}</strong> {text}
              </li>
            ))}
          </ul>
          <Button onClick={dismissTips}>Got it</Button>
        </div>
      )}

      {!enabled && status !== 'error' && (
        <p className="muted small">Uses about 23 MB the first time. Video stays on this device.</p>
      )}
    </section>
  );
}
