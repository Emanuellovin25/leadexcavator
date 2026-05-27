/**
 * Lead Excavator — Trust Detector: HTTPS & Security Signals
 * utils/detectors/trust/httpsDetector.js
 *
 * Checks for trust signals:
 * - HTTPS usage
 * - Mixed content (HTTP resources on an HTTPS page)
 * - Presence of a privacy policy link
 * - Presence of any trust badges / SSL seals
 */

'use strict';

(function () {

  /**
   * @param {Document} doc
   * @param {{ url: string, rawHtml?: string }} meta
   * @returns {object[]}
   */
  function detect(doc, metaInfo) {
    const results = [];
    const pageUrl = (metaInfo?.url || '').trim();

    // ── 1. HTTPS check ───────────────────────────────────────
    if (pageUrl) {
      const isHttps = pageUrl.startsWith('https://');
      if (!isHttps && !pageUrl.startsWith('file://') && !pageUrl.startsWith('chrome')) {
        results.push({
          type:       'no-https',
          category:   'Trust',
          severity:   'high',
          confidence: 1.0,
          message:    'Page is served over HTTP. Browsers mark HTTP sites as "Not Secure", reducing visitor trust.',
          metadata:   { url: pageUrl, protocol: 'http' }
        });
        // Skip mixed-content check — irrelevant for plain HTTP
        return _continueChecks(doc, results);
      }
    }

    // ── 2. Mixed content (HTTP resources on HTTPS page) ──────
    // Check src / href attributes of scripts, images, iframes, stylesheets
    let mixedCount = 0;
    try {
      const MXQ = 'script[src^="http:"], img[src^="http:"], iframe[src^="http:"], link[href^="http:"]';
      mixedCount = doc.querySelectorAll(MXQ).length;
    } catch (_) {}

    if (mixedCount > 0) {
      results.push({
        type:       'mixed-content',
        category:   'Trust',
        severity:   'medium',
        confidence: 0.9,
        message:    `${mixedCount} resource${mixedCount !== 1 ? 's' : ''} loaded over HTTP on an HTTPS page. Browsers may block these and show security warnings.`,
        metadata:   { mixedCount }
      });
    }

    return _continueChecks(doc, results);
  }

  /**
   * Checks that run regardless of HTTPS status.
   */
  function _continueChecks(doc, results) {

    // ── 3. Privacy policy link ───────────────────────────────
    const PRIVACY_RE = /privacy|datenschutz|gdpr|cookie.?policy|politique.?de.?confid/i;
    let hasPrivacy = false;
    try {
      doc.querySelectorAll('a[href]').forEach(el => {
        const text = (el.textContent || '').toLowerCase();
        const href = (el.getAttribute('href') || '').toLowerCase();
        if (PRIVACY_RE.test(text) || PRIVACY_RE.test(href)) hasPrivacy = true;
      });
    } catch (_) {}

    if (!hasPrivacy) {
      results.push({
        type:       'missing-privacy-policy',
        category:   'Trust',
        severity:   'medium',
        confidence: 0.8,
        message:    'No privacy policy link detected. GDPR and CCPA require sites collecting data to provide one.',
        metadata:   { found: false }
      });
    }

    // ── 4. Trust badges / SSL seals ──────────────────────────
    const TRUST_BADGE_RE = /trust|ssl.?seal|secure|verified|mcafee|norton|godaddy|comodo|geotrust|digicert/i;
    let hasBadge = false;
    try {
      doc.querySelectorAll('img[alt], img[title], img[src]').forEach(img => {
        const alt  = (img.getAttribute('alt')   || '').toLowerCase();
        const src  = (img.getAttribute('src')   || '').toLowerCase();
        const ttl  = (img.getAttribute('title') || '').toLowerCase();
        if (TRUST_BADGE_RE.test(alt) || TRUST_BADGE_RE.test(src) || TRUST_BADGE_RE.test(ttl)) {
          hasBadge = true;
        }
      });
    } catch (_) {}

    // This is informational — not a problem, just a missing opportunity
    if (!hasBadge) {
      results.push({
        type:       'no-trust-badges',
        category:   'Trust',
        severity:   'low',
        confidence: 0.6,
        message:    'No visible trust badges or security seals found. Adding SSL/trust seals near CTAs can improve conversions.',
        metadata:   { found: false }
      });
    }

    return results;
  }

  // ── Export ─────────────────────────────────────────────────
  if (typeof window !== 'undefined') {
    window.Detectors = window.Detectors || {};
    window.Detectors.HttpsDetector = { detect };
  }

})();
