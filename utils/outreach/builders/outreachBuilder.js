/**
 * Lead Excavator — Outreach Builder (Public API)
 * utils/outreach/builders/outreachBuilder.js
 *
 * Single entry point for the outreach generation system.
 *
 * Usage:
 *   const result = window.OutreachBuilder.build({
 *     detectorResults: [...],   // from DetectorEngine.run() — optional
 *     tone:            'professional',
 *     length:          'medium',
 *     niche:           '',       // auto-inferred from siteUrl if omitted
 *     recipientName:   'Sarah',
 *     siteUrl:         'acmecorp.com',
 *     senderName:      'Alex',
 *   });
 *
 *   result.message   — the final string
 *   result.parts     — { intro, compliment, observation, problem, transition, cta }
 *   result.tone      — tone id used
 *   result.length    — length variant used
 *   result.niche     — niche used
 *   result.problemType — detector type that drove the problem slot
 */

'use strict';

(function () {

  /**
   * Build an outreach message.
   *
   * @param {object} context  — see module jsdoc above
   * @returns {{ message: string, parts: object, tone: string, length: string, niche: string, problemType: string }}
   */
  function build(context) {
    const engine = window.Outreach?.TemplateEngine;
    const config = window.Outreach?.Config;

    if (!engine) {
      console.error('[OutreachBuilder] TemplateEngine not loaded.');
      return { message: '', parts: {}, tone: '', length: '', niche: '', problemType: 'generic' };
    }

    // Auto-infer niche from siteUrl if not provided
    const niche = context.niche
      || (config && context.siteUrl ? config.inferNiche(context.siteUrl) : '');

    return engine.assemble({ ...context, niche });
  }

  /**
   * Build an outreach message AND a subject line for cold email.
   * Identical to build() but also generates a subject line via SubjectLineEngine.
   *
   * @param {object} context  — same as build()
   * @returns {{ message, subject, parts, tone, length, niche, problemType, ... }}
   */
  function buildWithSubject(context) {
    const result = build(context);
    const SLE    = window.Outreach?.SubjectLineEngine;

    if (SLE) {
      result.subject = SLE.generate({
        tone:         result.tone,
        siteUrl:      context.siteUrl,
        businessName: context.businessName,
        problemType:  result.problemType,
        niche:        result.niche,
      });
    } else {
      result.subject = '';
    }

    return result;
  }

  /**
   * Regenerate a fresh message by resetting nothing — just calls build() again.
   * Anti-repeat logic in the Randomizer ensures a different pick each time.
   * Same signature as build().
   *
   * @param {object} context
   * @returns {object}
   */
  function regenerate(context) {
    return build(context);
  }

  /**
   * Returns available tone ids (for UI dropdowns).
   * @returns {string[]}
   */
  function getTones() {
    return window.Outreach?.ToneConfig?.getToneIds() || [];
  }

  /**
   * Returns available length variant ids.
   * @returns {string[]}
   */
  function getLengths() {
    const variants = window.Outreach?.Config?.LENGTH_VARIANTS || {};
    return Object.keys(variants);
  }

  // ── Expose globally ────────────────────────────────────────
  if (typeof window !== 'undefined') {
    window.OutreachBuilder = { build, buildWithSubject, regenerate, getTones, getLengths };
  }

})();
