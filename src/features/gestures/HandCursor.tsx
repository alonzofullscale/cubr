import type { Ref } from 'react';

/** Ring that follows the hand over the 3D view. Positioned through the ref every frame. */
export function HandCursor({ ref }: { ref: Ref<HTMLDivElement> }) {
  return <div ref={ref} className="hand-cursor" hidden aria-hidden="true" />;
}
