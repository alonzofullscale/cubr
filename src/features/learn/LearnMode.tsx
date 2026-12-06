import { useCallback, useEffect, useMemo } from 'react';
import { applyMoves, pieceName, solvedState, type Cubie, type StickerFace } from '../../core/cube';
import { parse } from '../../core/notation';
import { ConnectedCube } from '../../scene/ConnectedCube';
import { Stage } from '../../scene/Stage';
import { useKeyboardMoves } from '../../scene/useKeyboardMoves';
import { HandControlToggle } from '../gestures/HandControlToggle';
import { HandDriver } from '../gestures/HandDriver';
import { HandLayer } from '../gestures/HandLayer';
import { useHandStore } from '../gestures/handStore';
import { learnCube, useLearnStore } from './learnStore';
import { LessonDetails } from './LessonDetails';
import { LessonList } from './LessonList';
import { LessonPlayer } from './LessonPlayer';
import { LESSONS, isStickerColored, lessonGoalMet } from './lessons';
import { useAlgorithmPlayer } from './useAlgorithmPlayer';

const BASE_TURN_MS = 420;
const BASE_GAP_MS = 320;

export function LearnMode() {
  const lessonId = useLearnStore((s) => s.lessonId);
  const phase = useLearnStore((s) => s.phase);
  const speed = useLearnStore((s) => s.speed);
  const { select, setPhase, complete, loadProgress } = useLearnStore.getState();

  const index = LESSONS.findIndex((l) => l.id === lessonId);
  const lesson = LESSONS[index];
  const moves = useMemo(() => parse(lesson.algorithm), [lesson]);
  const start = useMemo(() => applyMoves(solvedState(), parse(lesson.setup)), [lesson]);
  const colored = useCallback(
    (c: Cubie, face: StickerFace) => isStickerColored(lesson, pieceName(c), face),
    [lesson],
  );

  const player = useAlgorithmPlayer(moves, learnCube, { gapMs: BASE_GAP_MS / speed });
  const { reset, play } = player;

  const showCase = useCallback(() => {
    learnCube.getState().load(start);
    reset();
  }, [start, reset]);

  useEffect(() => void loadProgress(), [loadProgress]);
  useEffect(() => learnCube.getState().setTurnMs(BASE_TURN_MS / speed), [speed]);

  // Each lesson, and each switch between watching and trying, starts from the case.
  useEffect(() => {
    if (phase !== 'done') showCase();
  }, [phase, showCase]);

  // In "Try it", check the goal after every committed turn.
  useEffect(() => {
    if (phase !== 'try') return;
    return learnCube.subscribe((cube, prev) => {
      if (cube.state !== prev.state && cube.queue.length === 0 && lessonGoalMet(cube.state, lesson)) {
        complete(lesson.id);
      }
    });
  }, [phase, lesson, complete]);

  const trying = phase === 'try';
  const handControl = useHandStore((s) => s.enabled);
  const { dispatchMove, undo } = learnCube.getState();
  useKeyboardMoves(trying ? dispatchMove : undefined, undo);

  const onPlay = () => {
    if (player.atEnd) showCase();
    play();
  };

  const onTry = () => {
    if (phase === 'try') showCase();
    else setPhase('try');
  };

  return (
    <div className="mode mode-learn">
      <aside className="column column-left">
        <LessonList />
      </aside>
      <section className={`viewport area-cube ${trying ? 'is-trying' : ''}`} aria-label="Cube">
        <Stage>
          <ConnectedCube store={learnCube} interactive={trying} isStickerColored={colored}>
            {handControl && trying && <HandDriver />}
          </ConnectedCube>
        </Stage>
        <HandLayer active={trying} />
        <p className="viewport-hint">
          {trying ? 'Your turn: drag a sticker to turn' : 'Drag around the cube to look at it from any side'}
        </p>
      </section>
      <div className="area-strip">
        <LessonPlayer
          moves={moves}
          phase={phase}
          player={player}
          onRestart={showCase}
          onPlay={onPlay}
        />
      </div>
      <aside className="column column-right">
        <LessonDetails
          lesson={lesson}
          index={index}
          phase={phase}
          hasNext={index < LESSONS.length - 1}
          onTry={onTry}
          onWatch={() => setPhase('watch')}
          onNext={() => select(LESSONS[index + 1].id)}
        />
        {trying && <HandControlToggle />}
      </aside>
    </div>
  );
}
