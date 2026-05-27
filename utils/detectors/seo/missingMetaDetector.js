/**
 * Lead Excavator — SEO Detector: Missing Meta Tags
 * utils/detectors/seo/missingMetaDetector.js
 *
 * Detects absence or poor quality of critical SEO meta tags:
 * <meta name="description">, <title>, canonical link, og:title / og:description.
 */

'use strict';

(function () {

  /**
   * @param {Document} doc
   * @param {{ url: string, rawHtml?: string }} meta
   * @returns {object[]} array of detector results (0–N per run)
   */
  function detect(doc, meta) {
    const results = [];

    // ── 1. Meta description ──────────────────────────────────
    const descEl    = doc.querySelector('meta[name="description"]');
    const descContent = (descEl?.getAttribute('content') || '').trim();

    if (!descEl || !descContent) {
      results.push({
        type:       'missing-meta-description',
        category:   'SEO',
        severity:   'high',
        confidence: 1.0,
        message:    'No <meta name="description"> found. Search engines use this as the page snippet.',
        metadata:   { found: false }
      });
    } else if (descContent.length < 50) {
      results.push({
        type:       'short-meta-description',
        category:   'SEO',
        severity:   'medium',
        confidence: 0.9,
        message:    `Meta description is very short (${descContent.length} chars). Aim for 120–160 characters.`,
        metadata:   { length: descContent.length, content: descContent }
      });
    } else if (descContent.length > 160) {
      results.push({
        type:       'long-meta-description',
        category:   'SEO',
        severity:   'low',
        confidence: 0.85,
        message:    `Meta description is too long (${descContent.length} chars). Google truncates past ~160 characters.`,
        metadata:   { length: descContent.length }
      });
    }

    // ── 2. Page title ────────────────────────────────────────
    const titleEl   = doc.querySelector('title');
    const titleText = (titleEl?.textContent || '').trim();

    if (!titleText) {
      results.push({
        type:       'missing-title',
        category:   'SEO',
        severity:   'high',
        confidence: 1.0,
        message:    'No <title> tag found. This is a critical SEO and accessibility issue.',
        metadata:   { found: false }
      });
    } else if (titleText.length < 10) {
      results.push({
        type:       'short-title',
        category:   'SEO',
        severity:   'medium',
        confidence: 0.9,
        message:    `Page title is very short ("${titleText}"). Aim for 40–60 characters.`,
        metadata:   { length: titleText.length, title: titleText }
      });
    } else if (titleText.length > 70) {
      results.push({
        type:       'long-title',
        category:   'SEO',
        severity:   'low',
        confidence: 0.85,
        message:    `Page title is too long (${titleText.length} chars). Google truncates past ~60 characters.`,
        metadata:   { length: titleText.length }
      });
    }

    // ── 3. Canonical link ────────────────────────────────────
    const canonical = doc.querySelector('link[rel="canonical"]');
    if (!canonical || !canonical.getAttribute('href')) {
      results.push({
        type:       'missing-canonical',
        category:   'SEO',
        severity:   'medium',
        confidence: 0.9,
        message:    'No <link rel="canonical"> found. This can cause duplicate-content issues.',
        metadata:   { found: false }
      });
    }

    // ── 4. Open Graph title / description ───────────────────
    const ogTitle = doc.querySelector('meta[property="og:title"]');
    const ogDesc  = doc.querySelector('meta[property="og:description"]');

    if (!ogTitle || !ogTitle.getAttribute('content')) {
      results.push({
        type:       'missing-og-title',
        category:   'SEO',
        severity:   'low',
        confidence: 0.85,
        message:    'No og:title meta tag. Social shares will not have a custom title.',
        metadata:   { found: false }
      });
    }

    if (!ogDesc || !ogDesc.getAttribute('content')) {
      results.push({
        type:       'missing-og-description',
        category:   'SEO',
        severity:   'low',
        confidence: 0.85,
        message:    'No og:description meta tag. Social link previews will be blank.',
        metadata:   { found: false }
      });
    }

    return results;
  }

  // ── Export ─────────────────────────────────────────────────
  if (typeof window !== 'undefined') {
    window.Detectors = window.Detectors || {};
    window.Detectors.MissingMetaDetector = { detect };
  }

})();
