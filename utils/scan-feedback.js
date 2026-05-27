/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — utils/scan-feedback.js
   Granular scan outcome toasts (Faza 6.46): 403/WAF, zero contacts, SPA hint.
═══════════════════════════════════════════════════════════ */

(function (global) {
  'use strict';

  const BLOCK_STATUSES = new Set([403, 429, 503]);

  /** @param {{ ok?: boolean, status?: number, html?: string, tabFallbackFailed?: boolean }} response */
  function isBlockedFetchResponse(response) {
    if (!response) return false;
    if (response.tabFallbackFailed) return true;
    if (BLOCK_STATUSES.has(response.status)) return true;
    return false;
  }

  function createEmptyScanFetchStats() {
    return { fetchedOk: 0, blockedPages: 0, tabFallbackFailed: 0, failedOther: 0 };
  }

  /**
   * @param {ReturnType<typeof createEmptyScanFetchStats>|null} stats
   * @param {{ ok?: boolean, status?: number, html?: string, tabFallbackFailed?: boolean }} response
   */
  function recordScanFetchResult(stats, response) {
    const next = stats || createEmptyScanFetchStats();
    if (!response) {
      next.failedOther += 1;
      return next;
    }
    if (response.ok && response.html) {
      next.fetchedOk += 1;
      return next;
    }
    if (isBlockedFetchResponse(response)) {
      next.blockedPages += 1;
      if (response.tabFallbackFailed) next.tabFallbackFailed += 1;
      return next;
    }
    next.failedOther += 1;
    return next;
  }

  /**
   * @param {{
   *   totalFound?: number,
   *   pagesScanned?: number,
   *   blockedPages?: number,
   *   tabFallbackFailed?: number,
   *   spaHydrating?: boolean,
   *   stopped?: boolean,
   * }} opts
   * @returns {Array<{ msg: string, isError: boolean }>}
   */
  function buildScanOutcomeToasts(opts) {
    const {
      totalFound = 0,
      pagesScanned = 1,
      blockedPages = 0,
      tabFallbackFailed = 0,
      spaHydrating = false,
      stopped = false,
    } = opts || {};

    /** @type {Array<{ msg: string, isError: boolean }>} */
    const toasts = [];

    if (blockedPages > 0) {
      let msg = blockedPages === 1
        ? '1 sub-page was blocked (403/WAF)'
        : `${blockedPages} sub-pages were blocked (403/WAF)`;
      if (tabFallbackFailed > 0) {
        msg += tabFallbackFailed === 1
          ? ' — browser fallback also failed for 1 URL'
          : ` — browser fallback also failed for ${tabFallbackFailed} URLs`;
      } else {
        msg += ' — results include only pages we could fetch';
      }
      toasts.push({ msg, isError: true });
    }

    if (totalFound === 0 && !stopped) {
      let msg = pagesScanned > 1
        ? `No emails or phones found after ${pagesScanned} pages`
        : 'No emails or phones found on this page';
      if (spaHydrating) {
        msg += ' — single-page app may still be loading; open Contact/About or rescan';
      } else if (pagesScanned > 1) {
        msg += ' — try Contact/About or enable Deep scan';
      } else {
        msg += ' — try navigating to Contact/About first';
      }
      toasts.push({ msg, isError: true });
    } else if (spaHydrating && totalFound > 0 && totalFound < 3) {
      toasts.push({
        msg: 'Page was still updating (SPA) when scanned — rescan after it finishes for more contacts',
        isError: false,
      });
    }

    return toasts;
  }

  global.ScanFeedback = {
    isBlockedFetchResponse,
    createEmptyScanFetchStats,
    recordScanFetchResult,
    buildScanOutcomeToasts,
  };
})(typeof window !== 'undefined' ? window : globalThis);
