import { beforeAll, describe, expect, it } from 'vitest';

describe('Scan page progress pct', () => {
  beforeAll(async () => {
    await import('./setup/load-popup-bundle.js');
  });

  it('computeProgressPct reflects scanned / total', () => {
    const pct = window.Scan.computeProgressPct;
    expect(pct(0, 10)).toBe(0);
    expect(pct(1, 4)).toBe(25);
    expect(pct(3, 4)).toBe(75);
    expect(pct(4, 4, false)).toBe(100);
    expect(pct(4, 4, true)).toBe(99);
  });

  it('caps at 100 when capAt99 is false', () => {
    expect(window.Scan.computeProgressPct(10, 10, false)).toBe(100);
  });
});
