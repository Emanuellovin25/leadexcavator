import { describe, it, expect } from 'vitest';

const { Config } = globalThis;

describe('Config scan modes', () => {
  it('current mode caps at 1 page for free and paid', () => {
    expect(Config.getScanPageCap('current', false)).toBe(1);
    expect(Config.getScanPageCap('current', true)).toBe(1);
  });

  it('smart mode caps Free at 15 and paid higher', () => {
    expect(Config.getScanPageCap('smart', false)).toBe(15);
    expect(Config.getScanPageCap('smart', true)).toBe(50);
  });

  it('full mode caps paid at 150 and blocks Free in UI helper', () => {
    expect(Config.getScanPageCap('full', true)).toBe(150);
    expect(Config.isScanModeAllowed('full', false)).toBe(false);
    expect(Config.isScanModeAllowed('full', true)).toBe(true);
  });

  it('resolveScanMode falls back when full is stored on Free plan', () => {
    expect(Config.resolveScanMode('full', false)).toBe('smart');
    expect(Config.resolveScanMode('full', true)).toBe('full');
    expect(Config.resolveScanMode('bogus', false)).toBe('smart');
  });

  it('deep scan storage key is le_deep_scan (OFF by default in UI)', () => {
    expect(Config.DEEP_SCAN_STORAGE_KEY).toBe('le_deep_scan');
  });
});
