import { useEffect, useRef } from 'react';
import { PINCH_CLOSE, PINCH_OPEN } from './gestureMath';
import { handInput } from './handStore';

/** Pinch ratio of a relaxed open hand; the meter is empty at or above it. */
const OPEN_HAND = 1.2;
/** Where the pinch thresholds sit on the meter, 0 (open) to 1 (fingers together). */
const closeness = (pinch: number) => Math.min(1, Math.max(0, (OPEN_HAND - pinch) / OPEN_HAND));

/**
 * Live meter of how closed the pinch is, with marks where a pinch starts and ends,
 * plus detection rate. Updated by its own animation frame loop, never by React state.
 */
export function PinchMeter() {
  const fill = useRef<HTMLSpanElement>(null);
  const text = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let frame = requestAnimationFrame(function tick() {
      const { pinch, fps } = handInput;
      if (fill.current) {
        fill.current.style.width = `${pinch === null ? 0 : closeness(pinch) * 100}%`;
        fill.current.classList.toggle('is-closed', pinch !== null && pinch < PINCH_CLOSE);
      }
      if (text.current) {
        text.current.textContent =
          pinch === null ? `No hand · ${Math.round(fps)} fps` : `Pinch ${pinch.toFixed(2)} · ${Math.round(fps)} fps`;
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="pinch-meter">
      <div className="meter" aria-hidden="true">
        <span ref={fill} className="meter-fill" />
        <i className="meter-mark" style={{ left: `${closeness(PINCH_OPEN) * 100}%` }} title="Pinch ends" />
        <i className="meter-mark is-close" style={{ left: `${closeness(PINCH_CLOSE) * 100}%` }} title="Pinch starts" />
      </div>
      <span ref={text} className="meter-text mono" />
    </div>
  );
}
