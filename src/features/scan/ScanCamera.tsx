import { useEffect, useRef, useState } from 'react';
import type { StickerFace } from '../../core/cube';
import { CameraUnavailable, closeCamera, openCamera } from '../../lib/camera';
import { isTouch } from '../../lib/touch';
import { Button } from '../../ui/Button';
import { CameraSwitchIcon } from '../../ui/icons';
import { couldBe, guessFamily, rgbToLab, type Lab, type Rgb } from './colors';
import { looksLikeFace, readFace } from './sampler';

/** Share of the square camera view the guide square takes. */
const GUIDE = 0.62;
/** Readings per second while scanning. */
const SAMPLE_MS = 100;
/** How long a face must stay still before it is captured. */
const STEADY_MS = 800;
/** How much any sticker's reading may wander while "still" (Lab units). */
const STEADY_SPREAD = 9;
const SAMPLE_SIZE = 60;
/** How long one face may take before help is offered. */
const STUCK_MS = 10_000;

type Hint = 'searching' | 'steady' | 'wrong-face' | 'captured';

const labDistance = (p: Lab, q: Lab) => Math.hypot(p.L - q.L, p.a - q.a, p.b - q.b);

interface ScanCameraProps {
  face: StickerFace;
  color: string;
  onCapture: (labs: Lab[]) => void;
}

/**
 * The camera with a guide square. Reads the nine stickers ten times a second, shows what it
 * sees, and captures by itself once the expected face has been held still for a moment.
 */
export function ScanCamera({ face, color, onCapture }: ScanCameraProps) {
  // Phones scan with the back camera (phone in one hand, cube in the other); laptops have one.
  const [facing, setFacing] = useState<'user' | 'environment'>(() => (isTouch() ? 'environment' : 'user'));
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<Hint>('searching');
  const [seen, setSeen] = useState<string | null>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setStuck(true), STUCK_MS);
    return () => clearTimeout(timer);
  }, [face]);
  const video = useRef<HTMLVideoElement>(null);
  const view = useRef<HTMLCanvasElement>(null);
  const dots = useRef<(HTMLSpanElement | null)[]>([]);
  const ring = useRef<HTMLDivElement>(null);
  const latest = useRef<Lab[] | null>(null);
  const onCaptureRef = useRef(onCapture);
  onCaptureRef.current = onCapture;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let frame = 0;
    let cancelled = false;
    const sample = document.createElement('canvas');
    sample.width = sample.height = SAMPLE_SIZE;
    const sctx = sample.getContext('2d', { willReadFrequently: true })!;
    let lastSample = 0;
    let history: { t: number; labs: Lab[] }[] = [];
    let captured = false;
    setHint('searching');
    setSeen(null);

    const start = async () => {
      try {
        stream = await openCamera(facing);
        if (cancelled) return closeCamera(stream);
        const v = video.current!;
        v.srcObject = stream;
        await v.play().catch(() => {});
        setError(null);
        frame = requestAnimationFrame(tick);
      } catch (e) {
        setError(e instanceof CameraUnavailable ? e.message : 'The camera could not be started.');
      }
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const v = video.current;
      const c = view.current;
      if (!v || !c || v.readyState < 2 || !v.videoWidth) return;
      // The middle square of the camera picture, mirrored for the selfie camera like a mirror.
      const size = Math.min(v.videoWidth, v.videoHeight);
      const sx = (v.videoWidth - size) / 2;
      const sy = (v.videoHeight - size) / 2;
      const ctx = c.getContext('2d')!;
      ctx.save();
      if (facing === 'user') {
        ctx.translate(c.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(v, sx, sy, size, size, 0, 0, c.width, c.height);
      ctx.restore();

      if (now - lastSample < SAMPLE_MS || captured) return;
      lastSample = now;
      // Sampling always uses the camera's own picture, never the mirrored one: the camera sees
      // the face as anyone in front of it would, which is how the facelet string reads it.
      const g = size * GUIDE;
      sctx.drawImage(v, sx + (size - g) / 2, sy + (size - g) / 2, g, g, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
      const px = sctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
      const rgb = readFace(px);
      const labs = rgb.map(rgbToLab);
      latest.current = labs;
      paintDots(rgb);

      const isFace = looksLikeFace(px);
      history = [...history.filter((h) => now - h.t <= STEADY_MS), { t: now, labs }];
      const still =
        isFace &&
        history.length >= 3 &&
        now - history[0].t >= STEADY_MS * 0.75 &&
        history.every((h) => h.labs.every((lab, i) => labDistance(lab, labs[i]) < STEADY_SPREAD));
      const rightFace = couldBe(labs[4], face);
      const progress = isFace && rightFace ? Math.min(1, (now - history[0].t) / STEADY_MS) : 0;
      ring.current?.style.setProperty('--progress', String(still && rightFace ? 1 : progress * 0.9));

      if (isFace && !rightFace) {
        setHint('wrong-face');
        setSeen(guessFamily(labs[4]));
      } else {
        setHint(isFace ? 'steady' : 'searching');
      }
      if (still && rightFace) {
        captured = true;
        setHint('captured');
        navigator.vibrate?.(30);
        setTimeout(() => onCaptureRef.current(labs), 350);
      }
    };

    // Dots are drawn where each sticker appears on screen: mirrored with the selfie camera.
    const paintDots = (rgb: Rgb[]) => {
      rgb.forEach(({ r, g, b }, i) => {
        const row = Math.floor(i / 3);
        const col = i % 3;
        const shown = facing === 'user' ? row * 3 + (2 - col) : i;
        const el = dots.current[shown];
        if (el) el.style.background = `rgb(${r} ${g} ${b})`;
      });
    };

    void start();
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      closeCamera(stream);
    };
  }, [face, facing]);

  const status = {
    searching: `Fill the square with the ${color} side.`,
    steady: 'Hold still…',
    'wrong-face': seen ? `That’s the ${seen} side. Show the side with ${color} in the middle.` : `Show the side with ${color} in the middle.`,
    captured: 'Got it!',
  }[hint];

  if (error) {
    return (
      <div className="scan-camera is-error">
        <p className="hand-error" role="alert">
          {error}
        </p>
      </div>
    );
  }

  return (
    <div className="scan-camera">
      <div className="scan-view">
        <video ref={video} muted playsInline className="scan-video" />
        <canvas ref={view} width={480} height={480} className="scan-canvas" aria-hidden="true" />
        <div ref={ring} className={`scan-guide hint-${hint}`} style={{ width: `${GUIDE * 100}%`, height: `${GUIDE * 100}%` }}>
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} className="scan-cell">
              <span ref={(el) => void (dots.current[i] = el)} className="scan-dot" />
            </span>
          ))}
        </div>
      </div>
      <p className={`scan-status hint-${hint}`} aria-live="polite">
        {stuck && (hint === 'searching' || hint === 'steady') ? 'Stuck? Put one circle on each sticker, add light, then tap Capture.' : status}
      </p>
      <div className="scan-camera-actions">
        <Button
          variant="primary"
          onClick={() => {
            if (latest.current) onCaptureRef.current(latest.current);
          }}
        >
          Capture
        </Button>
        <Button
          icon={<CameraSwitchIcon />}
          aria-label="Switch camera"
          title="Switch camera"
          onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
        />
      </div>
    </div>
  );
}
