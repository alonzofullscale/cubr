import { useMemo, useRef } from 'react';
import { CameraBubble } from './CameraBubble';
import { HandCursor } from './HandCursor';
import { useHandStore } from './handStore';
import { useHandControl } from './useHandControl';

/**
 * DOM side of hand control, placed inside a cube viewport: the camera preview, the
 * cursor and the tracking loop. `active` is false when the cube cannot be turned.
 */
export function HandLayer({ active }: { active: boolean }) {
  const enabled = useHandStore((s) => s.enabled);
  const video = useRef<HTMLVideoElement>(null);
  const skeleton = useRef<HTMLCanvasElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const refs = useMemo(() => ({ video, skeleton, cursor }), []);

  useHandControl(active, refs);

  if (!enabled || !active) return null;
  return (
    <>
      <HandCursor ref={cursor} />
      <CameraBubble videoRef={video} skeletonRef={skeleton} />
    </>
  );
}
