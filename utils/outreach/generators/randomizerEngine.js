/**
 * Lead Excavator — Randomization Engine
 * utils/outreach/generators/randomizerEngine.js
 *
 * Adds four variation layers on top of the base Randomizer:
 *   1. Synonym rotation   — swap flagged words for context-aware synonyms
 *   2. Sentence shuffling — reorder sentences inside a phrase (optional)
 *   3. Optional sections  — probabilistically drop non-critical slots
 *   4. Personalization scoring — rate how targeted a result is (0–100)
 *
 * Pure utility — no DOM, no storage.
 * Must load AFTER randomizer.js.
 * Registers at: window.Outreach.RandEngine
 */

'use strict';

(function () {

  // ─────────────────────────────────────────────────────────────
  // 1. SYNONYM MAP
  //    Keys: canonical word (lowercase).
  //    Values: array of interchangeable alternatives.
  //    Applied post-interpolation — never touches {{placeholder}} tokens.
  // ─────────────────────────────────────────────────────────────

  const SYNONYMS = {
    // Adjectives — pace / size
    'quick':        ['brief', 'fast', 'short', 'rapid'],
    'quickly':      ['fast', 'rapidly', 'in no time', 'pretty easily'],
    'small':        ['minor', 'quick', 'easy'],
    'simple':       ['straightforward', 'easy', 'minor', 'quick'],
    'specific':     ['particular', 'concrete', 'targeted'],
    'relevant':     ['useful', 'applicable', 'worth sharing'],
    'real':         ['genuine', 'tangible', 'meaningful', 'actual'],
    'clear':        ['obvious', 'apparent', 'straightforward', 'easy to spot'],

    // Verbs — action / communication
    'noticed':      ['spotted', 'found', 'picked up on', 'came across'],
    'spotted':      ['noticed', 'found', 'flagged', 'identified'],
    'share':        ['send over', 'pass along', 'show you'],
    'discuss':      ['go over', 'chat about', 'walk you through'],
    'fix':          ['address', 'sort out', 'resolve', 'tackle'],
    'fixing':       ['addressing', 'sorting', 'resolving'],
    'fixable':      ['addressable', 'solvable', 'easy to resolve'],
    'help':         ['assist', 'support', 'work with you on'],

    // Nouns / phrases — conservative swaps only (avoid awkward replacements)
    'visitor':      ['user', 'person', 'potential customer'],
    'visitors':     ['users', 'people', 'potential customers'],
    'conversation': ['chat', 'call', 'quick catch-up'],
    'findings':     ['results', 'report', 'what I found', 'details'],
    'result':       ['finding', 'outcome', 'takeaway'],
    'results':      ['findings', 'outcomes', 'takeaways'],
    'opportunity':  ['chance', 'opening', 'potential win'],
    'impact':       ['effect', 'difference', 'result'],
    'insight':      ['finding', 'observation', 'takeaway'],

    // Connectors / softeners
    'actually':     ['honestly', 'in practice', 'in reality'],
    'typically':    ['usually', 'often', 'in most cases', 'generally'],
    'usually':      ['often', 'typically', 'in most cases'],
    'often':        ['frequently', 'regularly', 'in many cases'],
    'likely':       ['probably', 'possibly', 'in most cases'],
    'generally':    ['typically', 'usually', 'in most cases'],
    'meaningful':   ['real', 'tangible', 'notable', 'worthwhile'],
    'directly':     ['straight', 'immediately', 'in a direct way'],
    'specifically': ['in particular', 'especially', 'notably'],
  };

  // Message-level toggle: 70% of messages get synonym variation applied at all.
  // Per-word rate is lower (0.40) so when variation fires, it's not overwhelming.
  const MESSAGE_VARIATION_RATE = 0.45;
  const SYNONYM_SWAP_RATE      = 0.25;

  const CASUAL_PERSONAS = new Set(['founder', 'freelancer', 'conversational', 'low-pressure', 'curious']);

  // Pre-compiled synonym regex patterns — built once at module load.
  // Each entry: { alts, pattern } — avoids new RegExp() on every rotateSynonyms() call.
  const _SYNONYM_ENTRIES = Object.entries(SYNONYMS)
    .filter(([, alts]) => alts && alts.length > 0)
    .map(([word, alts]) => ({
      alts,
      pattern: new RegExp(`\\b${escapeRegex(word)}\\b`, 'gi'),
    }));

  /**
   * Apply synonym rotation to a text string.
   * Skips tokens inside {{...}} placeholders.
   * Each swappable word has a SYNONYM_SWAP_RATE chance of being replaced.
   *
   * @param {string} text
   * @returns {string}
   */
  function rotateSynonyms(text) {
    if (!text) return text;
    // Message-level gate: skip all rotation if this message's roll doesn't pass
    if (Math.random() > MESSAGE_VARIATION_RATE) return text;

    // Tokenise: split on word boundaries but protect {{placeholder}} chunks.
    // We replace placeholders with sentinels, operate, then restore.
    const placeholders = [];
    let safe = text.replace(/\{\{[^}]+\}\}/g, match => {
      placeholders.push(match);
      return `\x00PH${placeholders.length - 1}\x00`;
    });

    // Replace whole words (case-insensitive) using pre-compiled patterns
    for (const { alts, pattern } of _SYNONYM_ENTRIES) {
      if (Math.random() > SYNONYM_SWAP_RATE) continue; // skip this word this time

      // Reset lastIndex since patterns are shared with 'g' flag
      pattern.lastIndex = 0;
      safe = safe.replace(pattern, match => {
        const alt = alts[Math.floor(Math.random() * alts.length)];
        // Preserve original capitalisation
        if (match[0] === match[0].toUpperCase() && match[0] !== match[0].toLowerCase()) {
          return alt.charAt(0).toUpperCase() + alt.slice(1);
        }
        return alt;
      });
    }

    // Restore placeholders
    safe = safe.replace(/\x00PH(\d+)\x00/g, (_, i) => placeholders[Number(i)]);
    return safe;
  }

  // ─────────────────────────────────────────────────────────────
  // 2. SENTENCE SHUFFLING
  //    Only meaningful on multi-sentence phrases.
  //    Probability: 30% chance to shuffle per phrase.
  //    Guards: never shuffles phrases with fewer than 2 detected sentences.
  // ─────────────────────────────────────────────────────────────

  const SENTENCE_SHUFFLE_RATE = 0.30;

  /**
   * Shuffle the sentences inside a text string.
   * Splits on '. ', '! ', '? ' boundaries.
   * Short single-sentence texts are returned unchanged.
   *
   * @param {string} text
   * @returns {string}
   */
  function shuffleSentences(text) {
    if (!text || Math.random() > SENTENCE_SHUFFLE_RATE) return text;

    // Split carefully — preserve terminal punctuation with the sentence
    const sentences = _splitSentences(text);
    if (sentences.length < 2) return text;

    // Fisher-Yates shuffle
    for (let i = sentences.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [sentences[i], sentences[j]] = [sentences[j], sentences[i]];
    }
    return sentences.join(' ');
  }

  /**
   * Internal: split text into sentences, keeping punctuation attached.
   * @param {string} text
   * @returns {string[]}
   */
  function _splitSentences(text) {
    // Match sentence-ending punctuation followed by space + capital letter
    const parts = text.match(/[^.!?]+[.!?]+(?:\s|$)/g);
    if (!parts || parts.length <= 1) return [text];
    return parts.map(s => s.trim()).filter(Boolean);
  }

  // ─────────────────────────────────────────────────────────────
  // 3. OPTIONAL SECTIONS
  //    Some slots can be probabilistically dropped per message.
  //    Rules:
  //      - 'intro' and 'cta' are ALWAYS kept
  //      - 'problem' is ALWAYS kept
  //      - 'compliment' drops 25% of the time
  //      - 'observation' drops 20% of the time
  //      - 'transition' drops 30% of the time
  //    Drop decisions are independent per generation.
  // ─────────────────────────────────────────────────────────────

  const DROP_RATES = {
    compliment:  0.25,
    observation: 0.20,
    transition:  0.30,
  };

  /** Slots that must never be dropped */
  const REQUIRED_SLOTS = new Set(['intro', 'cta', 'problem']);

  /**
   * Given an ordered slot list, return a filtered list with optional slots
   * probabilistically removed.
   *
   * @param {string[]} slots — from LENGTH_VARIANTS config
   * @returns {string[]}     — reduced slot list
   */
  function optionalDrop(slots) {
    if (!slots || slots.length === 0) return slots;
    return slots.filter(slot => {
      if (REQUIRED_SLOTS.has(slot)) return true;
      const rate = DROP_RATES[slot];
      if (rate === undefined) return true; // unknown slot — keep
      return Math.random() > rate;         // drop if rand < rate
    });
  }

  // ─────────────────────────────────────────────────────────────
  // 4. PERSONALIZATION SCORING
  //    Returns a score object: { score: 0–100, breakdown: {...} }
  //    Used to gauge how tailored a generated message is.
  //    Components:
  //      - Recipient name present:          +15
  //      - Sender name present:             +10
  //      - Niche matched (non-empty):       +15
  //      - Problem not generic:             +15
  //      - Compliment from real signals:    +15
  //      - High-severity issue detected:    +20
  //      - Tone not default:                +5
  //      - Length not default:              +5
  // ─────────────────────────────────────────────────────────────

  const SCORE_WEIGHTS = {
    hasRecipientName:      15,
    hasSenderName:         10,
    hasNiche:              15,
    specificProblem:       15,
    hasComplimentSignals:  15,
    highSeverityIssue:     20,
    nonDefaultTone:         5,
    nonDefaultLength:       5,
  };

  /**
   * Score how personalised a generated outreach result is.
   *
   * @param {object} result — output of TemplateEngine.assemble()
   * @param {object} context — original build context passed to assemble()
   * @returns {{ score: number, breakdown: object, label: string }}
   */
  function scorePersonalization(result, context) {
    if (!result || !context) return { score: 0, breakdown: {}, label: 'None' };

    // Check if compliment used real page signals (not static pool)
    const hasRealSignals = !!(
      context._complimentSignals?.signalIds?.length > 0
    );

    // Check if any detector result is high severity
    const hasHighSeverity = Array.isArray(context.detectorResults) &&
      context.detectorResults.some(r => r.severity === 'high');

    const breakdown = {
      hasRecipientName:     !!context.recipientName?.trim(),
      hasSenderName:        !!context.senderName?.trim(),
      hasNiche:             !!(result.niche || context.niche),
      specificProblem:      result.problemType !== 'generic',
      hasComplimentSignals: hasRealSignals,
      highSeverityIssue:    hasHighSeverity,
      nonDefaultTone:       result.tone !== 'founder',
      nonDefaultLength:     result.length !== 'medium',
    };

    let total = 0;
    for (const [key, passes] of Object.entries(breakdown)) {
      if (passes) total += (SCORE_WEIGHTS[key] || 0);
    }

    const label = total >= 75 ? 'High'
                : total >= 45 ? 'Medium'
                : total >= 20 ? 'Low'
                : 'None';

    return { score: total, breakdown, label };
  }

  // ─────────────────────────────────────────────────────────────
  // 5. COMPOSITE: applyVariation
  //    Convenience method that applies synonym + sentence shuffle
  //    to a single phrase string.
  // ─────────────────────────────────────────────────────────────

  /**
   * Apply all text-level variation passes to a phrase.
   * Intended to be called per slot after interpolation.
   *
   * @param {string} text     — interpolated phrase
   * @param {object} [opts]
   *   @param {boolean} [opts.synonyms=true]  — run synonym rotation
   *   @param {boolean} [opts.shuffle=false]  — run sentence shuffle (opt-in; risky per slot)
   * @returns {string}
   */
  function applyVariation(text, opts) {
    if (!text) return text;
    let options = opts;
    if (typeof opts === 'string') {
      options = { synonyms: CASUAL_PERSONAS.has(opts), shuffle: false };
    }
    const { synonyms = false, shuffle = false } = options || {};
    let out = text;
    if (synonyms) out = rotateSynonyms(out);
    if (shuffle)  out = shuffleSentences(out);
    return out;
  }

  // ─────────────────────────────────────────────────────────────
  // Helpers
  // ─────────────────────────────────────────────────────────────

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // ─────────────────────────────────────────────────────────────
  // Expose
  // ─────────────────────────────────────────────────────────────
  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.RandEngine = {
      rotateSynonyms,
      shuffleSentences,
      optionalDrop,
      scorePersonalization,
      applyVariation,
      // Expose config for external tuning / testing
      SYNONYMS,
      DROP_RATES,
      REQUIRED_SLOTS,
    };
  }

})();
