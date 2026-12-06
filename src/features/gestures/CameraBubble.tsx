import type { Ref } from 'react';
import { ExpandIcon, ShrinkIcon } from '../../ui/icons';
import { useHandStore } from './handStore';

interface CameraBubbleProps {
  videoRef: Ref<HTMLVideoElement>;
  skeletonRef: Ref<HTMLCanvasElement>;
}

/**
 * Mirrored camera preview with the tracked hands drawn over it. Large by default, so you
 * can see whether both hands are in frame; a button shrinks it out of the cube's way.
 */
export function CameraBubble({ videoRef, skeletonRef }: CameraBubbleProps) {
  const big = useHandStore((s) => s.bigCamera);
  const setBig = useHandStore((s) => s.setBigCamera);
  return (
    <div className={`camera-bubble ${big ? 'is-big' : ''}`}>
      <video ref={videoRef} muted playsInline aria-hidden="true" />
      <canvas ref={skeletonRef} aria-hidden="true" />
      <button
        type="button"
        className="camera-size"
        aria-label={big ? 'Make the camera smaller' : 'Make the camera bigger'}
        title={big ? 'Smaller' : 'Bigger'}
        onClick={() => setBig(!big)}
      >
        {big ? <ShrinkIcon /> : <ExpandIcon />}
      </button>
    </div>
  );
}
