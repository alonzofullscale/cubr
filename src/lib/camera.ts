export type CameraError = 'insecure' | 'denied' | 'no-camera' | 'failed';

export const CAMERA_ERROR_TEXT: Record<CameraError, string> = {
  insecure: 'The camera only works on a secure page (https or localhost).',
  denied: 'Camera access was blocked. Allow it in the browser’s site settings and try again.',
  'no-camera': 'No camera was found.',
  failed: 'The camera could not be started. Another app may be using it.',
};

export class CameraUnavailable extends Error {
  constructor(public readonly reason: CameraError) {
    super(CAMERA_ERROR_TEXT[reason]);
  }
}

/** Open the camera, mapping browser errors to a reason the UI can explain. */
export async function openCamera(facingMode: 'user' | 'environment' = 'user'): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraUnavailable('insecure');
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode, width: { ideal: 640 }, height: { ideal: 480 } },
    });
  } catch (e) {
    const name = (e as DOMException).name;
    if (name === 'NotAllowedError' || name === 'SecurityError') throw new CameraUnavailable('denied');
    if (name === 'NotFoundError' || name === 'OverconstrainedError') throw new CameraUnavailable('no-camera');
    throw new CameraUnavailable('failed');
  }
}

export function closeCamera(stream: MediaStream | null) {
  stream?.getTracks().forEach((t) => t.stop());
}
