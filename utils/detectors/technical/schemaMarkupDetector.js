/**
 * Lead Excavator — Technical Detector: Schema Markup
 * utils/detectors/technical/schemaMarkupDetector.js
 *
 * Checks for the presence and quality of structured data (JSON-LD, Microdata):
 * - Missing JSON-LD entirely
 * - Missing key schema types for the detected page context
 * - Malformed JSON-LD (parse errors)
 */

'use strict';

(function () {

  // Schema types considered valuable for most business sites
  const VALUABLE_TYPES = new Set([
    'Organization', 'LocalBusiness', 'WebSite', 'WebPage',
    'Product', 'Service', 'FAQPage', 'Article', 'BlogPosting',
    'BreadcrumbList', 'Person', 'Event', 'Review', 'AggregateRating'
  ]);

  /**
   * @param {Document} doc
   * @param {{ url: string, rawHtml?: string }} meta
   * @returns {object[]}
   */
  function detect(doc, meta) {
    const results    = [];
    const jsonLdEls  = [];

    try {
      doc.querySelectorAll('script[type="application/ld+json"]').forEach(el => {
        jsonLdEls.push(el);
      });
    } catch (_) {}

    // ── 1. No JSON-LD at all ─────────────────────────────────
    if (jsonLdEls.length === 0) {
      // Check for Microdata as a fallback
      let hasMicrodata = false;
      try {
        hasMicrodata = doc.querySelector('[itemtype]') !== null;
      } catch (_) {}

      if (!hasMicrodata) {
        results.push({
          type:       'no-structured-data',
          category:   'Technical',
          severity:   'medium',
          confidence: 1.0,
          message:    'No structured data (JSON-LD or Microdata) found. Structured data enables rich results in Google and improves SEO visibility.',
          metadata:   { jsonLdCount: 0, hasMicrodata: false }
        });
        return results;
      }

      // Has Microdata but not JSON-LD — softer warning
      results.push({
        type:       'no-json-ld',
        category:   'Technical',
        severity:   'low',
        confidence: 0.8,
        message:    'Microdata found but no JSON-LD. Google recommends JSON-LD as the preferred structured data format.',
        metadata:   { jsonLdCount: 0, hasMicrodata: true }
      });
      return results;
    }

    // ── 2. Parse JSON-LD blocks and collect schema types ────
    const parsedTypes  = new Set();
    let   parseErrors  = 0;

    jsonLdEls.forEach(el => {
      const raw = (el.textContent || '').trim();
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        const nodes  = Array.isArray(parsed) ? parsed : [parsed];
        nodes.forEach(node => {
          // Walk @graph if present
          const items = node['@graph'] ? [...nodes, ...node['@graph']] : nodes;
          items.forEach(item => {
            const t = item?.['@type'];
            if (!t) return;
            (Array.isArray(t) ? t : [t]).forEach(type => {
              if (typeof type === 'string') parsedTypes.add(type);
            });
          });
        });
      } catch (_) {
        parseErrors++;
      }
    });

    // ── 3. Malformed JSON-LD blocks ──────────────────────────
    if (parseErrors > 0) {
      results.push({
        type:       'malformed-json-ld',
        category:   'Technical',
        severity:   'high',
        confidence: 1.0,
        message:    `${parseErrors} JSON-LD block${parseErrors !== 1 ? 's' : ''} could not be parsed. Invalid JSON-LD is silently ignored by Google.`,
        metadata:   { parseErrors, jsonLdCount: jsonLdEls.length }
      });
    }

    // ── 4. No recognisable schema types ─────────────────────
    const hasValuableType = [...parsedTypes].some(t => VALUABLE_TYPES.has(t));
    if (!hasValuableType && parsedTypes.size > 0) {
      results.push({
        type:       'unrecognised-schema-types',
        category:   'Technical',
        severity:   'low',
        confidence: 0.7,
        message:    `JSON-LD present but no standard schema types found (found: ${[...parsedTypes].join(', ')}). Use types like Organization, LocalBusiness, or Product for richer results.`,
        metadata:   { foundTypes: Array.from(parsedTypes) }
      });
    }

    // ── 5. Missing WebSite / Organisation (informational) ───
    const missesOrg     = !parsedTypes.has('Organization') && !parsedTypes.has('LocalBusiness');
    const missesWebSite = !parsedTypes.has('WebSite');

    if (missesOrg && missesWebSite && parseErrors === 0 && parsedTypes.size > 0) {
      results.push({
        type:       'missing-org-schema',
        category:   'Technical',
        severity:   'low',
        confidence: 0.65,
        message:    'No Organization, LocalBusiness, or WebSite schema found. These are baseline types for business sites and improve Knowledge Panel eligibility.',
        metadata:   { foundTypes: Array.from(parsedTypes) }
      });
    }

    return results;
  }

  // ── Export ─────────────────────────────────────────────────
  if (typeof window !== 'undefined') {
    window.Detectors = window.Detectors || {};
    window.Detectors.SchemaMarkupDetector = { detect };
  }

})();
