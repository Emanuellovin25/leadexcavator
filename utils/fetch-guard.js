/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — utils/fetch-guard.js
   Detect 403/WAF responses that should retry via hidden tab + EXTRACT_PAGE.
═══════════════════════════════════════════════════════════ */

'use strict';

const TAB_FALLBACK_HTTP_STATUSES = new Set([403, 429, 503]);

/**
 * True when HTML looks like a bot/WAF challenge rather than a real page.
 * @param {string} html
 * @returns {boolean}
 */
export function isWafOrBlockHtml(html) {
  if (!html || typeof html !== 'string') return false;
  const len = html.length;
  if (len > 45000) return false;

  const sample = html.slice(0, 12000).toLowerCase();
  if (len > 25000 && /<(?:article|main|footer|nav)\b/i.test(html)) return false;

  if (/cf-[-_]?(?:challenge|browser)|__cf_bm|cdn-cgi\/challenge|challenge-platform/.test(sample)) {
    return true;
  }
  if (/just a moment|checking your browser before accessing|attention required|ray id:/.test(sample)) {
    return true;
  }
  if (/cloudflare/i.test(sample) && /challenge|blocked|captcha/.test(sample)) {
    return true;
  }
  if (/(?:datadome|perimeter\s*x|akamai)/i.test(sample) && /captcha|challenge|blocked/i.test(sample)) {
    return true;
  }
  if (/access denied|request blocked|forbidden/.test(sample) && len < 12000) {
    return true;
  }
  return false;
}

/**
 * @param {{ ok?: boolean, status?: number, html?: string }} result
 * @param {'probe'|'page'|undefined} fetchKind
 * @returns {boolean}
 */
export function shouldTabFallback(result, fetchKind) {
  if (fetchKind === 'probe') return false;
  if (!result) return false;
  if (TAB_FALLBACK_HTTP_STATUSES.has(result.status)) return true;
  if (result.ok && result.html && isWafOrBlockHtml(result.html)) return true;
  return false;
}
