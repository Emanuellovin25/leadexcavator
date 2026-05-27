/**
 * Lead Excavator — Outreach Config
 * utils/outreach/config/outreachConfig.js
 *
 * Length variants, niche map, defaults.
 */

'use strict';

(function () {

  /**
   * Length variants define which slots are included in the assembled message.
   * Slots in order: intro, compliment, observation, problem, transition, cta
   */
  const LENGTH_VARIANTS = {
    short: {
      label:  'Short',
      slots:  ['intro', 'problem', 'cta'],
      sep:    ' ',        // sentence separator
    },
    medium: {
      label:  'Medium',
      slots:  ['intro', 'observation', 'problem', 'transition', 'cta'],
      sep:    '\n\n',
    },
    long: {
      label:  'Long',
      slots:  ['intro', 'compliment', 'observation', 'problem', 'transition', 'cta'],
      sep:    '\n\n',
    },
  };

  /**
   * Niche map: detector category hints → niche id.
   * Used to pre-populate niche when building from scan results.
   */
  const NICHE_HINTS = {
    // keyword in site URL or page title → niche
    shop:       'ecommerce',
    store:      'ecommerce',
    boutique:   'ecommerce',
    agency:     'agency',
    studio:     'agency',
    consulting: 'consulting',
    consult:    'consulting',
    saas:       'saas',
    app:        'saas',
    software:   'saas',
    clinic:     'healthcare',
    dental:     'healthcare',
    medical:    'healthcare',
    law:        'legal',
    legal:      'legal',
    attorney:   'legal',
    restaurant: 'hospitality',
    hotel:      'hospitality',
    cafe:       'hospitality',
    freelance:  'freelance',
    portfolio:  'creative',
    creative:   'creative',
  };

  const DEFAULTS = {
    tone:         'founder',
    length:       'medium',
    niche:        '',
    senderName:   '',
    recipientName: '',
  };

  /**
   * Per-persona slot overrides.
   * When a persona id is found here, its slot list takes priority over
   * the length variant's default slots.
   * Personas NOT listed here use the standard LENGTH_VARIANTS slots.
   *
   * Design notes:
   *   blunt    — skips intro entirely for short/medium; no transition; no compliment
   *   minimal  — absolute minimum slots; often just problem alone
   *   founder  — skips transition; CTA is very soft (often removed at short)
   *   operator — keeps transition (it's the "fix" handoff); never compliment
   *   sdr      — always has CTA; drops compliment; keeps momentum
   *   curious  — drops transition; CTA is conversational
   *   low-pressure — drops transition; soft CTA
   */
  const PERSONA_SLOT_OVERRIDES = {
    blunt: {
      short:  ['problem', 'cta'],
      medium: ['problem', 'cta'],
      long:   ['intro', 'problem', 'cta'],
    },
    minimal: {
      short:  ['problem'],
      medium: ['intro', 'problem'],
      long:   ['intro', 'problem', 'cta'],
    },
    founder: {
      short:  ['intro', 'problem'],
      medium: ['intro', 'problem', 'cta'],
      long:   ['intro', 'observation', 'problem', 'cta'],
    },
    operator: {
      short:  ['intro', 'problem', 'cta'],
      medium: ['intro', 'problem', 'transition', 'cta'],
      long:   ['intro', 'observation', 'problem', 'transition', 'cta'],
    },
    sdr: {
      short:  ['intro', 'problem', 'cta'],
      medium: ['intro', 'observation', 'problem', 'cta'],
      long:   ['intro', 'observation', 'problem', 'transition', 'cta'],
    },
    curious: {
      short:  ['intro', 'problem'],
      medium: ['intro', 'observation', 'problem', 'cta'],
      long:   ['intro', 'observation', 'problem', 'transition', 'cta'],
    },
    'low-pressure': {
      short:  ['intro', 'problem'],
      medium: ['intro', 'problem', 'cta'],
      long:   ['intro', 'observation', 'problem', 'cta'],
    },
    // consultant-lite, conversational, freelancer → use LENGTH_VARIANTS defaults
  };

  /**
   * Map raw detector type slugs → problem template bucket keys.
   * Keeps scan findings aligned with phrases in templates/problems.js.
   */
  const DETECTOR_TYPE_ALIASES = {
    'missing-title':              'missing-title-tag',
    'short-title':                'missing-title-tag',
    'long-title':                 'missing-title-tag',
    'missing-viewport':           'not-mobile-responsive',
    'misconfigured-viewport':     'not-mobile-responsive',
    'no-responsive-css':          'not-mobile-responsive',
    'fixed-width-containers':     'not-mobile-responsive',
    'excessive-scripts':          'heavy-page',
    'render-blocking-scripts':    'heavy-page',
    'images-missing-lazy-load':   'heavy-page',
    'google-fonts-no-display-swap': 'heavy-page',
    'no-structured-data':         'no-schema-markup',
    'no-json-ld':                 'no-schema-markup',
    'malformed-json-ld':          'no-schema-markup',
    'missing-org-schema':         'no-schema-markup',
    'sparse-social-presence':     'no-social-presence',
    'missing-primary-social':     'no-social-presence',
    'http-not-https':             'no-https',
    'mixed-content':              'no-https',
    'missing-privacy-policy':     'no-trust-signals',
    'no-trust-badges':            'no-trust-signals',
    'short-meta-description':     'missing-meta-description',
    'long-meta-description':      'missing-meta-description',
  };

  /**
   * Map detector types → issue picker ids (issueCategories.js).
   * Used to pre-select issues when opening Outreach Builder after a scan.
   */
  const DETECTOR_TO_ISSUE = {
    'missing-meta-description':   'weak_seo',
    'short-meta-description':     'weak_seo',
    'long-meta-description':      'weak_seo',
    'missing-title':              'weak_seo',
    'missing-title-tag':          'weak_seo',
    'missing-viewport':           'weak_mobile',
    'misconfigured-viewport':     'weak_mobile',
    'no-responsive-css':          'weak_mobile',
    'fixed-width-containers':     'losing_mobile',
    'not-mobile-responsive':      'weak_mobile',
    'no-cta-detected':            'weak_cta',
    'too-many-ctas':              'weak_cta',
    'no-https':                   'weak_trust',
    'mixed-content':              'weak_trust',
    'missing-privacy-policy':     'weak_trust',
    'no-trust-badges':            'weak_trust',
    'excessive-scripts':          'slow_load',
    'render-blocking-scripts':    'slow_load',
    'heavy-page':                 'slow_load',
    'no-structured-data':         'weak_seo',
    'no-json-ld':                 'weak_seo',
    'no-schema-markup':           'weak_seo',
    'no-social-presence':         'weak_social',
    'sparse-social-presence':     'weak_social',
    'missing-primary-social':     'weak_social',
  };

  /** Theme buckets for coherent intro/observation pairing with problem type. */
  const PROBLEM_THEMES = {
    'missing-meta-description': 'seo',
    'missing-title-tag':        'seo',
    'no-schema-markup':         'seo',
    'not-mobile-responsive':    'mobile',
    'missing-viewport':         'mobile',
    'no-cta-detected':          'conversion',
    'too-many-ctas':            'conversion',
    'no-https':                 'trust',
    'no-trust-signals':         'trust',
    'heavy-page':               'performance',
    'no-social-presence':       'marketing',
  };

  /** CTA intent lines — filtered by persona baseTone in templateEngine. */
  const CTA_INTENT_POOLS = {
    question: [
      'Would it make sense to talk through what I found?',
      'Quick question — is this something you\'re already aware of?',
      'Curious if this is on your radar?',
    ],
    call: [
      'Worth a quick 10-minute call to walk through it?',
      'Open to a brief call this week?',
      'Would 15 minutes be useful to go over this?',
    ],
    audit: [
      'Happy to send over what I found — no cost, no strings.',
      'I can share a brief summary of my findings if useful.',
      'Want me to send the full breakdown?',
    ],
    reply: [
      'Just reply if you\'d like the details.',
      'Let me know if you want me to send it over.',
      'Reply if this is worth a look.',
    ],
  };

  /**
   * Normalize a raw detector type to a problems.js bucket key.
   * @param {string} rawType
   * @returns {string}
   */
  function normalizeProblemType(rawType) {
    if (!rawType || rawType === 'generic') return 'generic';
    return DETECTOR_TYPE_ALIASES[rawType] || rawType;
  }

  /**
   * Return issue picker ids for an array of detector results.
   * @param {object[]} detectorResults
   * @returns {string[]}
   */
  function getIssuesForDetectors(detectorResults) {
    if (!detectorResults?.length) return [];
    const out = new Set();
    detectorResults.forEach(r => {
      const mapped = DETECTOR_TO_ISSUE[r.type] || DETECTOR_TO_ISSUE[normalizeProblemType(r.type)];
      if (mapped) out.add(mapped);
    });
    return [...out];
  }

  /**
   * Theme for intro/observation coherence.
   * @param {string} problemType — normalized
   * @returns {string}
   */
  function getProblemTheme(problemType) {
    return PROBLEM_THEMES[problemType] || 'general';
  }

  /**
   * Human-readable finding from highest-severity detector hit.
   * @param {object[]} detectorResults
   * @returns {string}
   */
  function getTopFinding(detectorResults) {
    if (!detectorResults?.length) return '';
    const order = ['high', 'medium', 'low', 'info'];
    for (const sev of order) {
      const hit = detectorResults.find(r => r.severity === sev);
      if (hit?.message) return hit.message;
      if (hit?.type) return hit.type.replace(/-/g, ' ');
    }
    return '';
  }

  /**
   * Infer niche from a URL or page title string.
   * Returns empty string if no niche matched.
   * @param {string} hint
   * @returns {string}
   */
  function inferNiche(hint) {
    if (!hint) return '';
    const lower = hint.toLowerCase();
    for (const [keyword, niche] of Object.entries(NICHE_HINTS)) {
      if (lower.includes(keyword)) return niche;
    }
    return '';
  }

  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.Config = {
      LENGTH_VARIANTS,
      PERSONA_SLOT_OVERRIDES,
      NICHE_HINTS,
      DEFAULTS,
      DETECTOR_TYPE_ALIASES,
      DETECTOR_TO_ISSUE,
      PROBLEM_THEMES,
      CTA_INTENT_POOLS,
      normalizeProblemType,
      getIssuesForDetectors,
      getProblemTheme,
      getTopFinding,
      inferNiche,
    };
  }

})();
