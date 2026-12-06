import type { Ref } from 'react';
import type { Role } from './gestureMath';

/** Ring that follows one hand over the 3D view. Positioned through the ref every frame. */
export function HandCursor({ ref, role }: { ref: Ref<HTMLDivElement>; role: Role }) {
  return <div ref={ref} className={`hand-cursor hand-cursor-${role}`} hidden aria-hidden="true" />;
}
