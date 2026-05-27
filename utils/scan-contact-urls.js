/* Contact-page-only rescan helpers (Faza 6.47) */
'use strict';

const CONTACT_FALLBACK_PATHS = ['/contact', '/contact-us'];

function _hostnameKey(url) {
  try { return new URL(url).hostname.replace(/^www\./i, '').toLowerCase(); } catch (_) { return ''; }
}

/**
 * Normalize and dedupe same-origin URLs for contact-only rescan.
 * @param {string} sourceUrl
 * @param {string[]} urls
 * @returns {string[]}
 */
function filterContactUrlsForOrigin(sourceUrl, urls) {
  const LE = (typeof window !== 'undefined' && window.LeadExtractor)
    || (typeof globalThis !== 'undefined' && globalThis.LeadExtractor)
    || null;
  const normalizeUrl = LE?.normalizeFetchUrl || ((u) => u);
  let origin;
  try { origin = new URL(sourceUrl).origin; } catch (_) { return []; }
  const originHost = _hostnameKey(sourceUrl);

  const out = [];
  const seen = new Set();
  for (const u of urls || []) {
    if (!u) continue;
    try {
      const abs = new URL(u, origin).href;
      if (_hostnameKey(abs) !== originHost) continue;
      let pathKey = '/';
      try { pathKey = new URL(abs).pathname.replace(/\/$/, '') || '/'; } catch (_) {}
      const key = `${_hostnameKey(abs)}${pathKey}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(abs);
    } catch (_) {}
  }
  return out;
}

/**
 * Fallback /contact paths when nav-detected URLs were not stored on the card.
 * @param {string} sourceUrl
 * @returns {string[]}
 */
function contactFallbackUrls(sourceUrl) {
  let origin;
  try { origin = new URL(sourceUrl).origin; } catch (_) { return []; }
  return CONTACT_FALLBACK_PATHS.map(p => origin + p);
}

/**
 * Pick contact URLs: stored list, else same-host pending scan pages, else fallbacks.
 * @param {string} sourceUrl
 * @param {string[]} storedUrls
 * @param {string[]} [pendingRelevant]
 * @returns {string[]}
 */
function resolveContactPageUrls(sourceUrl, storedUrls, pendingRelevant) {
  const fromStored = filterContactUrlsForOrigin(sourceUrl, storedUrls);
  if (fromStored.length) return fromStored;

  const host = _hostnameKey(sourceUrl);
  const fromPending = filterContactUrlsForOrigin(
    sourceUrl,
    (pendingRelevant || []).filter(u => _hostnameKey(u) === host),
  );
  if (fromPending.length) return fromPending;

  return contactFallbackUrls(sourceUrl);
}

if (typeof window !== 'undefined') {
  window.ScanContactUrls = {
    filterContactUrlsForOrigin,
    contactFallbackUrls,
    resolveContactPageUrls,
    CONTACT_FALLBACK_PATHS,
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    filterContactUrlsForOrigin,
    contactFallbackUrls,
    resolveContactPageUrls,
    CONTACT_FALLBACK_PATHS,
  };
}
