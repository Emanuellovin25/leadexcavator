/**
 * Lead Excavator — Outreach Persona Config
 * utils/outreach/tones/toneConfig.js
 *
 * Defines the 10 writing personas. Each persona controls:
 *  - id          — internal key used throughout the system
 *  - label       — display name (short)
 *  - description — one-line summary shown in the UI preview
 *  - baseTone    — maps to legacy template tone key (professional | casual | direct)
 *                  used for template pool filtering until persona-native templates exist
 *  - namePrefix  — prefix before the name slot (e.g. " " → "Hey John")
 *  - signoff     — closing line (empty = no signoff)
 *  - senderLine  — format of the sender attribution line
 *  - formality   — 0–10 scale (0 = very casual, 10 = very formal)
 *  - energyLevel — 0–10 scale (0 = low-key, 10 = high-energy/pushy)
 */

'use strict';

(function () {

  const PERSONAS = {

    blunt: {
      id:          'blunt',
      label:       'Blunt',
      description: 'Sharp, confident, no-fluff. Gets straight to the point.',
      baseTone:    'direct',
      namePrefix:  ' ',
      signoff:     '',
      senderLine:  '— {{sender}}',
      formality:   4,
      energyLevel: 7,
    },

    founder: {
      id:          'founder',
      label:       'Founder',
      description: 'Busy founder noticing something. Natural, human, low-pressure.',
      baseTone:    'casual',
      namePrefix:  ' ',
      signoff:     '',
      senderLine:  '{{sender}}',
      formality:   2,
      energyLevel: 5,
    },

    'consultant-lite': {
      id:          'consultant-lite',
      label:       'Consultant',
      description: 'Credible and observant. Practical insight, never corporate.',
      baseTone:    'professional',
      namePrefix:  ' ',
      signoff:     'Best,',
      senderLine:  '{{sender}}',
      formality:   7,
      energyLevel: 5,
    },

    conversational: {
      id:          'conversational',
      label:       'Conversational',
      description: 'Flows like a real conversation. Friendly, zero sales pressure.',
      baseTone:    'casual',
      namePrefix:  ' ',
      signoff:     '',
      senderLine:  '{{sender}}',
      formality:   2,
      energyLevel: 4,
    },

    minimal: {
      id:          'minimal',
      label:       'Minimal',
      description: 'Says only what\'s necessary. Short, fast, slightly abrupt.',
      baseTone:    'direct',
      namePrefix:  ' ',
      signoff:     '',
      senderLine:  '{{sender}}',
      formality:   3,
      energyLevel: 6,
    },

    operator: {
      id:          'operator',
      label:       'Operator',
      description: 'System-thinker. Practical, grounded, spots friction instantly.',
      baseTone:    'direct',
      namePrefix:  ' ',
      signoff:     '',
      senderLine:  '{{sender}}',
      formality:   5,
      energyLevel: 6,
    },

    sdr: {
      id:          'sdr',
      label:       'SDR',
      description: 'High-energy outbound. Built for replies, still sounds human.',
      baseTone:    'professional',
      namePrefix:  ' ',
      signoff:     'Best,',
      senderLine:  '{{sender}}',
      formality:   4,
      energyLevel: 8,
    },

    freelancer: {
      id:          'freelancer',
      label:       'Freelancer',
      description: 'Independent and relatable. Personal reach-out, not agency.',
      baseTone:    'casual',
      namePrefix:  ' ',
      signoff:     'Thanks,',
      senderLine:  '{{sender}}',
      formality:   2,
      energyLevel: 5,
    },

    curious: {
      id:          'curious',
      label:       'Curious',
      description: 'Question-driven and exploratory. Observes rather than concludes.',
      baseTone:    'casual',
      namePrefix:  ' ',
      signoff:     '',
      senderLine:  '{{sender}}',
      formality:   3,
      energyLevel: 4,
    },

    'low-pressure': {
      id:          'low-pressure',
      label:       'Low-pressure',
      description: 'Soft and observational. Easy to read, no push, no urgency.',
      baseTone:    'casual',
      namePrefix:  ' ',
      signoff:     '',
      senderLine:  '{{sender}}',
      formality:   2,
      energyLevel: 2,
    },

  };

  // ── Backward-compat aliases ────────────────────────────────────
  // Legacy code that reads TONES or calls getTone() still works.
  const TONES         = PERSONAS;
  const DEFAULT_PERSONA = 'founder';
  const DEFAULT_TONE    = DEFAULT_PERSONA;

  /**
   * Get persona config by id. Falls back to default if not found.
   * @param {string} personaId
   * @returns {object}
   */
  function getPersona(personaId) {
    return PERSONAS[personaId] || PERSONAS[DEFAULT_PERSONA];
  }

  /** Alias for backward compatibility. */
  function getTone(toneId) {
    return getPersona(toneId);
  }

  /**
   * Returns the baseTone for template-pool filtering.
   * Pass this to filteredPick() until persona-native templates exist.
   * @param {string} personaId
   * @returns {string}  'professional' | 'casual' | 'direct'
   */
  function getBaseTone(personaId) {
    return getPersona(personaId).baseTone;
  }

  /** @returns {string[]} */
  function getPersonaIds() {
    return Object.keys(PERSONAS);
  }

  /** Alias for backward compatibility. */
  function getToneIds() {
    return getPersonaIds();
  }

  /**
   * Return personas sorted by formality within an optional range.
   * @param {number} [min=0]
   * @param {number} [max=10]
   * @returns {object[]} persona objects sorted ascending by formality
   */
  function getPersonasByFormality(min, max) {
    min = (typeof min === 'number') ? min : 0;
    max = (typeof max === 'number') ? max : 10;
    return Object.values(PERSONAS)
      .filter(p => p.formality >= min && p.formality <= max)
      .sort((a, b) => a.formality - b.formality);
  }

  /**
   * Return personas sorted by energyLevel within an optional range.
   * @param {number} [min=0]
   * @param {number} [max=10]
   * @returns {object[]} persona objects sorted ascending by energyLevel
   */
  function getPersonasByEnergy(min, max) {
    min = (typeof min === 'number') ? min : 0;
    max = (typeof max === 'number') ? max : 10;
    return Object.values(PERSONAS)
      .filter(p => p.energyLevel >= min && p.energyLevel <= max)
      .sort((a, b) => a.energyLevel - b.energyLevel);
  }

  // Niche → suggested persona map.
  // Rationale: formal niches (legal, healthcare, consulting) → consultant-lite;
  // transactional niches (ecommerce, saas) → sdr or operator;
  // creative niches → conversational or founder.
  const NICHE_PERSONA_SUGGESTIONS = {
    legal:       'consultant-lite',
    healthcare:  'consultant-lite',
    consulting:  'consultant-lite',
    saas:        'operator',
    ecommerce:   'sdr',
    hospitality: 'conversational',
    creative:    'founder',
    agency:      'founder',
    freelance:   'freelancer',
  };

  /**
   * Suggest a persona id based on niche.
   * Returns the default persona if niche is unknown.
   * @param {string} niche
   * @returns {string} persona id
   */
  function suggestPersona(niche) {
    if (!niche) return DEFAULT_PERSONA;
    return NICHE_PERSONA_SUGGESTIONS[niche] || DEFAULT_PERSONA;
  }

  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.ToneConfig = {
      PERSONAS,
      TONES,            // alias
      DEFAULT_PERSONA,
      DEFAULT_TONE,     // alias
      getPersona,
      getTone,          // alias
      getBaseTone,
      getPersonaIds,
      getToneIds,       // alias
      getPersonasByFormality,
      getPersonasByEnergy,
      suggestPersona,
      NICHE_PERSONA_SUGGESTIONS,
    };
  }

})();
