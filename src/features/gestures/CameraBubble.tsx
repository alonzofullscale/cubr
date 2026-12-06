import type { Ref } from 'react';

interface CameraBubbleProps {
  videoRef: Ref<HTMLVideoElement>;
  skeletonRef: Ref<HTMLCanvasElement>;
}

/** Small mirrored camera preview with the tracked hand drawn over it. */
export function CameraBubble({ videoRef, skeletonRef }: CameraBubbleProps) {
  return (
    <div className="camera-bubble" aria-hidden="true">
      <video ref={videoRef} muted playsInline />
      <canvas ref={skeletonRef} />
    </div>
  );
}
