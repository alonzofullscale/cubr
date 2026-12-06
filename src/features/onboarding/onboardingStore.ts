import { create } from 'zustand';

/** Set once the first-visit tour has been closed, any way. */
export const ONBOARDED_KEY = 'cubr.onboarded.v1';

const storage = () => (typeof localStorage === 'undefined' ? null : localStorage);

interface OnboardingState {
  open: boolean;
  step: number;
  /** Open the tour at the start (the help button). */
  show: () => void;
  goTo: (step: number) => void;
  /** Close the tour and remember it was seen. */
  close: () => void;
}

/** The tour opens by itself on the first visit only. */
export function createOnboardingStore(store: Pick<Storage, 'getItem' | 'setItem'> | null = storage()) {
  return create<OnboardingState>()((set) => ({
    open: store?.getItem(ONBOARDED_KEY) !== '1',
    step: 0,
    show: () => set({ open: true, step: 0 }),
    goTo: (step) => set({ step }),
    close: () => {
      try {
        store?.setItem(ONBOARDED_KEY, '1');
      } catch {
        // Storage full or blocked: the tour just shows again next visit.
      }
      set({ open: false });
    },
  }));
}

export const useOnboarding = createOnboardingStore();
