import { HandIcon } from '../../ui/icons';
import { useHandStore } from './handStore';

/** Bring the hand control card into view (on a phone it is below the cube). */
export function revealHandCard() {
  requestAnimationFrame(() => document.querySelector('.hand-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
}

/**
 * Hand control, on the cube itself: the feature most people would not find in a side panel,
 * and on a phone the panel is a screen below the cube.
 */
export function HandChip() {
  const enabled = useHandStore((s) => s.enabled);
  const status = useHandStore((s) => s.status);
  const setEnabled = useHandStore((s) => s.setEnabled);
  const label = !enabled ? 'Use your hands' : status === 'loading' ? 'Starting camera…' : 'Hands on';
  return (
    <button
      type="button"
      className={`hand-chip ${enabled ? 'is-on' : ''}`}
      aria-pressed={enabled}
      title={enabled ? 'Turn hand control off' : 'Turn the cube with your hands, through the camera'}
      onClick={() => {
        setEnabled(!enabled);
        if (!enabled) revealHandCard();
      }}
    >
      <HandIcon />
      <span>{label}</span>
      {enabled && <span className="hand-chip-dot" aria-hidden="true" />}
    </button>
  );
}
