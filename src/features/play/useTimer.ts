import { useEffect, useRef } from 'react';
import { formatTime } from '../../lib/format';
import { usePlayStore } from './playStore';

/**
 * Returns a ref for the element that shows the time. While running, the text is
 * written straight to the DOM each frame, so React does not re-render.
 */
export function useTimer() {
  const ref = useRef<HTMLSpanElement>(null);
  const status = usePlayStore((s) => s.status);
  const startT = usePlayStore((s) => s.startT);
  const endT = usePlayStore((s) => s.endT);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (status !== 'running' || startT === null) {
      el.textContent = formatTime(status === 'solved' && startT !== null && endT !== null ? endT - startT : 0);
      return;
    }
    let frame = requestAnimationFrame(function tick() {
      el.textContent = formatTime(performance.now() - startT);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [status, startT, endT]);

  return ref;
}
