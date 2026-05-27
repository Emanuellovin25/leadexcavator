import { describe, it, expect } from 'vitest';

const { Config } = globalThis;

describe('Config scan modes', () => {
  it('current mode caps at 1 page for free and paid', () => {
    expect(Config.getScanPageCap('current', false)).toBe(1);
    expect(Config.getScanPageCap('current', true)).toBe(1);
  });

  it('smart mode caps Free at 15; paid scans all discovered up to safety max', () => {
    expect(Config.getScanPageCap('smart', false)).toBe(15);
    expect(Config.getScanPageCap('smart', true)).toBe(Config.SCAN_PAGE_SAFETY_MAX);
  });

  it('full mode uses safety max for paid; blocks Free in UI helper', () => {
    expect(Config.getScanPageCap('full', true)).toBe(Config.SCAN_PAGE_SAFETY_MAX);
    expect(Config.getScanPageCap('full', false)).toBe(15);
    expect(Config.isScanModeAllowed('full', false)).toBe(false);
    expect(Config.isScanModeAllowed('full', true)).toBe(true);
  });

  it('getScanMaxAdditional derives extra-page budget from total cap', () => {
    expect(Config.getScanMaxAdditional('current', false)).toBe(0);
    expect(Config.getScanMaxAdditional('smart', false)).toBe(14);
    expect(Config.getScanMaxAdditional('smart', true)).toBe(Config.SCAN_PAGE_SAFETY_MAX - 1);
    expect(Config.getScanMaxAdditional('full', true)).toBe(Config.SCAN_PAGE_SAFETY_MAX - 1);
  });

  it('getScanL2Cap never exceeds remaining plan page budget', () => {
    expect(Config.getScanL2Cap(14, 14)).toBe(0);
    expect(Config.getScanL2Cap(14, 5)).toBe(9);
    expect(Config.getScanL2Cap(Config.SCAN_PAGE_SAFETY_MAX - 1, 480)).toBe(19);
    expect(Config.getScanL2Cap(Config.SCAN_PAGE_SAFETY_MAX - 1, 450)).toBe(20);
  });

  it('resolveScanMode falls back when full is stored on Free plan', () => {
    expect(Config.resolveScanMode('full', false)).toBe('smart');
    expect(Config.resolveScanMode('full', true)).toBe('full');
    expect(Config.resolveScanMode('bogus', false)).toBe('smart');
  });

  it('resolveAutoScanMode picks smart for Free and full for PRO', () => {
    expect(Config.resolveAutoScanMode(false)).toBe('smart');
    expect(Config.resolveAutoScanMode(true)).toBe('full');
    expect(Config.resolveActiveScanMode(false)).toBe('smart');
    expect(Config.resolveActiveScanMode(true)).toBe('full');
  });

  it('deep scan storage key is le_deep_scan (OFF by default in UI)', () => {
    expect(Config.DEEP_SCAN_STORAGE_KEY).toBe('le_deep_scan');
  });

  it('DEBUG_SCAN_TIMING defaults off (dev console timing logs)', () => {
    expect(Config.DEBUG_SCAN_TIMING).toBe(false);
  });

  it('SCAN_INLINE_EXTRACT enables content-script Phase A fast path (6.50)', () => {
    expect(Config.SCAN_INLINE_EXTRACT).toBe(true);
  });
});
