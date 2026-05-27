import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function loadScanFeedback() {
  if (!globalThis.ScanFeedback) {
    // eslint-disable-next-line no-eval
    (0, eval)(readFileSync(join(root, 'utils/scan-feedback.js'), 'utf8'));
  }
  return globalThis.ScanFeedback;
}

loadScanFeedback();

describe('scan-feedback', () => {
  const {
    isBlockedFetchResponse,
    createEmptyScanFetchStats,
    recordScanFetchResult,
    buildScanOutcomeToasts,
  } = loadScanFeedback();
  describe('isBlockedFetchResponse', () => {
    it('detects 403 and tab fallback failure', () => {
      expect(isBlockedFetchResponse({ ok: false, status: 403, html: '' })).toBe(true);
      expect(isBlockedFetchResponse({
        ok: false, status: 403, html: '', tabFallbackFailed: true,
      })).toBe(true);
    });

    it('ignores successful page fetches', () => {
      expect(isBlockedFetchResponse({ ok: true, status: 200, html: '<html></html>' })).toBe(false);
    });
  });

  describe('recordScanFetchResult', () => {
    it('tracks blocked pages separately from other failures', () => {
      let stats = createEmptyScanFetchStats();
      stats = recordScanFetchResult(stats, { ok: false, status: 403, html: '', tabFallbackFailed: true });
      stats = recordScanFetchResult(stats, { ok: false, status: 0, html: '', error: 'Timeout' });
      stats = recordScanFetchResult(stats, { ok: true, status: 200, html: '<html></html>' });
      expect(stats).toEqual({
        fetchedOk: 1,
        blockedPages: 1,
        tabFallbackFailed: 1,
        failedOther: 1,
      });
    });
  });

  describe('buildScanOutcomeToasts', () => {
    it('returns 403 toast when sub-pages were blocked', () => {
      const toasts = buildScanOutcomeToasts({ totalFound: 2, pagesScanned: 4, blockedPages: 2 });
      expect(toasts).toHaveLength(1);
      expect(toasts[0].msg).toMatch(/2 sub-pages were blocked \(403\/WAF\)/);
      expect(toasts[0].isError).toBe(true);
    });

    it('returns zero-contact toast after multi-page scan', () => {
      const toasts = buildScanOutcomeToasts({ totalFound: 0, pagesScanned: 8 });
      expect(toasts).toHaveLength(1);
      expect(toasts[0].msg).toMatch(/No emails or phones found after 8 pages/);
    });

    it('combines SPA hint with zero contacts on current page', () => {
      const toasts = buildScanOutcomeToasts({
        totalFound: 0, pagesScanned: 1, spaHydrating: true,
      });
      expect(toasts).toHaveLength(1);
      expect(toasts[0].msg).toMatch(/single-page app may still be loading/);
    });

    it('warns on SPA when only a few contacts were found', () => {
      const toasts = buildScanOutcomeToasts({
        totalFound: 1, pagesScanned: 1, spaHydrating: true,
      });
      expect(toasts).toHaveLength(1);
      expect(toasts[0].isError).toBe(false);
      expect(toasts[0].msg).toMatch(/still updating \(SPA\)/);
    });

    it('returns empty array when scan succeeded normally', () => {
      expect(buildScanOutcomeToasts({ totalFound: 5, pagesScanned: 3 })).toEqual([]);
    });
  });
});
