import { CheckIcon } from '../../ui/icons';
import { LESSONS } from './lessons';
import { useLearnStore } from './learnStore';

export function LessonList() {
  const lessonId = useLearnStore((s) => s.lessonId);
  const completed = useLearnStore((s) => s.completed);
  const select = useLearnStore((s) => s.select);

  return (
    <nav className="card lessons" aria-label="Lessons">
      <h2 className="card-title">
        Beginner's method <span className="muted small">{completed.length}/{LESSONS.length}</span>
      </h2>
      <ol className="lesson-list">
        {LESSONS.map((lesson, i) => {
          const done = completed.includes(lesson.id);
          return (
            <li key={lesson.id}>
              <button
                type="button"
                className={`lesson ${lesson.id === lessonId ? 'is-current' : ''}`}
                aria-current={lesson.id === lessonId ? 'true' : undefined}
                onClick={() => select(lesson.id)}
              >
                <span className={`lesson-num ${done ? 'is-done' : ''}`}>{done ? <CheckIcon /> : i + 1}</span>
                <span className="lesson-text">
                  <span className="lesson-title">{lesson.title}</span>
                  <span className="lesson-summary">{lesson.summary}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
