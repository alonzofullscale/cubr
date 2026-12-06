import { Button } from '../../ui/Button';
import type { HandId } from './gestureMath';
import { AirMeter } from './AirMeter';
import { useHandStore, type HandMode, type HandStatus } from './handStore';
import { PinchMeter } from './PinchMeter';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function statusText(status: HandStatus, hands: number, rotateHand: HandId, mode: HandMode): string {
  if (mode === 'air' && status === 'hover') {
    return hands >= 2
      ? 'Hold your hands as if a cube were between them, palms facing each other. Make a fist to reposition it.'
      : 'Show both hands, as if holding the cube, or make a fist to reposition it.';
  }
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
    case 'holding':
      return 'Holding. Roll a wrist, or flick a finger toward your other hand (index top, middle, ring bottom), to turn a layer. Make a fist to reposition.';
    case 'error':
      return '';
  }
}

/** On/off switch for hand control, with status, rotating-hand choice, tips and errors. */
export function HandControlToggle() {
  const { enabled, status, hands, progress, error, seenTips, rotateHand, mode, setEnabled, dismissTips, setRotateHand, setMode } =
    useHandStore();
  const tracking = enabled && ['no-hand', 'hover', 'turning', 'rotating', 'holding'].includes(status);
  const airTips = [
    ['Hold', 'Hands up, palms facing each other, as if a cube were between them.'],
    ['Reposition', 'Close either hand into a fist and move it to turn the cube around. Open it to let go.'],
    ['R / R′', 'Roll your right wrist: fingers away from you for R, toward you for R′.'],
    ['L / L′', 'Roll your left wrist: fingers toward you for L, away from you for L′.'],
    ['Rows', 'Flick a finger toward your other hand to push its row: index the top, middle finger the middle, ring finger the bottom.'],
    ['U / U′', 'Index finger, top row: right hand for U, left hand for U′.'],
    ['E′ / E', 'Middle finger, middle row: right hand for E′, left hand for E.'],
    ['D′ / D', 'Ring finger, bottom row: right hand for D′, left hand for D.'],
    ['M / M′', 'Flick either index finger down for M, up for M′: the middle layer between your hands.'],
    ['Any face', 'Tricks turn whatever face is on that side of the screen, so turn the cube to reach the others.'],
  ] as const;
  const pointerTips = [
    ['Turn', 'Pinch a sticker with either hand and move. Keep moving to turn again, move back to undo.'],
    ['Rotate', `Close your ${rotateHand} hand into a fist and move it to rotate the whole cube. Open it to let go.`],
    ['One hand?', 'Works too: pinch to turn, fist to rotate.'],
  ] as const;
  const tips = mode === 'air' ? airTips : pointerTips;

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
          {statusText(status, hands, rotateHand, mode)}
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

      {tracking && (mode === 'air' ? <AirMeter /> : <PinchMeter rotateHand={rotateHand} />)}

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
          <span className="muted small">Control</span>
          <div className="speed" role="group" aria-label="Hand control style">
            {(
              [
                ['air', 'Air cube'],
                ['pointer', 'Pinch'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                className={mode === m ? 'is-on' : ''}
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {enabled && mode === 'pointer' && (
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
