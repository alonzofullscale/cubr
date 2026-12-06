import { useEffect, useRef } from 'react';
import { FACES, type Face, type Move } from '../core/moves';

/**
 * Keyboard turns: a letter (U D L R F B M E S) turns clockwise, Shift + letter
 * counter-clockwise. Ctrl/Cmd + Z undoes.
 */
export function useKeyboardMoves(onMove: ((move: Move) => void) | undefined, onUndo?: () => void) {
  const handlers = useRef({ onMove, onUndo });
  handlers.current = { onMove, onUndo };
  const enabled = Boolean(onMove);

  useEffect(() => {
    if (!enabled) return;
    function onKey(e: KeyboardEvent) {
      const el = e.target;
      if (el instanceof Element && el.closest('input, textarea, select, [contenteditable]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handlers.current.onUndo?.();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const face = e.key.toUpperCase() as Face;
      if (!FACES.includes(face) || e.key.length !== 1) return;
      e.preventDefault();
      handlers.current.onMove?.({ face, amount: e.shiftKey ? -1 : 1 });
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}
