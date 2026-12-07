import { useState } from 'react';
import { revealHandCard } from './features/gestures/HandChip';
import { useHandStore } from './features/gestures/handStore';
import { LearnMode } from './features/learn/LearnMode';
import { Onboarding } from './features/onboarding/Onboarding';
import { useOnboarding } from './features/onboarding/onboardingStore';
import { PlayMode } from './features/play/PlayMode';
import { ScanMode } from './features/scan/ScanMode';
import { BookIcon, CubeIcon, HelpIcon, ScanIcon } from './ui/icons';

type Mode = 'play' | 'learn' | 'scan';

const MODES: { id: Mode; label: string; icon: () => React.JSX.Element }[] = [
  { id: 'play', label: 'Play', icon: CubeIcon },
  { id: 'learn', label: 'Learn', icon: BookIcon },
  { id: 'scan', label: 'Scan', icon: ScanIcon },
];

function ModeTabs({ mode, onChange, className }: { mode: Mode; onChange: (m: Mode) => void; className: string }) {
  return (
    <nav className={className} aria-label="Mode">
      {MODES.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          className={mode === id ? 'is-on' : ''}
          aria-current={mode === id ? 'page' : undefined}
          onClick={() => onChange(id)}
        >
          <Icon />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}

export function App() {
  const [mode, setMode] = useState<Mode>('play');
  const showTour = useOnboarding((s) => s.show);
  const tryHands = () => {
    setMode('play');
    if (!useHandStore.getState().enabled) useHandStore.getState().setEnabled(true);
    revealHandCard();
  };
  return (
    <div className="app">
      <header className="topbar">
        <span className="brand">
          <span className="brand-mark" aria-hidden="true" />
          Cubя
        </span>
        <div className="topbar-end">
          <ModeTabs mode={mode} onChange={setMode} className="tabs tabs-top" />
          <button type="button" className="icon-btn" aria-label="How Cubя works" title="How Cubя works" onClick={showTour}>
            <HelpIcon />
          </button>
        </div>
      </header>
      <main className="main">
        {mode === 'play' ? <PlayMode /> : mode === 'learn' ? <LearnMode /> : <ScanMode onPlay={() => setMode('play')} />}
      </main>
      <ModeTabs mode={mode} onChange={setMode} className="tabs tabs-bottom" />
      <Onboarding onTryHands={tryHands} />
    </div>
  );
}
