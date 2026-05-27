/**
 * Lead Excavator — Compliment Builder (Public API)
 * utils/outreach/compliments/complimentBuilder.js
 *
 * Sits between live page data and the outreach templateEngine.
 * Produces a contextual, tone-aware compliment sentence (plus optional
 * supporting line) derived from REAL detectable website signals — so the
 * generated outreach feels manually written without making unverifiable claims.
 *
 * Pipeline:
 *   1. detectSignals(pageData) → ids of observable positives
 *   2. ComplimentCompatibility.selectCompliments() → ranked, conflict-resolved
 *   3. Pick tone-matched template + optional supporting line (anti-repeat)
 *   4. Return { text, signalIds, supportingLine, dominantCategory }
 *
 * Used by TemplateEngine when context.pageSignals or context.detectedSignals
 * is provided. Falls back to the existing static compliments pool when no
 * signal data is available — current flow stays fully intact.
 *
 * Registered at: window.Outreach.ComplimentBuilder
 */

'use strict';

(function () {

  // ── Anti-repeat session cache (template-level, not signal-level) ──
  const _recentTexts  = new Set();
  const MAX_RECENT    = 24;

  /**
   * Pick from a pool preferring entries not in the recent cache.
   * Falls back to any item if all are stale.
   *
   * @param {string[]} pool
   * @returns {string}
   */
  function _antiRepeatPick(pool) {
    if (!pool || pool.length === 0) return '';
    const fresh = pool.filter(t => !_recentTexts.has(t));
    const pick  = fresh.length > 0
      ? fresh[Math.floor(Math.random() * fresh.length)]
      : pool[Math.floor(Math.random() * pool.length)];
    _recentTexts.add(pick);
    if (_recentTexts.size > MAX_RECENT) {
      const first = _recentTexts.values().next().value;
      _recentTexts.delete(first);
    }
    return pick;
  }

  function _randomPick(arr) {
    if (!arr || arr.length === 0) return null;
    return arr[Math.floor(Math.random() * arr.length)];
  }

  // ────────────────────────────────────────────────────────────────
  // 1. DETECTION
  //    Inspect a normalised pageData object and return signal ids
  //    that are confidently observable. Each detector is conservative —
  //    when in doubt, we do NOT emit a signal (avoids fake personalisation).
  //
  //    Expected pageData shape (all fields optional — missing = skip):
  //    {
  //      hasViewportMeta:        boolean,
  //      hasCustomFont:          boolean,
  //      headingLevels:          number,
  //      navLinkCount:           number,
  //      sectionCount:           number,
  //      heroHasHeadingAndCta:   boolean,
  //      ctaButtonCount:         number,
  //      heroImageCount:         number,
  //      distinctAccentColors:   number,
  //      hasLogo:                boolean,
  //      textKeywords:           string[]   // lowercased page text tokens
  //      hasSchemaReview:        boolean,
  //      socialLinkCount:        number,
  //      bookingProvider:        string|null  // 'calendly' | 'acuity' | null
  //      phoneVisibleInHeader:   boolean,
  //      emailVisibleInHeader:   boolean,
  //      hasPricing:             boolean,
  //      hasServicesSection:     boolean,
  //    }
  // ────────────────────────────────────────────────────────────────

  /** keyword groups — checked against pageData.textKeywords */
  const KW = {
    testimonial: ['testimonial', 'testimonials', 'what clients say', 'what our clients say',
                  'kind words', 'happy clients'],
    review:      ['review', 'reviews', 'rated', 'star rating', 'google reviews'],
    trustBadge:  ['certified', 'accredited', 'member of', 'as seen in', 'featured in', 'trusted by'],
    caseStudy:   ['case study', 'case studies', 'our work', 'portfolio', 'recent projects',
                  'selected work'],
  };

  function _hasAnyKeyword(haystack, needles) {
    if (!haystack || haystack.length === 0) return false;
    const set = new Set(haystack);
    // also support substring matches for multi-word phrases
    const joined = haystack.join(' ');
    return needles.some(n => set.has(n) || joined.includes(n));
  }

  /**
   * Inspect normalised pageData and return ids of detected positive signals.
   * Pure: no DOM access — caller is responsible for collecting pageData.
   *
   * @param {object} pageData
   * @returns {string[]} signal ids
   */
  function detectSignals(pageData) {
    if (!pageData || typeof pageData !== 'object') return [];
    const out = [];

    // ── Visual ──
    if (pageData.heroHasHeadingAndCta) out.push('strong_hero');
    // Require 2+ images to confidently claim professional imagery (1 image is too common)
    if (typeof pageData.heroImageCount === 'number' && pageData.heroImageCount >= 2) {
      out.push('professional_imagery');
    }
    if (pageData.hasCustomFont) out.push('premium_typography');
    if (typeof pageData.headingLevels === 'number' && pageData.headingLevels >= 3) {
      out.push('strong_visual_hierarchy');
    }

    // ── Branding ──
    if (pageData.hasLogo && pageData.heroHasHeadingAndCta) {
      out.push('modern_branding');
    }
    // Require at least 2 accent colors to confirm intentional palette (1 could be default)
    if (typeof pageData.distinctAccentColors === 'number'
        && pageData.distinctAccentColors >= 2
        && pageData.distinctAccentColors <= 4) {
      out.push('consistent_colors');
    }
    // clean_layout / polished_layout: emit polished only when multiple positives co-occur
    const polishedHints = [
      pageData.heroHasHeadingAndCta,
      pageData.hasCustomFont,
      pageData.headingLevels >= 3,
      pageData.distinctAccentColors >= 2 && pageData.distinctAccentColors <= 4,
    ].filter(Boolean).length;
    if (polishedHints >= 3) out.push('polished_layout');
    else if (polishedHints >= 2) out.push('clean_layout');

    // ── Structure ──
    // Require 4–7 nav links (3 is too sparse to call "organised"; 8+ is cluttered)
    if (typeof pageData.navLinkCount === 'number'
        && pageData.navLinkCount >= 4
        && pageData.navLinkCount <= 7) {
      out.push('organized_navigation');
    }
    if (typeof pageData.ctaButtonCount === 'number' && pageData.ctaButtonCount >= 1) {
      out.push('clear_cta_structure');
    }
    if (pageData.hasServicesSection || pageData.hasPricing) {
      out.push('clear_offer_presentation');
    }
    if (typeof pageData.sectionCount === 'number' && pageData.sectionCount >= 4) {
      out.push('well_sectioned_content');
    }

    // ── UX ──
    if (pageData.hasViewportMeta) out.push('mobile_friendly');
    if (pageData.bookingProvider) out.push('booking_system');
    if (pageData.phoneVisibleInHeader || pageData.emailVisibleInHeader) {
      out.push('contact_accessibility');
    }

    // ── Trust ──
    if (_hasAnyKeyword(pageData.textKeywords, KW.testimonial)) {
      out.push('testimonials_present');
    }
    if (pageData.hasSchemaReview
        || _hasAnyKeyword(pageData.textKeywords, KW.review)) {
      out.push('reviews_present');
    }
    if (_hasAnyKeyword(pageData.textKeywords, KW.trustBadge)) {
      out.push('trust_badges');
    }
    if (typeof pageData.socialLinkCount === 'number' && pageData.socialLinkCount >= 1) {
      out.push('social_links_present');
    }
    if (_hasAnyKeyword(pageData.textKeywords, KW.caseStudy)) {
      out.push('case_studies_or_portfolio');
    }

    return out;
  }

  // ────────────────────────────────────────────────────────────────
  // 2. ASSEMBLY
  //    Take a list of signal ids → render one compliment sentence
  //    (+ optional supporting line) using the tone-aware mappings.
  //    Caps output at 2 compliments per Compatibility config.
  // ────────────────────────────────────────────────────────────────

  /**
   * Resolve the tone-keyed array on a mapping, with safe fallback.
   * Falls back to professional → casual → any.
   */
  function _resolveTonePool(mapping, tone) {
    if (!mapping || !mapping.compliments) return [];
    const m = mapping.compliments;
    return m[tone] || m.professional || m.casual || m.direct || m.friendly || [];
  }

  /**
   * Build a single compliment phrase from selected signals.
   * If 2 signals are kept, joins with " " between two short sentences —
   * never stacks more than 2 to preserve readability.
   *
   * @param {string[]} signalIds
   * @param {string}   tone
   * @returns {{ texts: string[], supportingLine: string|null, signalIds: string[] }}
   */
  function _renderFromSignals(signalIds, tone) {
    const mappings = window.Outreach?.ComplimentMappings;
    if (!mappings || !signalIds || signalIds.length === 0) {
      return { texts: [], supportingLine: null, signalIds: [] };
    }

    const texts        = [];
    const usedSignals  = [];
    let   supportingLine = null;

    for (const id of signalIds) {
      const mapping = mappings[id];
      if (!mapping) continue;

      const pool = _resolveTonePool(mapping, tone);
      const text = _antiRepeatPick(pool);
      if (!text) continue;

      texts.push(text);
      usedSignals.push(id);
    }

    // Supporting line — only if we used 1 signal (avoid stacking too much
    // when we already have 2 compliments). ~50% chance.
    if (texts.length === 1 && Math.random() < 0.5) {
      const primaryMapping = mappings[usedSignals[0]];
      const supports = primaryMapping?.supportingLines || [];
      if (supports.length > 0) {
        supportingLine = _randomPick(supports);
      }
    }

    return { texts, supportingLine, signalIds: usedSignals };
  }

  // ────────────────────────────────────────────────────────────────
  // 3. PUBLIC API
  // ────────────────────────────────────────────────────────────────

  /**
   * Build a contextual compliment payload.
   *
   * @param {object} args
   *   @param {string[]} [args.detectedSignals] — explicit signal ids (skip detection)
   *   @param {object}   [args.pageData]        — for detectSignals() if no explicit ids
   *   @param {string}   [args.tone='professional']
   *   @param {string}   [args.niche='']
   *   @param {string[]} [args.issueIds=[]]     — issues active in message (suppression)
   *
   * @returns {{
   *   text:             string,      // joined compliment sentence(s)
   *   supportingLine:   string|null,
   *   signalIds:        string[],    // signals actually used
   *   dominantCategory: string|null
   * } | null}                         // null if nothing usable produced
   */
  function build(args) {
    args = args || {};
    const TC       = window.Outreach?.ToneConfig;
    const rawTone  = args.tone || 'founder';
    // Map persona id → baseTone for template-keyed lookups
    const tone     = TC?.getBaseTone ? TC.getBaseTone(rawTone) : rawTone || 'professional';
    const niche    = args.niche   || '';
    const issueIds = args.issueIds || [];

    // 1. Detect or accept explicit signals
    let detected = args.detectedSignals;
    if (!Array.isArray(detected) || detected.length === 0) {
      detected = detectSignals(args.pageData);
    }
    if (!detected || detected.length === 0) return null;

    // 2. Select via compatibility layer
    const compat = window.Outreach?.ComplimentCompatibility;
    if (!compat) return null;
    const selected = compat.selectCompliments(detected, { niche, issueIds });
    if (!selected || selected.length === 0) return null;

    // 3. Render
    const { texts, supportingLine, signalIds } = _renderFromSignals(
      selected.map(s => s.id),
      tone,
    );
    if (texts.length === 0) return null;

    // 4. Compose final text (join short sentences)
    const text = texts.join(' ');

    // 5. Dominant category — from first / strongest selected signal
    const signalsLib       = window.Outreach?.ComplimentSignals;
    const primarySignalDef = signalsLib?.get(signalIds[0]);
    const dominantCategory = primarySignalDef?.category || null;

    return { text, supportingLine, signalIds, dominantCategory };
  }

  /** Clear anti-repeat session cache (use between test runs). */
  function clearCache() {
    _recentTexts.clear();
  }

  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.ComplimentBuilder = {
      build,
      detectSignals,
      clearCache,
    };
  }

})();
