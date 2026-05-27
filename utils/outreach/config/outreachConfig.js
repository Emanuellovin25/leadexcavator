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
      inferNiche,
    };
  }

})();
