/**
 * Lead Excavator — Outreach Template Engine
 * utils/outreach/generators/templateEngine.js
 *
 * Core assembler. Picks phrase parts, applies persona, interpolates variables,
 * assembles final message string.
 */

'use strict';

(function () {

  const SEVERITY_ORDER = ['high', 'medium', 'low', 'info'];
  const MAX_CLICHE_RETRIES = 2;

  const CLICHE_INTRO_BLOCKLIST = [
    'wanted to reach out',
    'stumbled across',
    'came across',
    'had to reach out',
  ];

  function _pickProblemType(detectorResults, normalize) {
    if (!detectorResults || detectorResults.length === 0) return 'generic';
    for (const severity of SEVERITY_ORDER) {
      const match = detectorResults.find(r => r.severity === severity);
      if (match) return normalize(match.type);
    }
    return 'generic';
  }

  /**
   * Interpolate {{placeholders}} in a text string.
   */
  function _interpolate(text, vars) {
    if (!text) return '';
    const {
      name = '', site = '', business = '', sender = '',
      niche = '', finding = '', page = '', offer = '',
    } = vars;
    return text
      .replace(/\{\{name\}\}/g,     name)
      .replace(/\{\{site\}\}/g,     site || 'your site')
      .replace(/\{\{business\}\}/g, business || site || 'your site')
      .replace(/\{\{sender\}\}/g,   sender)
      .replace(/\{\{niche\}\}/g,    niche || 'your space')
      .replace(/\{\{finding\}\}/g,  finding || 'something worth fixing')
      .replace(/\{\{page\}\}/g,     page || 'the homepage')
      .replace(/\{\{offer\}\}/g,    offer || 'this');
  }

  function _nameToken(recipientName, namePrefix) {
    if (!recipientName || !recipientName.trim()) return '';
    return (namePrefix || ' ') + recipientName.trim();
  }

  function _isClicheIntro(text) {
    const lower = (text || '').toLowerCase();
    return CLICHE_INTRO_BLOCKLIST.some(p => lower.includes(p));
  }

  function _filterThematicPool(pool, theme, slot) {
    if (!pool || !theme || theme === 'general') return pool;
    const tagged = pool.filter(item => Array.isArray(item.themes) && item.themes.includes(theme));
    if (tagged.length > 0) return tagged;
    if (slot === 'intro') {
      const clean = pool.filter(item => !_isClicheIntro(item.text));
      if (clean.length > 0) return clean;
    }
    return pool;
  }

  function _formatCustomIssue(label, tone) {
    const txt = (label || '').trim();
    if (!txt) return '';
    const TC = window.Outreach?.ToneConfig;
    const base = TC?.getBaseTone ? TC.getBaseTone(tone) : 'professional';
    if (base === 'direct') return `One thing on {{site}}: ${txt.charAt(0).toLowerCase() + txt.slice(1)}.`;
    if (base === 'casual') return `Noticed something on {{site}} — ${txt.charAt(0).toLowerCase() + txt.slice(1)}.`;
    return `While reviewing {{site}}, I noticed ${txt.charAt(0).toLowerCase() + txt.slice(1)}.`;
  }

  function _pickCta(context, tone, templateTone, niche, vars, _pickClean, T, manualIssues) {
    const intent = context.ctaIntent || 'reply';
    const ctaAngle = context._contextualIssue?.ctaAngle;
    if (ctaAngle) {
      return _interpolate(ctaAngle, vars);
    }

    const intentPool = window.Outreach?.Config?.CTA_INTENT_POOLS?.[intent];
    if (intentPool?.length && (manualIssues?.length > 0 || context._forceIntentCta)) {
      const line = intentPool[Math.floor(Math.random() * intentPool.length)];
      return _interpolate(line, vars);
    }

    return _pickClean(T.CTAs, `cta_${tone}`);
  }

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
      niche: nicheIn   = C.DEFAULTS.niche,
      recipientName   = '',
      siteUrl         = '',
      businessName    = '',
      senderName      = '',
      manualIssues    = [],
      customIssues    = [],
      offerText       = '',
      ctaIntent       = 'reply',
      pagePath        = '',
    } = context;

    const normalize = C.normalizeProblemType || (t => t);
    const toneConfig   = TC.getPersona ? TC.getPersona(tone) : TC.getTone(tone);
    const templateTone = TC.getBaseTone ? TC.getBaseTone(tone) : tone;

    const personaOverrides = C.PERSONA_SLOT_OVERRIDES || {};
    const lengthConf       = C.LENGTH_VARIANTS[length] || C.LENGTH_VARIANTS.medium;
    const baseSlots        = (personaOverrides[tone] && personaOverrides[tone][length])
      ? personaOverrides[tone][length]
      : lengthConf.slots;

    const activeSlots = (RE && !personaOverrides[tone])
      ? RE.optionalDrop(baseSlots)
      : [...baseSlots];

    const niche = nicheIn || (siteUrl && C.inferNiche ? C.inferNiche(siteUrl) : '');
    const problemType = _pickProblemType(detectorResults, normalize);
    const problemTheme = C.getProblemTheme ? C.getProblemTheme(problemType) : 'general';
    const finding = C.getTopFinding ? C.getTopFinding(detectorResults) : '';

    const nameToken = _nameToken(recipientName, toneConfig.namePrefix);
    const vars = {
      name:     nameToken,
      site:     siteUrl     || 'your site',
      business: businessName || siteUrl || 'your site',
      sender:   senderName  || '',
      niche,
      finding,
      page:     pagePath || 'the homepage',
      offer:    offerText || '',
    };

    function _pick(pool, sessionKey, slotTheme) {
      if (!pool) return '';

      let candidates = R.filterItems(pool, tone, niche);
      if (candidates.length === 0) candidates = R.filterItems(pool, templateTone, niche);
      if (candidates.length === 0) candidates = pool;

      if (slotTheme) {
        const themed = _filterThematicPool(candidates, slotTheme, sessionKey.split('_')[0]);
        if (themed.length > 0) candidates = themed;
      }

      if (sessionKey.startsWith('intro_')) {
        const clean = candidates.filter(item => !_isClicheIntro(item.text));
        if (clean.length > 0) candidates = clean;
      }

      const item = R.antiRepeatPick(candidates, sessionKey);
      if (!item) return '';
      const interpolated = _interpolate(item.text, vars);
      return RE ? RE.applyVariation(interpolated, tone) : interpolated;
    }

    function _pickClean(pool, sessionKey, slotTheme) {
      if (!AC) return _pick(pool, sessionKey, slotTheme);
      let result = _pick(pool, sessionKey, slotTheme);
      let attempts = 0;
      while (attempts < MAX_CLICHE_RETRIES && !AC.isClean(result)) {
        result = _pick(pool, sessionKey, slotTheme);
        attempts++;
      }
      return result;
    }

    const picked = {};
    const skipTransition = ['blunt', 'minimal', 'founder', 'curious', 'low-pressure'].includes(tone);

    if (activeSlots.includes('intro')) {
      picked.intro = _pickClean(T.Intros, `intro_${tone}`, problemTheme);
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
        picked.compliment = RE ? RE.applyVariation(complimentText, tone) : complimentText;
        context._complimentSignals = {
          signalIds:        smart.signalIds,
          dominantCategory: smart.dominantCategory,
        };
      } else {
        picked.compliment = _pick(T.Compliments, `compliment_${tone}`);
      }
    }

    if (activeSlots.includes('observation')) {
      picked.observation = _pickClean(T.Observations, `observation_${tone}`, problemTheme);
    }

    if (activeSlots.includes('problem')) {
      const allIssueIds = [...(manualIssues || [])];
      const CB = window.Outreach?.ContextualBuilder;

      if (allIssueIds.length > 0 && CB) {
        const ctx = CB.build(allIssueIds, tone);
        if (ctx.observation) {
          let problemText = ctx.observation;
          if (ctx.supportingLine) problemText += ' ' + ctx.supportingLine;
          picked.problem = RE ? RE.applyVariation(problemText, tone) : problemText;
          context._contextualIssue = {
            dominantGroup:    ctx.dominantGroup,
            dominantCategory: ctx.dominantCategory,
            ctaAngle:         ctx.ctaAngle,
          };
        } else {
          picked.problem = _pickClean(T.Problems.generic, `problem_${tone}_generic`);
        }
      } else if (customIssues.length > 0) {
        const customText = customIssues
          .map(label => _formatCustomIssue(label, tone))
          .filter(Boolean)
          .join(' ');
        picked.problem = _interpolate(customText, vars);
        context._contextualIssue = { ctaAngle: null, dominantGroup: 'custom' };
      } else {
        const pool = T.Problems[problemType] || T.Problems.generic;
        picked.problem = _pickClean(pool, `problem_${tone}_${problemType}`);
      }
    }

    // Merge observation + problem for tighter medium/short flow
    if (picked.observation && picked.problem && length !== 'long' && problemTheme !== 'general') {
      const obs = picked.observation.trim();
      const prob = picked.problem.trim();
      if (obs && prob && !obs.toLowerCase().includes(prob.slice(0, 20).toLowerCase())) {
        picked.problem = `${obs} ${prob.charAt(0).toLowerCase()}${prob.slice(1)}`;
      }
      picked.observation = '';
      const obsIdx = activeSlots.indexOf('observation');
      if (obsIdx >= 0) activeSlots.splice(obsIdx, 1);
    }

    if (activeSlots.includes('transition') && !skipTransition) {
      const probLower = (picked.problem || '').toLowerCase();
      const alreadyFixable = probLower.includes('fix') || probLower.includes('quick win') || probLower.includes('straightforward');
      if (!alreadyFixable) {
        picked.transition = _pickClean(T.Transitions, `transition_${tone}`);
      }
    }

    if (activeSlots.includes('cta')) {
      context.ctaIntent = ctaIntent;
      picked.cta = _pickCta(context, tone, templateTone, niche, vars, _pickClean, T, manualIssues);
    }

    // Optional offer line before CTA (~15% when offer text provided)
    if (offerText && picked.cta && Math.random() < 0.35) {
      const offerLine = `I help with ${offerText} — thought this might be relevant.`;
      picked.transition = picked.transition
        ? `${picked.transition} ${offerLine}`
        : offerLine;
    }

    const sep = lengthConf.sep;

    const parts = activeSlots
      .map(slot => picked[slot])
      .filter(Boolean);

    let message = parts.join(sep);

    if (toneConfig.signoff) {
      message += '\n\n' + toneConfig.signoff;
      if (senderName) {
        message += '\n' + _interpolate(toneConfig.senderLine, vars);
      }
    } else if (senderName && toneConfig.senderLine) {
      message += '\n\n' + _interpolate(toneConfig.senderLine, vars);
    }

    if (IE) {
      message = IE.inject(message, tone);
    }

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
              const fresh = _pick(pool, `${slot}_${tone}_clichefix`, problemTheme);
              if (AC.isClean(fresh)) {
                picked[slot] = fresh;
                break;
              }
            }
          }
        }
      }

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

    const clicheResult = AC ? AC.score(message) : { score: 0, flags: [] };

    const isContextualized = !!(
      (manualIssues.length > 0 && context._contextualIssue?.dominantGroup) ||
      (customIssues.length > 0) ||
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

    if (RE) {
      const ps = RE.scorePersonalization(baseResult, context);
      baseResult.personalization = ps;
    }

    return baseResult;
  }

  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.TemplateEngine = { assemble, _pickProblemType, _interpolate };
  }

})();
