import { useStore } from 'zustand';
import { ConnectedCube } from '../../scene/ConnectedCube';
import { Stage } from '../../scene/Stage';
import { useKeyboardMoves } from '../../scene/useKeyboardMoves';
import { MoveStrip } from '../../ui/MoveStrip';
import { PlayActions, TimerCard, TurnButtons } from './PlayPanel';
import { playCube } from './playStore';
import { SolvesPanel } from './SolvesPanel';
import { usePlaySession } from './usePlaySession';

export function PlayMode() {
  usePlaySession();
  const { dispatchMove, undo } = playCube.getState();
  useKeyboardMoves(dispatchMove, undo);
  const history = useStore(playCube, (s) => s.history);

  return (
    <div className="mode mode-play">
      <aside className="column column-left">
        <TimerCard />
        <PlayActions />
        <TurnButtons />
      </aside>
      <section className="viewport area-cube" aria-label="Cube">
        <Stage>
          <ConnectedCube store={playCube} interactive />
        </Stage>
        <p className="viewport-hint">Drag a sticker to turn · drag around the cube to look</p>
      </section>
      <section className="card area-strip" aria-label="Move history">
        <MoveStrip moves={history} label="Move history" empty="Your moves will appear here" />
      </section>
      <aside className="column column-right">
        <SolvesPanel />
      </aside>
    </div>
  );
}
