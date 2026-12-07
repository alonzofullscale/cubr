import { useCallback, useEffect, useMemo } from 'react';
import { useStore } from 'zustand';
import { solvedState, type Cubie, type CubeState, type StickerFace } from '../../core/cube';
import { fromFacelets } from '../../core/facelets';
import { formatMove } from '../../core/notation';
import { ConnectedCube } from '../../scene/ConnectedCube';
import { Cube } from '../../scene/Cube';
import { Stage } from '../../scene/Stage';
import { isIdle } from '../../store/cubeStore';
import { Button } from '../../ui/Button';
import { BackIcon, CheckIcon, NextIcon, ScanIcon } from '../../ui/icons';
import { MoveStrip } from '../../ui/MoveStrip';
import { useAlgorithmPlayer } from '../learn/useAlgorithmPlayer';
import { usePlayStore } from '../play/playStore';
import { FaceletNet } from './FaceletNet';
import { MoveArrow } from './MoveArrow';
import { moveWords } from './moveWords';
import { ScanCamera } from './ScanCamera';
import { scanCube, UNSURE, useScanStore } from './scanStore';
import { SCAN_STEPS } from './scanSteps';

const SOLVED_CUBE = solvedState();

/** Scan a real cube with the camera, check the colors, then solve it one move at a time. */
export function ScanMode({ onPlay }: { onPlay: () => void }) {
  const phase = useScanStore((s) => s.phase);
  return (
    <div className={`mode mode-scan phase-${phase}`}>
      <aside className="column column-left">
        {phase === 'intro' && <IntroCard />}
        {phase === 'scan' && <StepCard />}
        {phase === 'review' && <ReviewCard onPlay={onPlay} />}
        {phase === 'solve' && <SolveCard />}
      </aside>
      <section className="viewport area-cube scan-area" aria-label={phase === 'review' ? 'Scanned cube' : 'Camera'}>
        {phase === 'intro' && <IntroArt />}
        {phase === 'scan' && <ScanArea />}
        {phase === 'review' && <ReviewArea />}
        {phase === 'solve' && <SolveView />}
      </section>
    </div>
  );
}

/* ---------- Intro ---------- */

function IntroCard() {
  const begin = useScanStore((s) => s.begin);
  const byHand = useScanStore((s) => s.enterByHand);
  return (
    <section className="card scan-card" aria-label="Scan your cube">
      <h2 className="scan-title">Solve your real cube</h2>
      <p>Show each of its six faces to the camera. Cubя reads the colors, then shows you how to solve it, one move at a time.</p>
      <ul className="scan-tips small muted">
        <li>Good, even light; avoid glare on the stickers.</li>
        <li>On a phone, the back camera is used: cube in one hand, phone in the other.</li>
        <li>Nothing leaves your device.</li>
      </ul>
      <div className="scan-actions">
        <Button variant="primary" icon={<ScanIcon />} onClick={begin}>
          Start scanning
        </Button>
        <Button onClick={byHand}>Enter colors by hand</Button>
      </div>
    </section>
  );
}

function IntroArt() {
  return (
    <>
      <Stage>
        <Cube state={SOLVED_CUBE} />
      </Stage>
      <p className="viewport-hint">Any standard cube: white opposite yellow, green opposite blue</p>
    </>
  );
}

/* ---------- Scanning ---------- */

function StepCard() {
  const step = useScanStore((s) => s.step);
  const faces = useScanStore((s) => s.faces);
  const goToStep = useScanStore((s) => s.goToStep);
  const restart = useScanStore((s) => s.restart);
  const { face, hold, preview } = SCAN_STEPS[step];
  const onlyThisFace = useCallback((_: Cubie, f: StickerFace) => f === face, [face]);

  return (
    <section className="card scan-card" aria-label="Scan step">
      <div className="scan-step-head">
        <span className="card-title">
          Face {step + 1} of 6
        </span>
        <button type="button" className="link-btn small" onClick={restart}>
          Cancel
        </button>
      </div>
      <ol className="scan-progress" aria-label="Faces">
        {SCAN_STEPS.map((s, i) => (
          <li key={s.face}>
            <button
              type="button"
              className={`scan-pip sticker-${s.face} ${i === step ? 'is-current' : ''} ${faces[s.face] ? 'is-done' : ''}`}
              aria-label={`${s.color} face${faces[s.face] ? ', scanned' : ''}${i === step ? ', now' : ''}`}
              aria-current={i === step ? 'step' : undefined}
              onClick={() => goToStep(i)}
            >
              {faces[s.face] && <CheckIcon />}
            </button>
          </li>
        ))}
      </ol>
      <div className="scan-preview" aria-hidden="true">
        <Stage>
          <group rotation={preview}>
            <Cube state={SOLVED_CUBE} isStickerColored={onlyThisFace} />
          </group>
        </Stage>
      </div>
      <p className="scan-hold">{hold}</p>
    </section>
  );
}

function ScanArea() {
  const step = useScanStore((s) => s.step);
  const capture = useScanStore((s) => s.capture);
  const { face, color } = SCAN_STEPS[step];
  return <ScanCamera key={face} face={face} color={color} onCapture={(labs) => capture(face, labs)} />;
}

/* ---------- Review ---------- */

function ReviewCard({ onPlay }: { onPlay: () => void }) {
  const errors = useScanStore((s) => s.errors);
  const confidence = useScanStore((s) => s.confidence);
  const solving = useScanStore((s) => s.solving);
  const solveError = useScanStore((s) => s.solveError);
  const solve = useScanStore((s) => s.solve);
  const begin = useScanStore((s) => s.begin);
  const facelets = useScanStore((s) => s.facelets);
  const unsure = confidence.filter((c, i) => c < UNSURE && i % 9 !== 4).length;
  const ok = errors.length === 0;

  return (
    <section className="card scan-card" aria-label="Check the colors">
      <h2 className="scan-title">Check the colors</h2>
      {ok ? (
        <p>
          {unsure
            ? `This is a real cube. ${unsure} sticker${unsure === 1 ? ' was' : 's were'} hard to read (dashed): check ${unsure === 1 ? 'it' : 'them'} against your cube.`
            : 'Looks right. Compare it with your cube, then solve it.'}
        </p>
      ) : (
        <ul className="scan-errors" role="alert">
          {errors.map((e, i) => (
            <li key={i}>{e.message}</li>
          ))}
        </ul>
      )}
      {solveError && (
        <p className="hand-error" role="alert">
          {solveError}
        </p>
      )}
      <div className="scan-actions">
        <Button variant="primary" onClick={() => void solve()} disabled={!ok || solving}>
          {solving ? 'Solving…' : 'Show me how to solve it'}
        </Button>
        <Button
          disabled={!ok}
          onClick={() => {
            const r = fromFacelets(facelets);
            if (r.ok) {
              playScanned(r.state);
              onPlay();
            }
          }}
        >
          Play this cube
        </Button>
        <Button onClick={begin}>Scan again</Button>
      </div>
    </section>
  );
}

function ReviewArea() {
  const facelets = useScanStore((s) => s.facelets);
  const confidence = useScanStore((s) => s.confidence);
  const errors = useScanStore((s) => s.errors);
  const setSticker = useScanStore((s) => s.setSticker);
  const flagged = useMemo(() => new Set(errors.flatMap((e) => e.stickers)), [errors]);
  // The digital copy of your cube, once the colors make a real cube.
  const cube = useMemo(() => {
    const r = fromFacelets(facelets);
    return r.ok ? r.state : null;
  }, [facelets]);
  return (
    <div className="review-area">
      <div className={`review-cube ${cube ? '' : 'is-invalid'}`}>
        {cube ? (
          <>
            <Stage>
              <Cube state={cube} />
            </Stage>
            <p className="viewport-hint">Your cube. Drag to look around it.</p>
          </>
        ) : (
          <p className="muted small">Your cube appears here once the colors make a real cube.</p>
        )}
      </div>
      <FaceletNet facelets={facelets} confidence={confidence} flagged={flagged} onChange={setSticker} />
    </div>
  );
}

/* ---------- Solving ---------- */

function SolveCard() {
  const solution = useScanStore((s) => s.solution) ?? [];
  const backToReview = useScanStore((s) => s.backToReview);
  const restart = useScanStore((s) => s.restart);
  const player = useAlgorithmPlayer(solution, scanCube);
  const idle = useStore(scanCube, isIdle);
  const { reset } = player;
  useEffect(() => reset(), [solution, reset]);
  const setMoveIndex = useScanStore((s) => s.setMoveIndex);
  useEffect(() => setMoveIndex(player.index), [player.index, setMoveIndex]);

  const done = player.index >= solution.length;
  const move = solution[player.index];

  return (
    <section className="card scan-card solve-card" aria-label="Solve it">
      {done ? (
        <>
          <p className="success">
            <CheckIcon /> {solution.length ? 'Solved!' : 'Already solved!'}
          </p>
          <p>{solution.length ? `${solution.length} moves. Your cube should match the one on screen.` : 'Every face is already one color.'}</p>
        </>
      ) : (
        <>
          <span className="card-title">
            Move {player.index + 1} of {solution.length}
          </span>
          <div className="solve-move" aria-live="polite">
            <span className="solve-notation mono">{formatMove(move)}</span>
            <span className="solve-words">{moveWords(move)}</span>
          </div>
          <p className="muted small">Turn your cube the way the pink arrow shows, then tap Next.</p>
        </>
      )}
      <MoveStrip moves={solution} current={player.index} showNext label="Solution" />
      <div className="solve-controls">
        <Button aria-label="Previous move" icon={<BackIcon />} onClick={player.back} disabled={player.atStart || !idle} />
        {done ? (
          <Button variant="primary" onClick={restart}>
            Scan another cube
          </Button>
        ) : (
          <Button variant="primary" icon={<NextIcon />} onClick={player.next} disabled={!idle}>
            Next
          </Button>
        )}
      </div>
      <button type="button" className="link-btn small" onClick={backToReview}>
        Back to the colors
      </button>
    </section>
  );
}

/** Your cube on screen, with an arrow on the layer to turn next. */
function SolveView() {
  const solution = useScanStore((s) => s.solution) ?? [];
  const index = useScanStore((s) => s.moveIndex);
  const idle = useStore(scanCube, isIdle);
  const move = idle ? solution[index] : undefined;
  return (
    <>
      <Stage>
        <ConnectedCube store={scanCube}>{move && <MoveArrow key={index} move={move} />}</ConnectedCube>
      </Stage>
      <p className="viewport-hint">Hold your cube like this: yellow on top, green facing you</p>
    </>
  );
}

/* ---------- Hand-over to Play ---------- */

function playScanned(state: CubeState) {
  usePlayStore.getState().startFrom(state, 'Your scanned cube');
}
