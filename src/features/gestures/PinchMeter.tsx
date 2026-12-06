import { useEffect, useRef } from 'react';
import { PINCH_CLOSE, PINCH_OPEN, type Role, type TurnHand } from './gestureMath';
import { handInput } from './handStore';

/** Pinch ratio of a relaxed open hand; the meter is empty at or above it. */
const OPEN_HAND = 1.2;
/** Where a pinch ratio sits on the meter, 0 (open) to 1 (fingers together). */
const closeness = (pinch: number) => Math.min(1, Math.max(0, (OPEN_HAND - pinch) / OPEN_HAND));

const ROLES: Role[] = ['turn', 'hold'];

/**
 * Live meters of how closed each hand's pinch is, with marks where a pinch starts and
 * ends, plus detection rate. Updated by its own animation frame loop, never by React state.
 */
export function PinchMeter({ turnHand }: { turnHand: TurnHand }) {
  const fills = useRef<Record<Role, HTMLSpanElement | null>>({ turn: null, hold: null });
  const values = useRef<Record<Role, HTMLSpanElement | null>>({ turn: null, hold: null });
  const fps = useRef<HTMLSpanElement>(null);
  const label: Record<Role, string> = {
    turn: `${turnHand === 'right' ? 'Right' : 'Left'} · turn`,
    hold: `${turnHand === 'right' ? 'Left' : 'Right'} · rotate`,
  };

  useEffect(() => {
    let frame = requestAnimationFrame(function tick() {
      for (const role of ROLES) {
        const pinch = handInput.pinch[role];
        const fill = fills.current[role];
        if (fill) {
          fill.style.width = `${pinch === null ? 0 : closeness(pinch) * 100}%`;
          fill.classList.toggle('is-closed', pinch !== null && pinch < PINCH_CLOSE);
        }
        const value = values.current[role];
        if (value) value.textContent = pinch === null ? '–' : pinch.toFixed(2);
      }
      if (fps.current) fps.current.textContent = `${handInput.hands} hand${handInput.hands === 1 ? '' : 's'} · ${Math.round(handInput.fps)} fps`;
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="pinch-meter">
      {ROLES.map((role) => (
        <div key={role} className={`meter-row meter-${role}`}>
          <span className="meter-label small">{label[role]}</span>
          <div className="meter" aria-hidden="true">
            <span ref={(el) => void (fills.current[role] = el)} className="meter-fill" />
            <i className="meter-mark" style={{ left: `${closeness(PINCH_OPEN) * 100}%` }} title="Pinch ends" />
            <i className="meter-mark is-close" style={{ left: `${closeness(PINCH_CLOSE) * 100}%` }} title="Pinch starts" />
          </div>
          <span ref={(el) => void (values.current[role] = el)} className="meter-value mono small" />
        </div>
      ))}
      <span ref={fps} className="meter-text mono" />
    </div>
  );
}
