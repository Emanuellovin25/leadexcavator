/**
 * Lead Excavator — UX Detector: Mobile Responsiveness
 * utils/detectors/ux/mobileResponsiveDetector.js
 *
 * Checks for signals that indicate a page may not be mobile-friendly:
 * - Missing or misconfigured viewport meta tag
 * - Fixed-width containers wider than 600px
 * - Absence of responsive CSS breakpoint hints
 */

'use strict';

(function () {

  /**
   * @param {Document} doc
   * @param {{ url: string, rawHtml?: string }} meta
   * @returns {object[]}
   */
  function detect(doc, meta) {
    const results = [];

    // ── 1. Viewport meta tag ─────────────────────────────────
    const viewport = doc.querySelector('meta[name="viewport"]');
    const viewportContent = (viewport?.getAttribute('content') || '').trim();

    if (!viewport || !viewportContent) {
      results.push({
        type:       'missing-viewport',
        category:   'UX',
        severity:   'high',
        confidence: 1.0,
        message:    'No <meta name="viewport"> found. Mobile browsers will render a zoomed-out desktop view.',
        metadata:   { found: false }
      });
      // No viewport means the rest of mobile checks are moot — return early
      return results;
    }

    // Viewport present but missing width=device-width
    if (!/width\s*=\s*device-width/i.test(viewportContent)) {
      results.push({
        type:       'misconfigured-viewport',
        category:   'UX',
        severity:   'high',
        confidence: 0.95,
        message:    `Viewport meta is present but missing "width=device-width". Current value: "${viewportContent}"`,
        metadata:   { viewportContent }
      });
    }

    // ── 2. Fixed-width containers ────────────────────────────
    // Look for inline styles with fixed pixel widths > 600px.
    // This is a heuristic — inline styles are a strong signal.
    const FIXED_WIDTH_RE = /\bwidth\s*:\s*(\d+)px/i;
    let fixedCount = 0;
    const WIDE_THRESHOLD = 600;

    try {
      doc.querySelectorAll('[style]').forEach(el => {
        const style = el.getAttribute('style') || '';
        const m     = FIXED_WIDTH_RE.exec(style);
        if (m && parseInt(m[1], 10) > WIDE_THRESHOLD) fixedCount++;
      });
    } catch (_) {}

    if (fixedCount > 0) {
      results.push({
        type:       'fixed-width-containers',
        category:   'UX',
        severity:   'medium',
        confidence: 0.75,
        message:    `Found ${fixedCount} element${fixedCount !== 1 ? 's' : ''} with fixed pixel width > ${WIDE_THRESHOLD}px. May break on small screens.`,
        metadata:   { fixedCount, threshold: WIDE_THRESHOLD }
      });
    }

    // ── 3. No responsive CSS hints in <style> or link ────────
    // Check inline <style> for @media queries as a positive signal.
    // If rawHtml is available, check that too — many sites use external CSS.
    let hasMediaQuery = false;

    try {
      doc.querySelectorAll('style').forEach(s => {
        if (/@media\s/i.test(s.textContent)) hasMediaQuery = true;
      });
    } catch (_) {}

    if (!hasMediaQuery && meta?.rawHtml) {
      hasMediaQuery = /@media\s/i.test(meta.rawHtml);
    }

    // Only flag as missing if we also have no responsive CSS framework hint
    const hasTailwind  = !!doc.querySelector('link[href*="tailwind"]');
    const hasBootstrap = !!doc.querySelector('link[href*="bootstrap"]');
    const hasBulma     = !!doc.querySelector('link[href*="bulma"]');
    const hasFramework = hasTailwind || hasBootstrap || hasBulma;

    if (!hasMediaQuery && !hasFramework) {
      results.push({
        type:       'no-responsive-css',
        category:   'UX',
        severity:   'medium',
        confidence: 0.65,
        message:    'No @media queries detected in inline styles and no responsive CSS framework found. Site may not adapt to screen sizes.',
        metadata:   { hasMediaQuery, hasFramework }
      });
    }

    return results;
  }

  // ── Export ─────────────────────────────────────────────────
  if (typeof window !== 'undefined') {
    window.Detectors = window.Detectors || {};
    window.Detectors.MobileResponsiveDetector = { detect };
  }

})();
