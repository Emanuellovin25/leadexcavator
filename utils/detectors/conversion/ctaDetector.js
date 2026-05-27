/**
 * Lead Excavator — Conversion Detector: Call-To-Action Presence
 * utils/detectors/conversion/ctaDetector.js
 *
 * Checks whether the page has visible CTAs (buttons / links with action text)
 * and flags pages likely to be missing conversion-driving elements.
 */

'use strict';

(function () {

  // Keywords that indicate a conversion-intent button or link
  const CTA_KEYWORDS = [
    'get started', 'start free', 'sign up', 'sign-up', 'signup',
    'try free', 'try now', 'free trial', 'start trial',
    'buy now', 'buy today', 'order now', 'purchase',
    'subscribe', 'subscribe now',
    'book now', 'book a', 'schedule', 'reserve',
    'contact us', 'get in touch', 'reach out',
    'request demo', 'request a demo', 'book a demo', 'watch demo',
    'get quote', 'get a quote', 'free quote',
    'download', 'get the app', 'install',
    'learn more', 'see pricing', 'view plans',
    'apply now', 'join now', 'register'
  ];

  /**
   * @param {Document} doc
   * @param {{ url: string, rawHtml?: string }} meta
   * @returns {object[]}
   */
  function detect(doc, meta) {
    const results   = [];
    const foundCtas = [];

    const _normalise = text => (text || '').toLowerCase().replace(/\s+/g, ' ').trim();

    // ── 1. Scan buttons and prominent links ──────────────────
    try {
      const candidates = Array.from(doc.querySelectorAll(
        'button, a[class*="btn"], a[class*="button"], a[class*="cta"], [role="button"]'
      ));

      candidates.forEach(el => {
        const text = _normalise(el.textContent);
        if (!text || text.length > 80) return;
        const matched = CTA_KEYWORDS.find(kw => text.includes(kw));
        if (matched) {
          foundCtas.push({ text: el.textContent.trim().slice(0, 60), keyword: matched });
        }
      });
    } catch (_) {}

    // ── 2. Scan raw <a> tags with strong action text ─────────
    try {
      doc.querySelectorAll('a[href]').forEach(el => {
        const text = _normalise(el.textContent);
        if (!text || text.length > 60) return;
        const matched = CTA_KEYWORDS.find(kw => text.includes(kw));
        if (matched && !foundCtas.some(c => c.text.toLowerCase() === text)) {
          foundCtas.push({ text: el.textContent.trim().slice(0, 60), keyword: matched });
        }
      });
    } catch (_) {}

    // ── 3. Evaluate findings ─────────────────────────────────
    if (foundCtas.length === 0) {
      results.push({
        type:       'no-cta-detected',
        category:   'Conversion',
        severity:   'high',
        confidence: 0.75,
        message:    'No clear call-to-action buttons or links detected. Pages without CTAs typically have low conversion rates.',
        metadata:   { ctasFound: 0 }
      });
    } else if (foundCtas.length > 8) {
      results.push({
        type:       'too-many-ctas',
        category:   'Conversion',
        severity:   'medium',
        confidence: 0.7,
        message:    `${foundCtas.length} CTAs detected. Too many competing CTAs can cause decision paralysis and reduce conversions.`,
        metadata:   { ctasFound: foundCtas.length, ctas: foundCtas.slice(0, 8) }
      });
    }
    // else: healthy CTA presence — no issue raised

    return results;
  }

  // ── Export ─────────────────────────────────────────────────
  if (typeof window !== 'undefined') {
    window.Detectors = window.Detectors || {};
    window.Detectors.CtaDetector = { detect };
  }

})();
