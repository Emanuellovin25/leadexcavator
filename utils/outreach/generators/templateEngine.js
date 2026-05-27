/**
 * Lead Excavator — Outreach Template Engine
 * utils/outreach/generators/templateEngine.js
 *
 * Core assembler. Picks phrase parts, applies persona, interpolates variables,
 * assembles final message string.
 *
 * New in this version:
 *   - Persona-native template picking (tries persona ID first, falls back to baseTone)
 *   - Persona slot overrides (blunt/minimal/founder etc. have different structures)
 *   - Business context slot ({{business}} from extracted page title)
 *   - Imperfection engine (casual personas get human micro-imperfections)
 *   - Anti-cliché scorer (regenerates worst slot if score >= 2)
 *
 * Dependencies (must be loaded first via script tags):
 *   window.Outreach.Randomizer
 *   window.Outreach.Templates.{Intros, Compliments, Observations, Problems, Transitions, CTAs}
 *   window.Outreach.ToneConfig
 *   window.Outreach.Config
 *   window.Outreach.ImperfectionEngine   (optional — graceful fallback)
 *   window.Outreach.AntiCliche           (optional — graceful fallback)
 */

'use strict';

(function () {

  // Severity order for picking the most impactful problem
  const SEVERITY_ORDER = ['high', 'medium', 'low', 'info'];

  // Max anti-cliché regeneration attempts per slot
  const MAX_CLICHE_RETRIES = 2;

  /**
   * Pick the highest-severity detector result and return its type.
   * Falls back to 'generic'.
   */
  function _pickProblemType(detectorResults) {
    if (!detectorResults || detectorResults.length === 0) return 'generic';
    for (const severity of SEVERITY_ORDER) {
      const match = detectorResults.find(r => r.severity === severity);
      if (match) return match.type;
    }
    return 'generic';
  }

  /**
   * Interpolate {{placeholders}} in a text string.
   * Supports: {{name}}, {{site}}, {{business}}, {{sender}}
   */
  function _interpolate(text, vars) {
    if (!text) return '';
    const { name = '', site = '', business = '', sender = '' } = vars;
    return text
      .replace(/\{\{name\}\}/g,     name)
      .replace(/\{\{site\}\}/g,     site || 'your site')
      .replace(/\{\{business\}\}/g, business || site || 'your site')
      .replace(/\{\{sender\}\}/g,   sender);
  }

  /**
   * Build the name token used in intro templates.
   */
  function _nameToken(recipientName, namePrefix) {
    if (!recipientName || !recipientName.trim()) return '';
    return (namePrefix || ' ') + recipientName.trim();
  }

  /**
   * Assemble a full outreach message.
   *
   * @param {object} context
   *   @param {object[]} [context.detectorResults=[]]
   *   @param {string}   [context.tone='founder']      — persona id
   *   @param {string}   [context.length='medium']
   *   @param {string}   [context.niche='']
   *   @param {string}   [context.recipientName='']
   *   @param {string}   [context.siteUrl='']
   *   @param {string}   [context.businessName='']     — extracted page title / brand name
   *   @param {string}   [context.senderName='']
   *   @param {string[]} [context.manualIssues=[]]
   *
   * @returns {{ message: string, parts: object, tone: string, length: string, clicheScore: number }}
   */
  function assemble(context) {
    const R   = window.Outreach.Randomizer;
    const RE  = window.Outreach.RandEngine  || null;
    const IE  = window.Outreach.ImperfectionEngine || null;
    const AC  = window.Outreach.AntiCliche  || null;
    const T   = window.Outreach.Templates;
    const TC  = window.Outreach.ToneConfig;
    const C   = window.Outreach.Config;

    const {
      detectorResults = [],
      tone            = C.DEFAULTS.tone,
      length          = C.DEFAULTS.length,
      niche           = C.DEFAULTS.niche,
      recipientName   = '',
      siteUrl         = '',
      businessName    = '',
      senderName      = '',
      manualIssues    = [],
    } = context;

    // ── Persona resolution ────────────────────────────────────────
    const toneConfig   = TC.getPersona ? TC.getPersona(tone) : TC.getTone(tone);
    const templateTone = TC.getBaseTone ? TC.getBaseTone(tone) : tone;

    // ── Slot structure: persona override takes priority ───────────
    const personaOverrides = C.PERSONA_SLOT_OVERRIDES || {};
    const lengthConf       = C.LENGTH_VARIANTS[length] || C.LENGTH_VARIANTS.medium;
    const baseSlots        = (personaOverrides[tone] && personaOverrides[tone][length])
      ? personaOverrides[tone][length]
      : lengthConf.slots;

    // RandEngine optional drop (only applied if no persona override)
    const activeSlots = (RE && !personaOverrides[tone])
      ? RE.optionalDrop(baseSlots)
      : baseSlots;

    const problemType = _pickProblemType(detectorResults);

    // ── Interpolation vars (includes {{business}}) ────────────────
    const nameToken = _nameToken(recipientName, toneConfig.namePrefix);
    const vars = {
      name:     nameToken,
      site:     siteUrl     || 'your site',
      business: businessName || siteUrl || 'your site',
      sender:   senderName  || '',
    };

    // ── Core pick helper ──────────────────────────────────────────
    // Priority: 1) persona-native items → 2) baseTone items → 3) any item
    function _pick(pool, sessionKey) {
      if (!pool) return '';

      // 1. Try persona-native first
      let candidates = R.filterItems(pool, tone, niche);
      // 2. Fall back to baseTone
      if (candidates.length === 0) candidates = R.filterItems(pool, templateTone, niche);
      // 3. Fall back to all items
      if (candidates.length === 0) candidates = pool;

      const item = R.antiRepeatPick(candidates, sessionKey);
      if (!item) return '';
      const interpolated = _interpolate(item.text, vars);
      return RE ? RE.applyVariation(interpolated) : interpolated;
    }

    // Anti-cliché wrapped pick: retries up to MAX_CLICHE_RETRIES if clichéd
    function _pickClean(pool, sessionKey) {
      if (!AC) return _pick(pool, sessionKey);
      let result = _pick(pool, sessionKey);
      let attempts = 0;
      while (attempts < MAX_CLICHE_RETRIES && !AC.isClean(result)) {
        result = _pick(pool, sessionKey);
        attempts++;
      }
      return result;
    }

    // ── Pick one phrase per slot ──────────────────────────────────
    const picked = {};

    if (activeSlots.includes('intro')) {
      picked.intro = _pickClean(T.Intros, `intro_${tone}`);
    }

    if (activeSlots.includes('compliment')) {
      const CB2 = window.Outreach?.ComplimentBuilder;
      const hasSignalInput =
        (Array.isArray(context.pageSignals) && context.pageSignals.length > 0) ||
        (context.pageData && typeof context.pageData === 'object');

      let smart = null;
      if (CB2 && hasSignalInput) {
        smart = CB2.build({
          detectedSignals: context.pageSignals,
          pageData:        context.pageData,
          tone,
          niche,
          issueIds:        manualIssues || [],
        });
      }

      if (smart && smart.text) {
        let complimentText = smart.text;
        if (smart.supportingLine) complimentText += ' ' + smart.supportingLine;
        picked.compliment = RE ? RE.applyVariation(complimentText) : complimentText;
        context._complimentSignals = {
          signalIds:        smart.signalIds,
          dominantCategory: smart.dominantCategory,
        };
      } else {
        picked.compliment = _pick(T.Compliments, `compliment_${tone}`);
      }
    }

    if (activeSlots.includes('observation')) {
      picked.observation = _pickClean(T.Observations, `observation_${tone}`);
    }

    if (activeSlots.includes('problem')) {
      if (manualIssues && manualIssues.length > 0) {
        const CB = window.Outreach?.ContextualBuilder;
        if (CB) {
          const ctx = CB.build(manualIssues, tone);
          if (ctx.observation) {
            let problemText = ctx.observation;
            if (ctx.supportingLine) problemText += ' ' + ctx.supportingLine;
            picked.problem = RE ? RE.applyVariation(problemText) : problemText;
            context._contextualIssue = {
              dominantGroup:    ctx.dominantGroup,
              dominantCategory: ctx.dominantCategory,
              ctaAngle:         ctx.ctaAngle,
            };
          } else {
            picked.problem = _pickClean(T.Problems.generic, `problem_${tone}_generic`);
          }
        } else {
          picked.problem = _pickClean(T.Problems.generic, `problem_${tone}_generic`);
        }
      } else {
        const pool = T.Problems[problemType] || T.Problems.generic;
        picked.problem = _pickClean(pool, `problem_${tone}_${problemType}`);
      }
    }

    if (activeSlots.includes('transition')) {
      picked.transition = _pickClean(T.Transitions, `transition_${tone}`);
    }

    if (activeSlots.includes('cta')) {
      picked.cta = _pickClean(T.CTAs, `cta_${tone}`);
    }

    // ── Assemble raw message ──────────────────────────────────────
    const sep = lengthConf.sep;

    const parts = activeSlots
      .map(slot => picked[slot])
      .filter(Boolean);

    let message = parts.join(sep);

    // Append signoff if present
    if (toneConfig.signoff) {
      message += '\n\n' + toneConfig.signoff;
      if (senderName) {
        message += '\n' + _interpolate(toneConfig.senderLine, vars);
      }
    } else if (senderName && toneConfig.senderLine) {
      message += '\n\n' + _interpolate(toneConfig.senderLine, vars);
    }

    // ── Imperfection injection (casual personas) ──────────────────
    if (IE) {
      message = IE.inject(message, tone);
    }

    // ── Post-assembly slot-aware anti-cliché fix ──────────────────
    // If the assembled message still has 2+ clichés, identify which slots
    // contributed flagged phrases and re-pick specifically those slots.
    if (AC && AC.score(message).score >= 2) {
      const flagged = AC.score(message).flags;
      const clichePatterns = flagged.map(f => f.toLowerCase());

      for (const slot of activeSlots) {
        const slotText = picked[slot] || '';
        const slotLower = slotText.toLowerCase();
        const isGuilty = clichePatterns.some(p => slotLower.includes(p.split(' ').slice(0, 3).join(' ')));

        if (isGuilty) {
          let pool;
          if (slot === 'intro')       pool = T.Intros;
          else if (slot === 'cta')    pool = T.CTAs;
          else if (slot === 'transition') pool = T.Transitions;
          else if (slot === 'observation') pool = T.Observations;
          else if (slot === 'compliment')  pool = T.Compliments;
          else if (slot === 'problem')     pool = T.Problems[problemType] || T.Problems.generic;

          if (pool) {
            for (let attempt = 0; attempt < 3; attempt++) {
              const fresh = _pick(pool, `${slot}_${tone}_clichefix`);
              if (AC.isClean(fresh)) {
                picked[slot] = fresh;
                break;
              }
            }
          }
        }
      }

      // Reassemble with fixed slots
      const fixedParts = activeSlots.map(slot => picked[slot]).filter(Boolean);
      message = fixedParts.join(sep);
      if (toneConfig.signoff) {
        message += '\n\n' + toneConfig.signoff;
        if (senderName) message += '\n' + _interpolate(toneConfig.senderLine, vars);
      } else if (senderName && toneConfig.senderLine) {
        message += '\n\n' + _interpolate(toneConfig.senderLine, vars);
      }
      if (IE) message = IE.inject(message, tone);
    }

    // ── Final anti-cliché score (for badge/analytics) ─────────────
    const clicheResult = AC ? AC.score(message) : { score: 0, flags: [] };

    // ── Build result ──────────────────────────────────────────────
    // isContextualized: true when the message uses real site-specific data,
    // not just generic templates. Exposed so UI can show a "Generic" warning.
    const isContextualized = !!(
      (manualIssues.length > 0 && context._contextualIssue?.dominantGroup) ||
      (context._complimentSignals?.signalIds?.length > 0) ||
      (detectorResults.length > 0 && problemType !== 'generic')
    );

    const baseResult = {
      message,
      parts:           picked,
      tone,
      length,
      niche,
      problemType,
      isContextualized,
      clicheScore:     clicheResult.score,
      clicheFlags:     clicheResult.flags,
    };

    // Personalization score (RandEngine)
    if (RE) {
      const ps = RE.scorePersonalization(baseResult, context);
      baseResult.personalization = ps;
    }

    return baseResult;
  }

  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.TemplateEngine = { assemble };
  }

})();
