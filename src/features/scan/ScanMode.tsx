import { useEffect, useMemo } from 'react';
import { useStore } from 'zustand';
import { solvedState, type CubeState, type StickerFace } from '../../core/cube';
import { COLOR_NAMES, fromFacelets } from '../../core/facelets';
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
import { FaceDiagram } from './FaceDiagram';
import { FaceletNet } from './FaceletNet';
import { MoveArrow } from './MoveArrow';
import { moveWords } from './moveWords';
import { ScanCamera } from './ScanCamera';
import { ScanGuide } from './ScanGuide';
import { useScanGuide } from './scanGuideStore';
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
      <ScanGuide />
    </div>
  );
}

function ColorName({ face }: { face: StickerFace }) {
  return (
    <span className="color-name">
      <i className={`sticker-${face}`} />
      {COLOR_NAMES[face].toUpperCase()}
    </span>
  );
}

/* ---------- Intro ---------- */

function IntroCard() {
  const begin = useScanStore((s) => s.begin);
  const { seen, show } = useScanGuide();
  const byHand = useScanStore((s) => s.enterByHand);
  return (
    <section className="card scan-card" aria-label="Scan your cube">
      <h2 className="scan-title">Solve your real cube</h2>
      <p>Show its 6 sides to the camera. Cubя then tells you every move, one at a time. It takes about a minute.</p>
      <ul className="scan-tips small muted">
        <li>Never done this? Tap “How to scan” below.</li>
        <li>The video never leaves your device.</li>
      </ul>
      <div className="scan-actions">
        <Button variant="primary" icon={<ScanIcon />} onClick={seen ? begin : show}>
          Start scanning
        </Button>
        <Button onClick={show}>How to scan (step by step)</Button>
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
  const showGuide = useScanGuide((s) => s.show);
  const { face, top } = SCAN_STEPS[step];

  return (
    <section className="card scan-card" aria-label="Scan step">
      <div className="scan-step-head">
        <span className="card-title">
          Side {step + 1} of 6
        </span>
        <span className="scan-links">
          <button type="button" className="link-btn small" onClick={showGuide}>
            How to scan
          </button>
          <button type="button" className="link-btn small" onClick={restart}>
            Cancel
          </button>
        </span>
      </div>
      <ol className="scan-progress" aria-label="Faces">
        {SCAN_STEPS.map((s, i) => (
          <li key={s.face}>
            <button
              type="button"
              className={`scan-pip sticker-${s.face} ${i === step ? 'is-current' : ''} ${faces[s.face] ? 'is-done' : ''}`}
              aria-label={`${COLOR_NAMES[s.face]} side${faces[s.face] ? ', scanned' : ''}${i === step ? ', now' : ''}`}
              aria-current={i === step ? 'step' : undefined}
              onClick={() => goToStep(i)}
            >
              {faces[s.face] && <CheckIcon />}
            </button>
          </li>
        ))}
      </ol>
      <div className="scan-diagram">
        <FaceDiagram stickers={`    ${face}    `} top={top} />
      </div>
      <ol className="scan-hold">
        <li>
          <ColorName face={face} /> middle square <b>at the camera</b>
        </li>
        <li>
          <ColorName face={top} /> middle square <b>on top</b>
        </li>
      </ol>
    </section>
  );
}

function ScanArea() {
  const step = useScanStore((s) => s.step);
  const capture = useScanStore((s) => s.capture);
  const guideOpen = useScanGuide((s) => s.open);
  const { face } = SCAN_STEPS[step];
  // No camera behind the guide: it would go on capturing.
  if (guideOpen) return null;
  return <ScanCamera key={face} face={face} color={COLOR_NAMES[face]} onCapture={(labs) => capture(face, labs)} />;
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
        <>
        <p>
          <b>Something was read wrong.</b> Hold your cube next to the screen, tap any square that doesn’t match, then tap its real color. If lots
          are wrong, tap Scan again and check which color is <b>on top</b> for each side.
        </p>
        <ul className="scan-errors" role="alert">
          {errors.map((e, i) => (
            <li key={i}>{e.message}</li>
          ))}
        </ul>
        </>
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
          {player.index === 0 ? (
            <p className="solve-first small">
              <b>First, hold your cube:</b> <ColorName face="U" /> middle on top, <ColorName face="F" /> middle facing you. Keep it that way the
              whole time.
            </p>
          ) : (
            <p className="muted small">Turn your cube the way the pink arrow shows, then tap Next.</p>
          )}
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
