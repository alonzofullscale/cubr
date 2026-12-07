import { describe, expect, it } from 'vitest';
import { SCAN_GUIDE_KEY, createScanGuideStore } from './scanGuideStore';

const memory = (data: Record<string, string> = {}) => ({
  getItem: (k: string) => data[k] ?? null,
  setItem: (k: string, v: string) => void (data[k] = v),
});

describe('scan guide', () => {
  it('is unseen at first, and remembered once closed', () => {
    const store = memory();
    const guide = createScanGuideStore(store);
    expect(guide.getState()).toMatchObject({ open: false, seen: false });
    guide.getState().show();
    expect(guide.getState().open).toBe(true);
    guide.getState().close();
    expect(guide.getState()).toMatchObject({ open: false, seen: true });
    expect(store.getItem(SCAN_GUIDE_KEY)).toBe('1');
    expect(createScanGuideStore(store).getState().seen).toBe(true);
  });

  it('always opens on the first card', () => {
    const guide = createScanGuideStore(memory());
    guide.getState().goTo(3);
    guide.getState().show();
    expect(guide.getState().step).toBe(0);
  });
});
