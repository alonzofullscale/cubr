import type { Ref } from 'react';
import type { HandId } from './gestureMath';

/** Ring that follows one hand over the 3D view. Positioned through the ref every frame. */
export function HandCursor({ ref, hand }: { ref: Ref<HTMLDivElement>; hand: HandId }) {
  return <div ref={ref} className={`hand-cursor hand-cursor-${hand}`} hidden aria-hidden="true" />;
}
