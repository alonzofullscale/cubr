import { useEffect, useRef } from 'react';
import { FACING_HOLD, FLICK_DISTANCE, ROLL_TURN, type Side } from './airMath';
import { handInput } from './handStore';

const ROLL_RANGE = 2 * ROLL_TURN;
const FLICK_RANGE = 2 * FLICK_DISTANCE;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

type Row = 'facing' | `roll-${Side}` | `flick-${Side}`;
const ROWS: { id: Row; label: string; centered?: boolean; mark: number[] }[] = [
  { id: 'facing', label: 'Palms facing', mark: [(1 + FACING_HOLD) / 2] },
  { id: 'roll-left', label: 'Left wrist', centered: true, mark: [0.5 - ROLL_TURN / ROLL_RANGE / 2, 0.5 + ROLL_TURN / ROLL_RANGE / 2] },
  { id: 'roll-right', label: 'Right wrist', centered: true, mark: [0.5 - ROLL_TURN / ROLL_RANGE / 2, 0.5 + ROLL_TURN / ROLL_RANGE / 2] },
  { id: 'flick-left', label: 'Left index', mark: [FLICK_DISTANCE / FLICK_RANGE] },
  { id: 'flick-right', label: 'Right index', mark: [FLICK_DISTANCE / FLICK_RANGE] },
];

/** Bar position (left, width as fractions) and whether it is past its trigger. */
function reading(id: Row): { left: number; width: number; on: boolean } {
  const m = handInput.air;
  if (!m || m.facing === null) return { left: 0, width: 0, on: false };
  if (id === 'facing') return { left: 0, width: clamp((1 + m.facing) / 2, 0, 1), on: m.facing > FACING_HOLD };
  const side = id.endsWith('left') ? 'left' : 'right';
  if (id.startsWith('roll')) {
    const r = clamp(m.roll[side] / ROLL_RANGE, -0.5, 0.5);
    return { left: 0.5 + Math.min(0, r), width: Math.abs(r), on: Math.abs(m.roll[side]) > ROLL_TURN };
  }
  const f = m.flick[side];
  return { left: 0, width: clamp(f / FLICK_RANGE, 0, 1), on: f > FLICK_DISTANCE };
}

/**
 * Live meters for the air cube: how directly the palms face each other, each wrist's roll
 * (centered: R/L one way, R'/L' the other) and each index finger's sweep, with marks where
 * they trigger. Updated by its own animation frame loop, never by React state.
 */
export function AirMeter() {
  const fills = useRef<Partial<Record<Row, HTMLSpanElement | null>>>({});
  const fps = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let frame = requestAnimationFrame(function tick() {
      for (const { id } of ROWS) {
        const fill = fills.current[id];
        if (!fill) continue;
        const { left, width, on } = reading(id);
        fill.style.left = pct(left);
        fill.style.width = pct(width);
        fill.classList.toggle('is-closed', on);
      }
      if (fps.current) {
        const holding = handInput.view ? 'holding' : 'not holding';
        fps.current.textContent = `${handInput.hands} hand${handInput.hands === 1 ? '' : 's'} · ${holding} · ${Math.round(handInput.fps)} fps`;
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="pinch-meter">
      {ROWS.map(({ id, label, centered, mark }) => (
        <div key={id} className="meter-row">
          <span className="meter-label small">{label}</span>
          <div className={`meter ${centered ? 'is-centered' : ''}`} aria-hidden="true">
            <span ref={(el) => void (fills.current[id] = el)} className="meter-fill" />
            {mark.map((m) => (
              <i key={m} className="meter-mark is-close" style={{ left: pct(m) }} />
            ))}
          </div>
        </div>
      ))}
      <span ref={fps} className="meter-text mono" />
    </div>
  );
}
