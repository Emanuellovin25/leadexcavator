/**
 * Lead Excavator — Opportunity Scorer
 * utils/outreach/scoring/opportunityScorer.js
 *
 * Translates DetectorEngine results into a lead-qualification score.
 * Higher score → more issues on the site → better outreach opportunity.
 *
 * Usage:
 *   const result = window.Outreach.OpportunityScorer.score(detectorResults);
 *   const result = window.Outreach.OpportunityScorer.score(detectorResults, weightOverrides);
 *
 * Returns:
 *   {
 *     totalScore:       number,    // 0–100
 *     opportunityLevel: string,    // 'very_high' | 'high' | 'medium' | 'low' | 'minimal'
 *     opportunities:    object[],  // enriched issue objects (see below)
 *     reasoning:        string[],  // human-readable summary lines
 *   }
 *
 * Each opportunity object:
 *   {
 *     type:        string,   // original detector type slug
 *     category:    string,   // SEO | UX | Conversion | Trust | Performance | Social | Technical
 *     severity:    string,   // high | medium | low | info
 *     scoreImpact: number,   // raw contribution before weight/confidence
 *     confidence:  number,   // 0.0–1.0 (from detector)
 *     message:     string,   // from detector
 *     reasoning:   string,   // scoring rationale for this issue
 *     metadata:    object,   // from detector
 *   }
 */

'use strict';

(function () {

  // ── Opportunity Level Thresholds ──────────────────────────
  // Score ≥ threshold → that level.  Ordered highest-first.
  const OPPORTUNITY_LEVELS = [
    { level: 'very_high', threshold: 70, label: 'Very High Opportunity' },
    { level: 'high',      threshold: 45, label: 'High Opportunity'      },
    { level: 'medium',    threshold: 25, label: 'Medium Opportunity'    },
    { level: 'low',       threshold: 10, label: 'Low Opportunity'       },
    { level: 'minimal',   threshold: 0,  label: 'Minimal Opportunity'   },
  ];

  // ── Default Category Weights ──────────────────────────────
  // Multiplier applied to every issue in that category.
  // Values are relative — 1.0 = neutral, >1.0 = amplify, <1.0 = dampen.
  const DEFAULT_CATEGORY_WEIGHTS = {
    Conversion:   1.4,   // conversion gaps = direct revenue impact
    SEO:          1.2,   // SEO issues = organic traffic value
    Trust:        1.2,   // trust signals affect close rates
    Performance:  1.0,
    UX:           1.0,
    Social:       0.8,   // social presence is lower-urgency
    Technical:    0.9,
  };

  // ── Per-Issue Scoring Rules ───────────────────────────────
  // Key: detector result type (string slug from detectors).
  // scoreImpact: base points this issue contributes (before weight/confidence).
  // reasoning: template string explaining why this score was assigned.
  //   Use {{confidence}} and {{category}} as tokens if useful.
  const SCORING_RULES = {

    // ── Conversion ─────────────────────────────────────────
    'no-cta-detected': {
      scoreImpact: 30,
      reasoning: 'No CTAs detected — the site is not designed to convert visitors into leads or customers.',
    },
    'too-many-ctas': {
      scoreImpact: 14,
      reasoning: 'Too many competing CTAs dilute attention and reduce conversion rate.',
    },

    // ── SEO ────────────────────────────────────────────────
    'missing-meta-description': {
      scoreImpact: 18,
      reasoning: 'Missing meta description hurts search snippet quality and click-through rate.',
    },
    'short-meta-description': {
      scoreImpact: 10,
      reasoning: 'Short meta description is a quick win for improved search visibility.',
    },
    'long-meta-description': {
      scoreImpact: 5,
      reasoning: 'Overly long meta description gets truncated in search results.',
    },
    'missing-title': {
      scoreImpact: 20,
      reasoning: 'Missing page title is a critical SEO failure and an immediate fix opportunity.',
    },
    'short-title': {
      scoreImpact: 10,
      reasoning: 'Short page title limits keyword relevance and search snippet quality.',
    },
    'long-title': {
      scoreImpact: 4,
      reasoning: 'Long title gets cut off in search results, reducing click-through.',
    },
    'missing-canonical': {
      scoreImpact: 9,
      reasoning: 'Missing canonical tag risks duplicate-content penalties in search rankings.',
    },
    'missing-og-title': {
      scoreImpact: 5,
      reasoning: 'Missing OG title causes poor social sharing previews.',
    },
    'missing-og-description': {
      scoreImpact: 5,
      reasoning: 'Missing OG description leaves social link previews blank.',
    },

    // ── Trust ──────────────────────────────────────────────
    'http-not-https': {
      scoreImpact: 25,
      reasoning: 'Site is not served over HTTPS — browsers flag it as insecure, killing trust.',
    },
    'mixed-content': {
      scoreImpact: 14,
      reasoning: 'Mixed HTTP/HTTPS content triggers browser security warnings.',
    },

    // ── Performance ────────────────────────────────────────
    'render-blocking-scripts': {
      scoreImpact: 18,
      reasoning: 'Render-blocking scripts delay page load and hurt Core Web Vitals.',
    },
    'excessive-scripts': {
      scoreImpact: 11,
      reasoning: 'Too many external scripts slow Time-to-Interactive.',
    },
    'images-missing-lazy-load': {
      scoreImpact: 8,
      reasoning: 'Non-lazy images increase initial page weight and load time.',
    },
    'google-fonts-no-display-swap': {
      scoreImpact: 5,
      reasoning: 'Fonts loaded without display=swap cause invisible text flashes.',
    },

    // ── UX ─────────────────────────────────────────────────
    'not-mobile-responsive': {
      scoreImpact: 22,
      reasoning: 'Site is not mobile-responsive — over 60% of web traffic is mobile.',
    },
    'no-viewport-meta': {
      scoreImpact: 18,
      reasoning: 'Missing viewport meta tag breaks mobile rendering entirely.',
    },

    // ── Social ─────────────────────────────────────────────
    'no-social-presence': {
      scoreImpact: 10,
      reasoning: 'No social links found — the brand has low organic shareability and reach.',
    },

    // ── Technical ──────────────────────────────────────────
    'missing-schema-markup': {
      scoreImpact: 8,
      reasoning: 'No structured data found — missed opportunity for rich search results.',
    },
  };

  // ── Conflicting issue pairs ───────────────────────────────
  // When both issues in a pair are detected, the lower-impact one is dropped.
  // Prevents logically contradictory issues from both contributing to the score.
  const CONFLICT_PAIRS = [
    ['no-cta-detected',          'too-many-ctas'],
    ['missing-title',            'short-title'],
    ['missing-title',            'long-title'],
    ['missing-meta-description', 'short-meta-description'],
    ['missing-meta-description', 'long-meta-description'],
  ];

  // ── Fallback rule for unknown detector types ──────────────
  const FALLBACK_RULE = {
    scoreImpact: 6,
    reasoning:   'Issue detected — may represent a service opportunity.',
  };

  // ── Severity Base Modifier ────────────────────────────────
  // Scales scoreImpact if no explicit rule is found (fallback path).
  const SEVERITY_MODIFIER = { high: 1.4, medium: 1.0, low: 0.6, info: 0.2 };

  // ─────────────────────────────────────────────────────────
  // Public API
  // ─────────────────────────────────────────────────────────

  /**
   * Score a set of detector results.
   *
   * @param {object[]} detectorResults   — output of DetectorEngine.run()
   * @param {object}   [weightOverrides] — partial category weight map to override defaults
   * @returns {{ totalScore, opportunityLevel, opportunities, reasoning }}
   */
  function score(detectorResults, weightOverrides) {
    if (!Array.isArray(detectorResults) || detectorResults.length === 0) {
      return _emptyResult();
    }

    // Merge category weights
    const categoryWeights = _mergeWeights(weightOverrides);

    // Resolve conflicts: build a set of type ids to suppress
    const suppressedTypes = new Set();
    const typeSet = new Set(detectorResults.map(r => r.type));
    for (const [typeA, typeB] of CONFLICT_PAIRS) {
      if (typeSet.has(typeA) && typeSet.has(typeB)) {
        // Keep the higher-impact rule; suppress the lower one
        const impactA = (SCORING_RULES[typeA] || FALLBACK_RULE).scoreImpact;
        const impactB = (SCORING_RULES[typeB] || FALLBACK_RULE).scoreImpact;
        suppressedTypes.add(impactA >= impactB ? typeB : typeA);
      }
    }

    const opportunities = [];
    let rawTotal = 0;

    for (const issue of detectorResults) {
      if (suppressedTypes.has(issue.type)) continue;
      const rule        = SCORING_RULES[issue.type] || null;
      const confidence  = typeof issue.confidence === 'number'
        ? Math.max(0, Math.min(1, issue.confidence))
        : 0.5;
      const catWeight   = categoryWeights[issue.category] || 1.0;

      let baseImpact;
      let reasoning;

      if (rule) {
        baseImpact = rule.scoreImpact;
        reasoning  = rule.reasoning;
      } else {
        // Unknown type: use severity modifier on the fallback base
        const sevMod   = SEVERITY_MODIFIER[issue.severity] || 1.0;
        baseImpact     = Math.round(FALLBACK_RULE.scoreImpact * sevMod);
        reasoning      = FALLBACK_RULE.reasoning;
      }

      // Effective contribution: base × category weight × confidence
      const effectiveImpact = baseImpact * catWeight * confidence;
      rawTotal += effectiveImpact;

      opportunities.push({
        type:        issue.type,
        category:    issue.category,
        severity:    issue.severity,
        scoreImpact: Math.round(effectiveImpact * 10) / 10,
        confidence,
        message:     issue.message  || '',
        reasoning,
        metadata:    issue.metadata || {},
      });
    }

    // Normalise to 0–100.  Use a soft cap so many small issues don't
    // push far past 100 — we clamp at 100 after normalisation.
    const totalScore = Math.min(100, Math.round(rawTotal));

    // Sort opportunities: highest scoreImpact first
    opportunities.sort((a, b) => b.scoreImpact - a.scoreImpact);

    const levelEntry     = _resolveLevel(totalScore);
    const reasoningLines = _buildReasoning(opportunities, totalScore, levelEntry);

    return {
      totalScore,
      opportunityLevel: levelEntry.level,
      opportunities,
      reasoning: reasoningLines,
    };
  }

  /**
   * Returns a list of all available scoring rule type keys.
   * Useful for configuration UIs.
   * @returns {string[]}
   */
  function getRuleTypes() {
    return Object.keys(SCORING_RULES);
  }

  /**
   * Returns the current default category weights.
   * @returns {object}
   */
  function getDefaultWeights() {
    return { ...DEFAULT_CATEGORY_WEIGHTS };
  }

  /**
   * Returns the opportunity level table (for display / legend).
   * @returns {object[]}
   */
  function getLevels() {
    return OPPORTUNITY_LEVELS.map(l => ({ ...l }));
  }

  // ── Private helpers ───────────────────────────────────────

  function _emptyResult() {
    return {
      totalScore:       0,
      opportunityLevel: 'minimal',
      opportunities:    [],
      reasoning:        ['No issues detected — this site appears well-optimised.'],
    };
  }

  function _mergeWeights(overrides) {
    if (!overrides || typeof overrides !== 'object') {
      return { ...DEFAULT_CATEGORY_WEIGHTS };
    }
    const merged = { ...DEFAULT_CATEGORY_WEIGHTS };
    for (const [cat, val] of Object.entries(overrides)) {
      if (typeof val === 'number' && val > 0) {
        merged[cat] = val;
      }
    }
    return merged;
  }

  function _resolveLevel(totalScore) {
    for (const entry of OPPORTUNITY_LEVELS) {
      if (totalScore >= entry.threshold) return entry;
    }
    return OPPORTUNITY_LEVELS[OPPORTUNITY_LEVELS.length - 1];
  }

  function _buildReasoning(opportunities, totalScore, levelEntry) {
    if (opportunities.length === 0) {
      return ['No actionable issues detected.'];
    }

    const lines = [];
    lines.push(`Opportunity score: ${totalScore}/100 — ${levelEntry.label}.`);

    // Highlight top issues (up to 3)
    const top = opportunities.slice(0, 3);
    top.forEach(op => {
      lines.push(`[${op.category}] ${op.reasoning}`);
    });

    // Category distribution summary
    const categories = {};
    opportunities.forEach(op => {
      categories[op.category] = (categories[op.category] || 0) + 1;
    });
    const catSummary = Object.entries(categories)
      .sort((a, b) => b[1] - a[1])
      .map(([cat, count]) => `${count} ${cat}`)
      .join(', ');
    lines.push(`Issues by category: ${catSummary}.`);

    return lines;
  }

  // ── Expose ────────────────────────────────────────────────
  if (typeof window !== 'undefined') {
    window.Outreach              = window.Outreach || {};
    window.Outreach.OpportunityScorer = {
      score,
      getRuleTypes,
      getDefaultWeights,
      getLevels,
      // Exposed for advanced usage / testing
      _SCORING_RULES:    SCORING_RULES,
      _DEFAULT_WEIGHTS:  DEFAULT_CATEGORY_WEIGHTS,
      _LEVELS:           OPPORTUNITY_LEVELS,
    };
  }

})();
