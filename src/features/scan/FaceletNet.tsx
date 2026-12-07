import { useState } from 'react';
import type { StickerFace } from '../../core/cube';
import { CENTER_INDEX, COLOR_NAMES, FACE_ORDER } from '../../core/facelets';
import { UNSURE } from './scanStore';

/** Where each face sits in the unfolded cross: U above F; L, F, R, B in a row; D below F. */
const NET: Record<StickerFace, { col: number; row: number }> = {
  U: { col: 2, row: 1 },
  L: { col: 1, row: 2 },
  F: { col: 2, row: 2 },
  R: { col: 3, row: 2 },
  B: { col: 4, row: 2 },
  D: { col: 2, row: 3 },
};

const CENTERS = new Set(Object.values(CENTER_INDEX));

interface FaceletNetProps {
  facelets: string;
  confidence: number[];
  /** Stickers to point out (from validation errors). */
  flagged: Set<number>;
  onChange: (index: number, face: StickerFace) => void;
}

/**
 * The scanned cube, unfolded. Tap a sticker, then a color, to fix it. Guesses the reading was
 * unsure of are dashed; stickers an error points at are ringed.
 */
export function FaceletNet({ facelets, confidence, flagged, onChange }: FaceletNetProps) {
  const [picked, setPicked] = useState<number | null>(null);

  return (
    <div className="net-wrap">
      <div className="net" role="group" aria-label="Scanned cube, unfolded">
        {FACE_ORDER.map((face, f) => (
          <div key={face} className="net-face" style={{ gridColumn: NET[face].col, gridRow: NET[face].row }}>
            {Array.from({ length: 9 }, (_, i) => {
              const index = f * 9 + i;
              const letter = facelets[index] as StickerFace;
              const center = CENTERS.has(index);
              const classes = [
                'net-sticker',
                `sticker-${letter}`,
                center ? 'is-center' : '',
                !center && confidence[index] < UNSURE ? 'is-unsure' : '',
                flagged.has(index) ? 'is-flagged' : '',
                picked === index ? 'is-picked' : '',
              ].join(' ');
              return (
                <button
                  key={index}
                  type="button"
                  className={classes}
                  disabled={center}
                  aria-label={`${COLOR_NAMES[face]} face, sticker ${i + 1}: ${COLOR_NAMES[letter]}${center ? ' (center)' : ''}`}
                  aria-pressed={picked === index}
                  onClick={() => setPicked(picked === index ? null : index)}
                />
              );
            })}
          </div>
        ))}
      </div>

      <div className={`net-palette ${picked === null ? 'is-idle' : ''}`} role="group" aria-label="Sticker color">
        {picked === null ? (
          <p className="muted small">Tap a sticker to change its color.</p>
        ) : (
          FACE_ORDER.map((face) => (
            <button
              key={face}
              type="button"
              className={`swatch sticker-${face} ${facelets[picked] === face ? 'is-on' : ''}`}
              aria-label={COLOR_NAMES[face]}
              title={COLOR_NAMES[face]}
              onClick={() => {
                onChange(picked, face);
                setPicked(null);
              }}
            />
          ))
        )}
      </div>
    </div>
  );
}
