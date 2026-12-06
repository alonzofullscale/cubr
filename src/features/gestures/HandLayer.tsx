import { useMemo, useRef } from 'react';
import { CameraBubble } from './CameraBubble';
import { HandCursor } from './HandCursor';
import { useHandStore } from './handStore';
import { useHandControl } from './useHandControl';

/**
 * DOM side of hand control, placed inside a cube viewport: the camera preview, one
 * cursor per hand and the tracking loop. `active` is false when the cube cannot be turned.
 */
export function HandLayer({ active }: { active: boolean }) {
  const enabled = useHandStore((s) => s.enabled);
  const video = useRef<HTMLVideoElement>(null);
  const skeleton = useRef<HTMLCanvasElement>(null);
  const turn = useRef<HTMLDivElement>(null);
  const hold = useRef<HTMLDivElement>(null);
  const refs = useMemo(() => ({ video, skeleton, cursors: { turn, hold } }), []);

  useHandControl(active, refs);

  if (!enabled || !active) return null;
  return (
    <>
      <HandCursor ref={hold} role="hold" />
      <HandCursor ref={turn} role="turn" />
      <CameraBubble videoRef={video} skeletonRef={skeleton} />
    </>
  );
}
