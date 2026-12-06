import { describe, expect, it } from 'vitest';
import { ONBOARDED_KEY, createOnboardingStore } from './onboardingStore';

function memory(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) };
}

describe('onboarding', () => {
  it('opens on the first visit, at the first card', () => {
    const s = createOnboardingStore(memory()).getState();
    expect(s.open).toBe(true);
    expect(s.step).toBe(0);
  });

  it('stays closed once it has been closed, on later visits too', () => {
    const store = memory();
    const first = createOnboardingStore(store);
    first.getState().goTo(2);
    first.getState().close();
    expect(first.getState().open).toBe(false);
    expect(store.data[ONBOARDED_KEY]).toBe('1');
    expect(createOnboardingStore(store).getState().open).toBe(false);
  });

  it('the help button reopens it from the start', () => {
    const s = createOnboardingStore(memory({ [ONBOARDED_KEY]: '1' }));
    s.getState().goTo(2);
    s.getState().show();
    expect(s.getState()).toMatchObject({ open: true, step: 0 });
  });

  it('works without storage (private browsing): opens, and closes for this visit', () => {
    const s = createOnboardingStore(null);
    expect(s.getState().open).toBe(true);
    s.getState().close();
    expect(s.getState().open).toBe(false);
  });
});
