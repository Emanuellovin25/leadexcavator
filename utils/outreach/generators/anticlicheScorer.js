/**
 * Lead Excavator — Anti-Cliché Scorer
 * utils/outreach/generators/anticlicheScorer.js
 *
 * Detects overused cold outreach phrases in a generated message.
 * Returns a score (0 = clean, higher = more clichéd) and the matched flags.
 *
 * Usage (called by TemplateEngine after assembly):
 *   const { score, flags } = AntiClicheScorer.score(message);
 *   if (score >= 2) → regenerate or swap worst slot
 */

'use strict';

(function () {

  const CLICHE_PATTERNS = [
    { pattern: /i wanted to reach out/i,           label: 'wanted to reach out' },
    { pattern: /i hope (this|you|it) find/i,       label: 'i hope this finds you' },
    { pattern: /hope you're (doing well|well)/i,   label: 'hope you\'re doing well' },
    { pattern: /i (came|stumbled) across your (site|website)/i, label: 'came across your site' },
    { pattern: /i noticed your (site|website)/i,   label: 'noticed your site' },
    { pattern: /quick question/i,                  label: 'quick question' },
    { pattern: /i'?d love to connect/i,            label: 'i\'d love to connect' },
    { pattern: /let me know if you'?re interested/i, label: 'let me know if interested' },
    { pattern: /take your business to the next level/i, label: 'next level' },
    { pattern: /game.?changer/i,                   label: 'game changer' },
    { pattern: /excited to (share|announce|tell)/i, label: 'excited to share' },
    { pattern: /circle back/i,                     label: 'circle back' },
    { pattern: /moving forward/i,                  label: 'moving forward' },
    { pattern: /value proposition/i,               label: 'value proposition' },
    { pattern: /low.?hanging fruit/i,              label: 'low-hanging fruit' },
    { pattern: /\bsynergy\b/i,                     label: 'synergy' },
    { pattern: /touch base/i,                      label: 'touch base' },
    { pattern: /reach out to you/i,                label: 'reach out to you' },
    { pattern: /\bleverage\b/i,                    label: 'leverage' },
    { pattern: /just (checking in|following up|wanted)/i, label: 'just checking in' },
    { pattern: /as per my (last|previous)/i,       label: 'as per my last' },
    { pattern: /hope this (email|message) finds/i, label: 'hope this email finds' },
    { pattern: /i'?m (reaching out|writing) (to|because)/i, label: 'i\'m reaching out' },
    { pattern: /don'?t hesitate to/i,              label: 'don\'t hesitate to' },
    { pattern: /best (regards|wishes),?\s*$/im,    label: 'best regards' },
  ];

  /**
   * Score a message for cliché density.
   *
   * @param {string} message
   * @returns {{ score: number, flags: string[] }}
   *   score — number of matched patterns (0 = clean)
   *   flags — array of matched label strings
   */
  function score(message) {
    if (!message) return { score: 0, flags: [] };

    const flags = [];
    for (const { pattern, label } of CLICHE_PATTERNS) {
      if (pattern.test(message)) {
        flags.push(label);
      }
    }

    return { score: flags.length, flags };
  }

  /**
   * Returns true if the message is clean enough to send.
   * Threshold: score < 2 (one borderline phrase is ok; two or more = regenerate).
   *
   * @param {string} message
   * @returns {boolean}
   */
  function isClean(message) {
    return score(message).score < 2;
  }

  // ── Expose ───────────────────────────────────────────────────
  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.AntiCliche = { score, isClean };
  }

})();
