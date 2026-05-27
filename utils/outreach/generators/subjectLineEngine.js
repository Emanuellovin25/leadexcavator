/**
 * Lead Excavator — Subject Line Engine
 * utils/outreach/generators/subjectLineEngine.js
 *
 * Generates tone-aware, anti-repeat subject lines for cold email outreach.
 * Complements the body generator — same pipeline mechanics, separate pools.
 *
 * Usage:
 *   const subject = window.Outreach.SubjectLineEngine.generate({
 *     tone:         'founder',
 *     siteUrl:      'acmecorp.com',
 *     businessName: 'AcmeCorp',
 *     problemType:  'missing-meta-description',   // from detector
 *     niche:        'saas',
 *   });
 *   // subject → string
 *
 * Also exposed on OutreachBuilder:
 *   const result = window.OutreachBuilder.buildWithSubject(context);
 *   result.subject  — subject line
 *   result.message  — body (same as build())
 *
 * Anti-repeat: session-scoped, resets on page reload.
 * Anti-cliché: rejects lines matching AntiCliche patterns (up to 3 retries).
 *
 * Registered at: window.Outreach.SubjectLineEngine
 */

'use strict';

(function () {

  // ── Anti-repeat session cache ─────────────────────────────────
  const _usedSubjects = new Set();
  const MAX_USED      = 30;

  function _antiRepeatPick(pool) {
    if (!pool || pool.length === 0) return '';
    const fresh = pool.filter(t => !_usedSubjects.has(t));
    const pick  = fresh.length > 0
      ? fresh[Math.floor(Math.random() * fresh.length)]
      : pool[Math.floor(Math.random() * pool.length)];
    _usedSubjects.add(pick);
    if (_usedSubjects.size > MAX_USED) {
      const first = _usedSubjects.values().next().value;
      _usedSubjects.delete(first);
    }
    return pick;
  }

  // ── Interpolation ─────────────────────────────────────────────
  function _interpolate(text, vars) {
    if (!text) return '';
    const { site = '', business = '' } = vars;
    return text
      .replace(/\{\{site\}\}/g,     site     || 'your site')
      .replace(/\{\{business\}\}/g, business || site || 'your site');
  }

  // ── Subject line pools ────────────────────────────────────────
  //
  // Each entry: { text, tones: string[], problemTypes: string[] }
  //   tones:        which persona baseTones this line suits (empty = all)
  //   problemTypes: which detector problem types this line suits (empty = all)
  //
  // Rule: no "Re:", no "FWD:", no deceptive tactics.
  // Aim: curiosity-gap or direct-value, under 60 chars after interpolation.

  const SUBJECT_LINES = [

    // ── Generic / all-tone ────────────────────────────────────
    { text: 'Quick thought on {{business}}',                   tones: [],             problemTypes: [] },
    { text: 'Noticed something on {{site}}',                   tones: [],             problemTypes: [] },
    { text: 'One thing on {{site}}',                           tones: [],             problemTypes: [] },
    { text: 'Something I spotted on {{business}}',             tones: [],             problemTypes: [] },
    { text: 'Had a look at {{site}}',                          tones: [],             problemTypes: [] },
    { text: '{{business}} — one observation',                  tones: [],             problemTypes: [] },

    // ── Professional / consultant ─────────────────────────────
    { text: 'Website observation — {{business}}',              tones: ['professional'], problemTypes: [] },
    { text: 'A specific finding on {{site}}',                  tones: ['professional'], problemTypes: [] },
    { text: 'Site review: {{business}}',                       tones: ['professional'], problemTypes: [] },
    { text: 'Feedback on {{business}} — worth a look',         tones: ['professional'], problemTypes: [] },

    // ── Casual / founder ──────────────────────────────────────
    { text: 'Hey — caught something on {{site}}',              tones: ['casual'],       problemTypes: [] },
    { text: 'Quick one about {{business}}',                    tones: ['casual'],       problemTypes: [] },
    { text: 'Just spotted this on {{site}}',                   tones: ['casual'],       problemTypes: [] },
    { text: '{{business}} — saw something',                    tones: ['casual'],       problemTypes: [] },

    // ── Direct / blunt ────────────────────────────────────────
    { text: '{{site}} — issue found',                          tones: ['direct'],       problemTypes: [] },
    { text: 'Found a problem on {{site}}',                     tones: ['direct'],       problemTypes: [] },
    { text: '{{business}}: specific feedback',                 tones: ['direct'],       problemTypes: [] },

    // ── Problem-type specific ─────────────────────────────────
    { text: '{{business}} — missing from Google searches',     tones: [],             problemTypes: ['missing-meta-description', 'missing-title', 'missing-canonical'] },
    { text: 'SEO gap on {{site}}',                             tones: [],             problemTypes: ['missing-meta-description', 'short-meta-description', 'missing-canonical'] },
    { text: '{{business}} — not ranking for obvious terms',    tones: ['professional','casual'], problemTypes: ['missing-title', 'missing-meta-description'] },
    { text: 'Google won\'t show {{business}} properly',        tones: ['casual','direct'], problemTypes: ['missing-title', 'missing-og-title', 'missing-meta-description'] },
    { text: '{{site}} isn\'t converting visitors',             tones: [],             problemTypes: ['no-cta-detected', 'too-many-ctas'] },
    { text: '{{business}} — no clear call to action',          tones: ['professional','direct'], problemTypes: ['no-cta-detected'] },
    { text: 'Visitors are leaving {{site}} without acting',    tones: ['professional'], problemTypes: ['no-cta-detected', 'too-many-ctas'] },
    { text: '{{site}} is flagged as insecure',                 tones: [],             problemTypes: ['http-not-https', 'mixed-content'] },
    { text: 'Browser security warning on {{business}}',        tones: ['professional','direct'], problemTypes: ['http-not-https', 'mixed-content'] },
    { text: '{{site}} loads slow — losing visitors',           tones: [],             problemTypes: ['render-blocking-scripts', 'excessive-scripts', 'images-missing-lazy-load'] },
    { text: 'Page speed issue on {{business}}',                tones: ['professional'], problemTypes: ['render-blocking-scripts', 'excessive-scripts'] },
    { text: '{{business}} — breaks on mobile',                 tones: [],             problemTypes: ['not-mobile-responsive', 'no-viewport-meta'] },
    { text: 'Mobile problem on {{site}}',                      tones: ['direct'],     problemTypes: ['not-mobile-responsive', 'no-viewport-meta'] },
  ];

  // ── Core pick logic ───────────────────────────────────────────

  /**
   * Filter subject lines by tone and optional problemType match.
   * Problem-type-specific lines are preferred if a match exists.
   *
   * @param {string} baseTone
   * @param {string} problemType
   * @returns {string[]} — raw text strings (pre-interpolation)
   */
  function _filterPool(baseTone, problemType) {
    const C = window.Outreach?.Config;
    const norm = (t) => (C?.normalizeProblemType ? C.normalizeProblemType(t) : t);
    const target = norm(problemType);

    const specific = SUBJECT_LINES.filter(s =>
      (s.tones.length === 0 || s.tones.includes(baseTone)) &&
      s.problemTypes.length > 0 &&
      s.problemTypes.some(pt => norm(pt) === target)
    );
    if (specific.length > 0) return specific.map(s => s.text);

    // Priority 2: tone match, any problem
    const toneMatch = SUBJECT_LINES.filter(s =>
      (s.tones.length === 0 || s.tones.includes(baseTone)) &&
      s.problemTypes.length === 0
    );
    if (toneMatch.length > 0) return toneMatch.map(s => s.text);

    // Fallback: all generic lines
    return SUBJECT_LINES.filter(s => s.problemTypes.length === 0).map(s => s.text);
  }

  // ── Public API ────────────────────────────────────────────────

  /**
   * Generate a subject line for a cold email.
   *
   * @param {object} ctx
   *   @param {string} [ctx.tone='founder']       — persona id
   *   @param {string} [ctx.siteUrl='']
   *   @param {string} [ctx.businessName='']
   *   @param {string} [ctx.problemType='generic']
   *   @param {string} [ctx.niche='']
   * @returns {string}
   */
  function generate(ctx) {
    ctx = ctx || {};
    const TC        = window.Outreach?.ToneConfig;
    const AC        = window.Outreach?.AntiCliche;
    const C         = window.Outreach?.Config;
    const rawTone   = ctx.tone || 'founder';
    const baseTone  = TC?.getBaseTone ? TC.getBaseTone(rawTone) : 'casual';
    const problem   = C?.normalizeProblemType
      ? C.normalizeProblemType(ctx.problemType || 'generic')
      : (ctx.problemType || 'generic');

    const vars = {
      site:     ctx.siteUrl     || 'your site',
      business: ctx.businessName || ctx.siteUrl || 'your site',
    };

    const pool = _filterPool(baseTone, problem);

    // Anti-cliché retry (up to 3 attempts)
    const MAX_RETRIES = 3;
    for (let i = 0; i < MAX_RETRIES; i++) {
      const raw  = _antiRepeatPick(pool);
      const text = _interpolate(raw, vars);
      if (!AC || AC.isClean(text)) return text;
    }

    // Last resort: just return whatever comes next
    return _interpolate(_antiRepeatPick(pool), vars);
  }

  /** Clear anti-repeat cache (useful between test runs). */
  function clearCache() {
    _usedSubjects.clear();
  }

  // ── Expose ────────────────────────────────────────────────────
  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.SubjectLineEngine = { generate, clearCache };
  }

})();
