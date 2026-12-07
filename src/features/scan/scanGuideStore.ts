import { create } from 'zustand';

/** Set once the scanning guide has been closed, any way. */
export const SCAN_GUIDE_KEY = 'cubr.scanGuide.v1';

const storage = () => (typeof localStorage === 'undefined' ? null : localStorage);

interface ScanGuideState {
  open: boolean;
  step: number;
  seen: boolean;
  show: () => void;
  goTo: (step: number) => void;
  close: () => void;
}

/** The how-to-scan guide. Shown before the first scan, then whenever it is asked for. */
export function createScanGuideStore(store: Pick<Storage, 'getItem' | 'setItem'> | null = storage()) {
  return create<ScanGuideState>()((set) => ({
    open: false,
    step: 0,
    seen: store?.getItem(SCAN_GUIDE_KEY) === '1',
    show: () => set({ open: true, step: 0 }),
    goTo: (step) => set({ step }),
    close: () => {
      try {
        store?.setItem(SCAN_GUIDE_KEY, '1');
      } catch {
        // Storage full or blocked: the guide just shows again next visit.
      }
      set({ open: false, seen: true });
    },
  }));
}

export const useScanGuide = createScanGuideStore();
