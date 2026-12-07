import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from './Button';
import { CloseIcon } from './icons';

export interface TourCard {
  id: string;
  art: ReactNode;
  tone: 'blue' | 'yellow' | 'green' | 'plain';
  title: string;
  body: ReactNode;
  note?: string;
}

interface CardTourProps {
  cards: TourCard[];
  step: number;
  goTo: (step: number) => void;
  close: () => void;
  heading: ReactNode;
  /** The last card's buttons. */
  finish: { label: string; icon?: ReactNode; onClick: () => void; otherLabel?: string };
}

/** A dialog of cards to page through. Mount it to open it. */
export function CardTour({ cards, step, goTo, close, heading, finish }: CardTourProps) {
  const primary = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    return () => opener?.focus?.();
  }, []);

  useEffect(() => primary.current?.focus(), [step]);

  const card = cards[step];
  const last = step === cards.length - 1;

  return (
    <div className="onboarding" onClick={(e) => e.target === e.currentTarget && close()}>
      <div
        ref={panel}
        className="onboarding-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        aria-describedby="onboarding-body"
        // Keys stay in the tour (they never turn the cube underneath): arrows page through the
        // cards, Escape closes, Tab cycles through the tour's own buttons.
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') close();
          else if (e.key === 'ArrowRight' && !last) goTo(step + 1);
          else if (e.key === 'ArrowLeft' && step > 0) goTo(step - 1);
          else if (e.key === 'Tab') {
            const items = [...(panel.current?.querySelectorAll<HTMLElement>('button') ?? [])];
            const at = items.indexOf(document.activeElement as HTMLElement);
            const next = (at + (e.shiftKey ? -1 : 1) + items.length) % items.length;
            items[next]?.focus();
            e.preventDefault();
          }
        }}
      >
        <div className="onboarding-top">
          <span className="muted small">{heading}</span>
          <button type="button" className="icon-btn" aria-label="Close" onClick={close}>
            <CloseIcon />
          </button>
        </div>

        <div className={`onboarding-art tone-${card.tone}`} aria-hidden="true">
          {card.art}
        </div>
        <p className="onboarding-step muted small">
          {step + 1} of {cards.length}
        </p>
        <h2 id="onboarding-title" className="onboarding-title">
          {card.title}
        </h2>
        <div id="onboarding-body" className="onboarding-body">
          {card.body}
        </div>
        {card.note && <p className="onboarding-note small">{card.note}</p>}

        <div className="onboarding-dots" role="tablist" aria-label="Cards">
          {cards.map((c, i) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={i === step}
              aria-label={c.title}
              className={i === step ? 'is-on' : ''}
              onClick={() => goTo(i)}
            />
          ))}
        </div>

        <div className="onboarding-actions">
          {last ? (
            <>
              <Button onClick={finish.otherLabel ? close : () => goTo(step - 1)}>{finish.otherLabel ?? 'Back'}</Button>
              <Button ref={primary} variant="primary" icon={finish.icon} onClick={finish.onClick}>
                {finish.label}
              </Button>
            </>
          ) : (
            <>
              <Button onClick={step === 0 ? close : () => goTo(step - 1)}>{step === 0 ? 'Skip' : 'Back'}</Button>
              <Button ref={primary} variant="primary" onClick={() => goTo(step + 1)}>
                Next
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
