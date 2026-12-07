import type { StickerFace } from '../../core/cube';

interface FaceDiagramProps {
  /** Nine stickers, reading order; a space is a plain gray one. */
  stickers: string;
  /** Middle square of the side on top, drawn as a lid above the face. */
  top?: StickerFace;
}

/** A cube face as the camera sees it, straight on, optionally with the side on top of it. */
export function FaceDiagram({ stickers, top }: FaceDiagramProps) {
  return (
    <svg viewBox={top ? '0 0 100 126' : '0 26 100 100'} className="face-diagram" aria-hidden="true">
      {top && (
        <>
          <path d="M22 2h56l20 24H2z" fill="#0a0c10" />
          {Array.from({ length: 9 }, (_, i) => {
            const row = Math.floor(i / 3);
            const x = (u: number, v: number) => 50 + (u - 1.5) * (18 + v * 4.6);
            const at = (u: number, v: number) => `${x(u, v)} ${2 + v * 8}`;
            const [u0, u1, v0, v1] = [(i % 3) + 0.08, (i % 3) + 0.92, row + 0.1, row + 0.9];
            return <path key={i} d={`M${at(u0, v0)}L${at(u1, v0)}L${at(u1, v1)}L${at(u0, v1)}z`} className={i === 4 ? `sticker-${top}` : ''} />;
          })}
        </>
      )}
      <rect x="2" y="28" width="96" height="96" rx="5" fill="#0a0c10" />
      {[...stickers].map((s, i) => (
        <rect key={i} x={4 + (i % 3) * 31.2} y={30 + Math.floor(i / 3) * 31.2} width="29.6" height="29.6" rx="4" className={s === ' ' ? '' : `sticker-${s}`} />
      ))}
    </svg>
  );
}
