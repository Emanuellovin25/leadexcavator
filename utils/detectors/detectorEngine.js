/**
 * Lead Excavator — Detector Engine (Orchestrator)
 * utils/detectors/detectorEngine.js
 *
 * Runs all registered website detectors against a document.
 * Each detector is isolated: a thrown exception in one detector
 * never crashes the others.
 *
 * Usage:
 *   const issues = window.DetectorEngine.run(document, {
 *     url:         location.href,
 *     rawHtml:     rawHtmlString,   // optional
 *     socialLinks: extractedLinks,  // optional — from LeadExtractor results
 *   });
 *
 * Returns:
 *   Array of detector result objects:
 *   {
 *     type:       string,   // unique slug
 *     category:   string,   // SEO | UX | Conversion | Trust | Performance | Social | Technical
 *     severity:   string,   // high | medium | low | info
 *     confidence: number,   // 0.0 – 1.0
 *     message:    string,
 *     metadata:   object
 *   }
 */

'use strict';

(function () {

  // ── Valid categories & severities (for validation) ────────
  const VALID_CATEGORIES = new Set([
    'SEO', 'UX', 'Conversion', 'Trust', 'Performance', 'Social', 'Technical'
  ]);
  const VALID_SEVERITIES  = new Set(['high', 'medium', 'low', 'info']);

  // ── Registry ───────────────────────────────────────────────
  // Populated by calling DetectorEngine.register() — or auto-registered
  // from the window.Detectors namespace after all scripts load.
  const _registry = [];

  /**
   * Register a detector manually.
   * @param {{ detect: Function, name?: string }} detector
   */
  function register(detector) {
    if (typeof detector?.detect !== 'function') {
      console.warn('[DetectorEngine] Skipping invalid detector — missing detect() function:', detector);
      return;
    }
    _registry.push(detector);
  }

  /**
   * Auto-register all detectors found on window.Detectors namespace.
   * Called automatically before the first run() if the registry is empty.
   */
  function _autoRegister() {
    if (typeof window === 'undefined' || !window.Detectors) return;
    Object.entries(window.Detectors).forEach(([name, detector]) => {
      if (typeof detector?.detect === 'function' && !_registry.includes(detector)) {
        detector._name = name;
        _registry.push(detector);
      }
    });
  }

  /**
   * Validate a single detector result object.
   * Returns a normalised result or null if the shape is invalid.
   */
  function _validate(result, detectorName) {
    if (!result || typeof result !== 'object') return null;

    const out = {
      type:       typeof result.type     === 'string' ? result.type     : 'unknown',
      category:   VALID_CATEGORIES.has(result.category) ? result.category : 'Technical',
      severity:   VALID_SEVERITIES.has(result.severity)  ? result.severity  : 'info',
      confidence: typeof result.confidence === 'number'
        ? Math.max(0, Math.min(1, result.confidence))
        : 0.5,
      message:    typeof result.message  === 'string' ? result.message  : '',
      metadata:   result.metadata && typeof result.metadata === 'object'
        ? result.metadata
        : {},
      _detector:  detectorName || 'unknown',
    };

    if (!out.type || !out.message) return null;
    return out;
  }

  /**
   * Run all registered detectors against the given document.
   *
   * @param {Document} doc          — DOM document (live or parsed)
   * @param {{ url?: string, rawHtml?: string, socialLinks?: object[] }} meta
   * @returns {object[]}            — flat array of validated detector results
   */
  function run(doc, meta = {}) {
    if (!doc) {
      console.warn('[DetectorEngine] run() called without a document');
      return [];
    }

    // Auto-register on first run
    if (_registry.length === 0) _autoRegister();

    if (_registry.length === 0) {
      console.warn('[DetectorEngine] No detectors registered. Load detector scripts before calling run().');
      return [];
    }

    const allResults = [];

    for (const detector of _registry) {
      const name = detector._name || detector.name || 'anonymous';
      try {
        const raw = detector.detect(doc, meta);
        if (!Array.isArray(raw)) {
          console.warn(`[DetectorEngine] Detector "${name}" did not return an array.`);
          continue;
        }
        raw.forEach(result => {
          const validated = _validate(result, name);
          if (validated) allResults.push(validated);
        });
      } catch (err) {
        // Isolate: one failing detector must not block others
        console.error(`[DetectorEngine] Detector "${name}" threw an error:`, err);
      }
    }

    return allResults;
  }

  /**
   * Helper: group results by category.
   * @param {object[]} results  — output of run()
   * @returns {Object<string, object[]>}
   */
  function groupByCategory(results) {
    const groups = {};
    results.forEach(r => {
      if (!groups[r.category]) groups[r.category] = [];
      groups[r.category].push(r);
    });
    return groups;
  }

  /**
   * Helper: returns a summary score (0–100) weighted by severity.
   * High severity issues deduct more points.
   * @param {object[]} results
   * @returns {{ score: number, high: number, medium: number, low: number }}
   */
  function scoreSummary(results) {
    const WEIGHTS = { high: 15, medium: 7, low: 3, info: 0 };
    let deduction = 0;
    let high = 0, medium = 0, low = 0;

    results.forEach(r => {
      const w = WEIGHTS[r.severity] || 0;
      deduction += w * r.confidence;
      if (r.severity === 'high')   high++;
      if (r.severity === 'medium') medium++;
      if (r.severity === 'low')    low++;
    });

    const score = Math.max(0, Math.round(100 - deduction));
    return { score, high, medium, low };
  }

  // ── Expose ─────────────────────────────────────────────────
  if (typeof window !== 'undefined') {
    window.DetectorEngine = {
      register,
      run,
      groupByCategory,
      scoreSummary,
      // Internal: exposed for testing
      _registry,
      _autoRegister,
    };
  }

})();
