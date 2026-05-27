/**
 * Lead Excavator — Compliment Compatibility & Scoring
 * utils/outreach/compliments/complimentCompatibility.js
 *
 * Pure logic layer. No DOM. No storage.
 *
 * Responsibilities:
 *   1. Score detected signals (confidence × category weight × niche fit)
 *   2. Resolve incompatibilities (mutually-exclusive signals)
 *   3. Suppress signals that contradict known issues (don't compliment what's broken)
 *   4. Cap the number of compliments per message (max 2)
 *
 * Used by complimentBuilder.js — never called directly by templateEngine.
 *
 * Registered at: window.Outreach.ComplimentCompatibility
 */

'use strict';

(function () {

  // ── Category weight — slight bias toward higher-leverage compliments ──
  const CATEGORY_WEIGHT = {
    trust:     1.15, // testimonials / reviews land strongest
    branding:  1.10,
    structure: 1.05,
    visual:    1.00,
    ux:        1.00,
  };

  // ── Niche relevance bumps ─────────────────────────────────────
  // Slight positive bias when signal is especially valuable for niche.
  const NICHE_BUMPS = {
    ecommerce:  { reviews_present: 0.10, trust_badges: 0.08, professional_imagery: 0.05 },
    saas:       { case_studies_or_portfolio: 0.10, clear_offer_presentation: 0.08 },
    agency:     { case_studies_or_portfolio: 0.12, modern_branding: 0.05 },
    freelance:  { case_studies_or_portfolio: 0.10, polished_layout: 0.05 },
    creative:   { professional_imagery: 0.10, premium_typography: 0.08 },
    local:      { contact_accessibility: 0.10, booking_system: 0.10, reviews_present: 0.08 },
    consulting: { case_studies_or_portfolio: 0.08, testimonials_present: 0.06 },
  };

  // ── Mutually-exclusive / overlapping signals ──────────────────
  // If both are present, only the higher-scoring one is kept.
  // Format: [signalA, signalB] — symmetric.
  const INCOMPATIBLE_PAIRS = [
    ['testimonials_present',     'reviews_present'],            // same trust angle
    ['clean_layout',             'polished_layout'],            // overlap in visual praise
    ['polished_layout',          'modern_branding'],            // both lift overall look
    ['well_sectioned_content',   'strong_visual_hierarchy'],    // both about structure flow
  ];

  // ── Suppress map: contradicting issue → signals to drop ──────
  // If an issue with the given key is selected/detected, suppress these signals.
  // Don't compliment a thing the user is also being told is broken.
  const SUPPRESS_BY_ISSUE = {
    // visual / design issues
    'design_outdated':      ['modern_branding', 'polished_layout', 'premium_typography', 'clean_layout'],
    'poor_visuals':         ['professional_imagery', 'polished_layout'],
    'cluttered_layout':     ['clean_layout', 'well_sectioned_content', 'strong_visual_hierarchy'],
    'no_visual_hierarchy':  ['strong_visual_hierarchy', 'clear_offer_presentation'],

    // CTA / structure
    'no_cta':               ['clear_cta_structure'],
    'weak_cta':             ['clear_cta_structure'],
    'unclear_offer':        ['clear_offer_presentation'],
    'confusing_navigation': ['organized_navigation'],

    // mobile
    'not_mobile_friendly':  ['mobile_friendly'],
    'mobile_broken':        ['mobile_friendly'],

    // trust
    'no_testimonials':      ['testimonials_present'],
    'no_reviews':           ['reviews_present', 'testimonials_present'],
    'no_trust_signals':     ['trust_badges', 'testimonials_present', 'reviews_present'],
    'no_social_proof':      ['testimonials_present', 'reviews_present', 'case_studies_or_portfolio'],
    'no_case_studies':      ['case_studies_or_portfolio'],

    // contact / booking
    'hard_to_contact':      ['contact_accessibility'],
    'no_booking':           ['booking_system'],

    // branding
    'inconsistent_branding': ['consistent_colors', 'modern_branding'],
  };

  // Hard cap on how many compliments can appear in a single message
  const MAX_COMPLIMENTS = 2;

  /**
   * Score a single signal in context.
   * Higher = better candidate for selection.
   *
   * @param {object} signalDef — from ComplimentSignals.map
   * @param {string} niche
   * @returns {number}
   */
  function scoreSignal(signalDef, niche) {
    if (!signalDef) return 0;

    const base    = signalDef.confidence || 0.5;
    const catMult = CATEGORY_WEIGHT[signalDef.category] || 1;
    const nicheBump = (NICHE_BUMPS[niche] && NICHE_BUMPS[niche][signalDef.id]) || 0;

    return (base * catMult) + nicheBump;
  }

  /**
   * Filter out signals that contradict detected/selected issues.
   * If a signal is in the suppress list for any present issue, it's removed.
   *
   * @param {string[]} signalIds
   * @param {string[]} issueIds   — manualIssues or detector type keys
   * @returns {string[]}
   */
  function suppressContradictory(signalIds, issueIds) {
    if (!issueIds || issueIds.length === 0) return signalIds;

    const suppressed = new Set();
    issueIds.forEach(issue => {
      const drops = SUPPRESS_BY_ISSUE[issue];
      if (drops) drops.forEach(id => suppressed.add(id));
    });

    if (suppressed.size === 0) return signalIds;
    return signalIds.filter(id => !suppressed.has(id));
  }

  /**
   * Resolve mutual-exclusion conflicts in a scored list.
   * For each conflicting pair, drop the lower-scored signal.
   *
   * @param {Array<{id: string, score: number}>} scored — sorted desc by score
   * @returns {Array<{id: string, score: number}>}
   */
  function resolveConflicts(scored) {
    const keptIds = new Set(scored.map(s => s.id));

    for (const [a, b] of INCOMPATIBLE_PAIRS) {
      if (keptIds.has(a) && keptIds.has(b)) {
        const sa = scored.find(s => s.id === a);
        const sb = scored.find(s => s.id === b);
        // Drop the lower-scored one
        if (sa.score >= sb.score) keptIds.delete(b);
        else                       keptIds.delete(a);
      }
    }

    return scored.filter(s => keptIds.has(s.id));
  }

  /**
   * Full selection pipeline.
   * Takes raw detected signal ids → returns ranked, conflict-resolved,
   * issue-suppressed, capped list of signal ids.
   *
   * @param {string[]} detectedSignalIds
   * @param {object}   ctx
   *   @param {string}   [ctx.niche='']
   *   @param {string[]} [ctx.issueIds=[]]   — issues active in message
   *   @param {number}   [ctx.max=MAX_COMPLIMENTS]
   * @returns {Array<{id: string, score: number}>}
   */
  function selectCompliments(detectedSignalIds, ctx) {
    const signalsLib = window.Outreach?.ComplimentSignals;
    if (!signalsLib || !detectedSignalIds || detectedSignalIds.length === 0) {
      return [];
    }

    const { niche = '', issueIds = [], max = MAX_COMPLIMENTS } = ctx || {};

    // 1. Suppress contradictory signals
    const surviving = suppressContradictory(detectedSignalIds, issueIds);
    if (surviving.length === 0) return [];

    // 2. Score each
    const scored = surviving
      .map(id => ({ id, def: signalsLib.get(id) }))
      .filter(x => x.def)
      .map(x => ({ id: x.id, score: scoreSignal(x.def, niche) }))
      .sort((a, b) => b.score - a.score);

    // 3. Resolve mutual-exclusion conflicts
    const deconflicted = resolveConflicts(scored);

    // 4. Cap to MAX_COMPLIMENTS
    return deconflicted.slice(0, max);
  }

  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.ComplimentCompatibility = {
      scoreSignal,
      suppressContradictory,
      resolveConflicts,
      selectCompliments,
      // Expose for tuning / tests
      CATEGORY_WEIGHT,
      INCOMPATIBLE_PAIRS,
      SUPPRESS_BY_ISSUE,
      MAX_COMPLIMENTS,
    };
  }

})();
