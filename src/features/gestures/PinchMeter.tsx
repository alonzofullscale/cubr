import { useEffect, useRef } from 'react';
import { FIST_CLOSE, FIST_OPEN, PINCH_CLOSE, PINCH_OPEN, type HandId } from './gestureMath';
import { handInput } from './handStore';

/** Ratio of a relaxed open hand; a meter is empty at or above it. */
const OPEN_HAND = 1.3;
/** Where a ratio sits on a meter, 0 (open) to 1 (closed). */
const closeness = (v: number) => Math.min(1, Math.max(0, (OPEN_HAND - v) / OPEN_HAND));

const HANDS: HandId[] = ['left', 'right'];
const METERS = [
  { kind: 'pinch', name: 'pinch', close: PINCH_CLOSE, open: PINCH_OPEN },
  { kind: 'curl', name: 'fist', close: FIST_CLOSE, open: FIST_OPEN },
] as const;
type Kind = (typeof METERS)[number]['kind'];

/**
 * Live meters per hand: how closed its pinch is and how closed its fist is, with marks
 * where each starts and ends, plus detection rate. Updated by its own animation frame
 * loop, never by React state.
 */
export function PinchMeter({ rotateHand }: { rotateHand: HandId }) {
  const fills = useRef<Partial<Record<`${HandId}-${Kind}`, HTMLSpanElement | null>>>({});
  const fps = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let frame = requestAnimationFrame(function tick() {
      for (const hand of HANDS) {
        for (const { kind, close } of METERS) {
          const v = handInput[kind][hand];
          const fill = fills.current[`${hand}-${kind}`];
          if (!fill) continue;
          fill.style.width = `${v === null ? 0 : closeness(v) * 100}%`;
          fill.classList.toggle('is-closed', v !== null && v < close);
        }
      }
      if (fps.current) {
        fps.current.textContent = `${handInput.hands} hand${handInput.hands === 1 ? '' : 's'} · ${Math.round(handInput.fps)} fps`;
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="pinch-meter">
      {HANDS.flatMap((hand) =>
        METERS.filter((m) => m.kind === 'pinch' || hand === rotateHand).map(({ kind, name, close, open }) => (
          <div key={`${hand}-${kind}`} className={`meter-row meter-${kind}`}>
            <span className="meter-label small">
              {hand === 'left' ? 'Left' : 'Right'} · {name}
            </span>
            <div className="meter" aria-hidden="true">
              <span ref={(el) => void (fills.current[`${hand}-${kind}`] = el)} className="meter-fill" />
              <i className="meter-mark" style={{ left: `${closeness(open) * 100}%` }} title={`${name} ends`} />
              <i className="meter-mark is-close" style={{ left: `${closeness(close) * 100}%` }} title={`${name} starts`} />
            </div>
          </div>
        )),
      )}
      <span ref={fps} className="meter-text mono" />
    </div>
  );
}
