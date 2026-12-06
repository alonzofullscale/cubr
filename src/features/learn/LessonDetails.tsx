import { Button } from '../../ui/Button';
import { CheckIcon, ResetIcon } from '../../ui/icons';
import type { Phase } from './learnStore';
import type { Lesson } from './lessons';

interface LessonDetailsProps {
  lesson: Lesson;
  index: number;
  phase: Phase;
  hasNext: boolean;
  onTry: () => void;
  onWatch: () => void;
  onNext: () => void;
}

/** Explanation plus the "Try it" flow. */
export function LessonDetails({ lesson, index, phase, hasNext, onTry, onWatch, onNext }: LessonDetailsProps) {
  return (
    <section className="card details" aria-label="Lesson">
      <p className="eyebrow">Lesson {index + 1}</p>
      <h1 className="lesson-heading">{lesson.title}</h1>
      <div className="explanation">
        {lesson.explanation.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
      <p className="muted small">Gray stickers don't matter for this step.</p>

      {phase === 'watch' && (
        <div className="try">
          <p className="small">Watched it? Now do it yourself on the same case.</p>
          <Button variant="success" onClick={onTry}>
            Try it
          </Button>
        </div>
      )}

      {phase === 'try' && (
        <div className="try">
          <p className="small">
            Turn the cube with drags or keys. It counts as soon as the colored pieces are solved.
          </p>
          <div className="row">
            <Button icon={<ResetIcon />} onClick={onTry}>
              Reset case
            </Button>
            <Button onClick={onWatch}>Watch again</Button>
          </div>
        </div>
      )}

      {phase === 'done' && (
        <div className="try try-done" role="status">
          <p className="success">
            <CheckIcon /> Nice, you solved it.
          </p>
          <div className="row">
            {hasNext && (
              <Button variant="primary" onClick={onNext}>
                Next lesson
              </Button>
            )}
            <Button onClick={onTry}>Try again</Button>
          </div>
        </div>
      )}
    </section>
  );
}
