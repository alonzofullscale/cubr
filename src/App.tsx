import { useState } from 'react';
import { LearnMode } from './features/learn/LearnMode';
import { PlayMode } from './features/play/PlayMode';
import { BookIcon, CubeIcon } from './ui/icons';

type Mode = 'play' | 'learn';

const MODES: { id: Mode; label: string; icon: () => React.JSX.Element }[] = [
  { id: 'play', label: 'Play', icon: CubeIcon },
  { id: 'learn', label: 'Learn', icon: BookIcon },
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
  return (
    <div className="app">
      <header className="topbar">
        <span className="brand">
          <span className="brand-mark" aria-hidden="true" />
          Cubя
        </span>
        <ModeTabs mode={mode} onChange={setMode} className="tabs tabs-top" />
      </header>
      <main className="main">{mode === 'play' ? <PlayMode /> : <LearnMode />}</main>
      <ModeTabs mode={mode} onChange={setMode} className="tabs tabs-bottom" />
    </div>
  );
}
