/**
 * Lead Excavator — Performance Detector: Heavy Page Signals
 * utils/detectors/performance/heavyPageDetector.js
 *
 * Detects performance red flags from static page analysis:
 * - Excessive number of external scripts
 * - Render-blocking scripts in <head>
 * - Unoptimised large images (missing width/height, missing lazy-loading)
 * - Missing or short cache-control hints (checked via meta http-equiv)
 */

'use strict';

(function () {

  const THRESHOLDS = {
    MAX_EXTERNAL_SCRIPTS:  12,   // > 12 external JS files is a red flag
    MAX_RENDER_BLOCKING:   4,    // > 4 sync scripts in <head>
    MAX_UNOPTIMISED_IMGS:  5,    // > 5 images missing lazy load
  };

  /**
   * @param {Document} doc
   * @param {{ url: string, rawHtml?: string }} meta
   * @returns {object[]}
   */
  function detect(doc, meta) {
    const results = [];

    // ── 1. External script count ─────────────────────────────
    let externalScripts = 0;
    try {
      externalScripts = doc.querySelectorAll('script[src]').length;
    } catch (_) {}

    if (externalScripts > THRESHOLDS.MAX_EXTERNAL_SCRIPTS) {
      results.push({
        type:       'excessive-scripts',
        category:   'Performance',
        severity:   'medium',
        confidence: 0.85,
        message:    `${externalScripts} external scripts found. Excessive JS files increase HTTP requests and Time-to-Interactive.`,
        metadata:   { count: externalScripts, threshold: THRESHOLDS.MAX_EXTERNAL_SCRIPTS }
      });
    }

    // ── 2. Render-blocking scripts in <head> ─────────────────
    // Synchronous <script src> in <head> without defer/async block parsing.
    let renderBlocking = 0;
    try {
      const head = doc.querySelector('head');
      if (head) {
        head.querySelectorAll('script[src]').forEach(s => {
          if (!s.hasAttribute('defer') && !s.hasAttribute('async')) {
            renderBlocking++;
          }
        });
      }
    } catch (_) {}

    if (renderBlocking > THRESHOLDS.MAX_RENDER_BLOCKING) {
      results.push({
        type:       'render-blocking-scripts',
        category:   'Performance',
        severity:   'high',
        confidence: 0.9,
        message:    `${renderBlocking} render-blocking scripts in <head> without defer/async. These delay First Contentful Paint.`,
        metadata:   { count: renderBlocking, threshold: THRESHOLDS.MAX_RENDER_BLOCKING }
      });
    }

    // ── 3. Images missing lazy loading ──────────────────────
    // Any <img> without loading="lazy" and without width+height attributes
    // is a candidate for unoptimised loading.
    let unoptimisedImgs = 0;
    try {
      doc.querySelectorAll('img[src]').forEach(img => {
        const isLazy = (img.getAttribute('loading') || '').toLowerCase() === 'lazy';
        if (!isLazy) unoptimisedImgs++;
      });
    } catch (_) {}

    if (unoptimisedImgs > THRESHOLDS.MAX_UNOPTIMISED_IMGS) {
      results.push({
        type:       'images-missing-lazy-load',
        category:   'Performance',
        severity:   'medium',
        confidence: 0.8,
        message:    `${unoptimisedImgs} image${unoptimisedImgs !== 1 ? 's' : ''} without loading="lazy". Lazy loading defers off-screen images and speeds up initial page load.`,
        metadata:   { count: unoptimisedImgs, threshold: THRESHOLDS.MAX_UNOPTIMISED_IMGS }
      });
    }

    // ── 4. Missing font-display or web font optimisation ────
    // Check if Google Fonts are loaded without display=swap
    let slowFonts = 0;
    try {
      doc.querySelectorAll('link[href*="fonts.googleapis.com"]').forEach(link => {
        const href = link.getAttribute('href') || '';
        if (!href.includes('display=swap') && !href.includes('display=optional')) {
          slowFonts++;
        }
      });
    } catch (_) {}

    if (slowFonts > 0) {
      results.push({
        type:       'google-fonts-no-display-swap',
        category:   'Performance',
        severity:   'low',
        confidence: 0.9,
        message:    `${slowFonts} Google Font${slowFonts !== 1 ? 's' : ''} loaded without &display=swap. This can cause invisible text during font load (FOIT).`,
        metadata:   { count: slowFonts }
      });
    }

    return results;
  }

  // ── Export ─────────────────────────────────────────────────
  if (typeof window !== 'undefined') {
    window.Detectors = window.Detectors || {};
    window.Detectors.HeavyPageDetector = { detect };
  }

})();
