import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from '../../ui/Button';
import { BookIcon, CloseIcon, CubeIcon, HandIcon, ScanIcon } from '../../ui/icons';
import { LESSONS } from '../learn/lessons';
import { useOnboarding } from './onboardingStore';

/** A phone or tablet: no mouse, no keyboard shortcuts, and hands are busy holding it. */
const touch = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

interface Card {
  id: string;
  icon: ReactNode;
  tone: 'blue' | 'yellow' | 'green';
  title: string;
  body: string;
  note?: string;
}

function cards(phone: boolean): Card[] {
  return [
    {
      id: 'play',
      icon: <CubeIcon />,
      tone: 'blue',
      title: 'A cube you can play with',
      body: phone
        ? 'Drag a sticker to turn its layer, drag around the cube to look. Scramble it, then race the timer.'
        : 'Drag a sticker to turn its layer, drag around the cube to look, or use the keys. Scramble it, then race the timer.',
    },
    {
      id: 'learn',
      icon: <BookIcon />,
      tone: 'yellow',
      title: 'Learn to solve it',
      body: `${LESSONS.length} short lessons take you through the beginner's method. Watch each step, then try it yourself on the same cube.`,
    },
    {
      id: 'scan',
      icon: <ScanIcon />,
      tone: 'blue',
      title: 'Stuck on a real cube?',
      body: 'Open Scan and show its six faces to your camera. You get a 3D copy of your cube and the next move to make, all the way to solved.',
    },
    {
      id: 'hands',
      icon: <HandIcon />,
      tone: 'green',
      title: 'Or turn it with your hands',
      body: 'Hold an imaginary cube in front of your camera and turn it with real finger tricks. The video never leaves your device.',
      note: phone ? 'On a phone, prop it up so both hands are free.' : undefined,
    },
  ];
}

/**
 * First-visit tour: what you can do here, in four cards, ending on hand control. Opens by
 * itself once; the help button in the top bar brings it back.
 */
export function Onboarding({ onTryHands }: { onTryHands: () => void }) {
  const { open, step, goTo, close } = useOnboarding();
  const primary = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    return () => (opener.current as HTMLElement | null)?.focus?.();
  }, [open]);

  useEffect(() => {
    if (open) primary.current?.focus();
  }, [open, step]);

  if (!open) return null;
  const all = cards(touch());
  const card = all[step];
  const last = step === all.length - 1;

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
          <span className="muted small">
            Welcome to <strong className="onboarding-brand">Cubя</strong>
          </span>
          <button type="button" className="icon-btn" aria-label="Close" onClick={close}>
            <CloseIcon />
          </button>
        </div>

        <div className={`onboarding-art tone-${card.tone}`} aria-hidden="true">
          {card.icon}
        </div>
        <p className="onboarding-step muted small">
          {step + 1} of {all.length}
        </p>
        <h2 id="onboarding-title" className="onboarding-title">
          {card.title}
        </h2>
        <p id="onboarding-body" className="onboarding-body">
          {card.body}
        </p>
        {card.note && <p className="onboarding-note small">{card.note}</p>}

        <div className="onboarding-dots" role="tablist" aria-label="Cards">
          {all.map((c, i) => (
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
              <Button onClick={close}>Just play</Button>
              <Button
                ref={primary}
                variant="primary"
                icon={<HandIcon />}
                onClick={() => {
                  close();
                  onTryHands();
                }}
              >
                Try hand control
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
