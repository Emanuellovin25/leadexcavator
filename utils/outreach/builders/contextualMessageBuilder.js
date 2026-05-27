/**
 * Lead Excavator — Contextual Message Builder
 * utils/outreach/builders/contextualMessageBuilder.js
 *
 * Intelligence layer between selected issue IDs and final outreach generation.
 * Transforms raw issue selections into naturally written contextual observations.
 *
 * Pipeline:
 *   1. Resolve issue metadata from IssueDefinitions
 *   2. Group issues by mergeGroup
 *   3. Determine dominant group (highest severity, most issues)
 *   4. Select merged observation (if 2+ in same group) or per-issue observation
 *   5. Select supporting line and CTA angle from dominant issue
 *   6. Return { observation, supportingLine, ctaAngle, dominantCategory }
 *
 * Usage (called by TemplateEngine):
 *   const ctx = window.Outreach.ContextualBuilder.build(issueIds, tone);
 *   ctx.observation    — primary contextual sentence (replaces problem slot)
 *   ctx.supportingLine — optional follow-up line (null if not used)
 *   ctx.ctaAngle       — angle hint for CTA slot
 *   ctx.dominantGroup  — mergeGroup key of the dominant cluster
 *
 * Dependencies: IssueDefinitions, IssueContextTemplates, IssueMergeGroups
 * Must load AFTER those three config files.
 */

'use strict';

(function () {

  // ── Anti-repeat tracking per session ─────────────────────────
  // Tracks recently used observations to prevent repetition within a session.
  const _usedObservations = new Set();
  const MAX_USED_CACHE    = 20;

  // ── Severity weights for group dominance scoring ─────────────
  const SEVERITY_WEIGHT = { high: 3, medium: 2, low: 1 };

  /**
   * Pick a random item from an array, preferring items not in the used cache.
   * Falls back to any item if all have been used.
   *
   * @param {string[]} pool
   * @returns {string}
   */
  function _antiRepeatPick(pool) {
    if (!pool || pool.length === 0) return '';
    const fresh = pool.filter(t => !_usedObservations.has(t));
    const pick  = fresh.length > 0
      ? fresh[Math.floor(Math.random() * fresh.length)]
      : pool[Math.floor(Math.random() * pool.length)];

    _usedObservations.add(pick);
    if (_usedObservations.size > MAX_USED_CACHE) {
      // Remove oldest entry
      const first = _usedObservations.values().next().value;
      _usedObservations.delete(first);
    }
    return pick;
  }

  /**
   * Pick a random item from array (no anti-repeat — used for supporting lines).
   * @param {string[]} arr
   * @returns {string|null}
   */
  function _randomPick(arr) {
    if (!arr || arr.length === 0) return null;
    return arr[Math.floor(Math.random() * arr.length)];
  }

  /**
   * Score a merge group cluster to determine dominance.
   * Weighs: total severity of issues + count of issues in group.
   *
   * @param {string[]} issueIds — all issue ids in this group
   * @param {object}   defs     — ISSUE_DEFINITIONS map
   * @returns {number}
   */
  function _clusterScore(issueIds, defs) {
    return issueIds.reduce((sum, id) => {
      const def = defs[id];
      return sum + (def ? (SEVERITY_WEIGHT[def.severity] || 1) : 1);
    }, 0);
  }

  /**
   * Resolve tone-keyed array from a template object.
   * Falls back to 'professional' if the requested tone isn't defined.
   *
   * @param {object} toneMap — { professional: [], casual: [], ... }
   * @param {string} tone
   * @returns {string[]}
   */
  function _resolveTone(toneMap, tone) {
    if (!toneMap) return [];
    return toneMap[tone] || toneMap['professional'] || [];
  }

  /**
   * Build a contextual payload from selected issue IDs.
   *
   * @param {string[]} issueIds — ids from issueCategories.js (not labels)
   * @param {string}   tone     — 'professional' | 'casual' | 'direct' | 'friendly'
   *
   * @returns {{
   *   observation:    string,
   *   supportingLine: string|null,
   *   ctaAngle:       string|null,
   *   dominantGroup:  string|null,
   *   dominantCategory: string|null
   * }}
   */
  function build(issueIds, tone) {
    const defs      = window.Outreach?.IssueDefinitions;
    const templates = window.Outreach?.IssueContextTemplates;
    const groups    = window.Outreach?.IssueMergeGroups;

    // Map persona id → baseTone for template-keyed lookups.
    const TC = window.Outreach?.ToneConfig;
    const resolvedTone = (TC?.getBaseTone ? TC.getBaseTone(tone) : tone) || 'professional';

    // Fallback if dependencies missing
    if (!defs || !templates || !groups) {
      return {
        observation:      '',
        supportingLine:   null,
        ctaAngle:         null,
        dominantGroup:    null,
        dominantCategory: null,
      };
    }

    // ── 1. Filter to known issue ids ──────────────────────────
    const known = issueIds.filter(id => defs[id]);

    if (known.length === 0) {
      return {
        observation:      '',
        supportingLine:   null,
        ctaAngle:         null,
        dominantGroup:    null,
        dominantCategory: null,
      };
    }

    // ── 2. Bucket issues by mergeGroup ────────────────────────
    const groupBuckets = {}; // { groupKey: [issueId, ...] }

    known.forEach(id => {
      const mg = defs[id].mergeGroup;
      if (mg) {
        if (!groupBuckets[mg]) groupBuckets[mg] = [];
        groupBuckets[mg].push(id);
      }
    });

    // ── 3. Find dominant group ────────────────────────────────
    // Score each group, pick highest. Ties go to highest issue count.
    let dominantGroup      = null;
    let dominantGroupIds   = [];
    let bestScore          = -1;

    for (const [gKey, ids] of Object.entries(groupBuckets)) {
      const score = _clusterScore(ids, defs);
      if (score > bestScore || (score === bestScore && ids.length > dominantGroupIds.length)) {
        bestScore        = score;
        dominantGroup    = gKey;
        dominantGroupIds = ids;
      }
    }

    // ── 4. Determine primary issue (drives CTA + supporting) ──
    // Within the dominant group, pick the highest-severity issue.
    // If multiple same severity, use the merge group's primaryIssues ordering.
    const groupDef    = groups[dominantGroup];
    const primaryList = groupDef?.primaryIssues || [];

    let primaryIssue = dominantGroupIds.find(id => primaryList.includes(id));
    if (!primaryIssue) {
      // Fall back: highest severity in group
      const sorted = [...dominantGroupIds].sort((a, b) =>
        (SEVERITY_WEIGHT[defs[b]?.severity] || 1) - (SEVERITY_WEIGHT[defs[a]?.severity] || 1)
      );
      primaryIssue = sorted[0] || known[0];
    }

    // ── 5. Pick observation ───────────────────────────────────
    // If 2+ issues in dominant group → use merged group observation.
    // Otherwise → use individual issue template.
    let observationPool;

    if (dominantGroupIds.length >= 2 && groupDef?.mergedObservations) {
      observationPool = _resolveTone(groupDef.mergedObservations, resolvedTone);
    } else {
      const tmpl = templates[primaryIssue];
      observationPool = tmpl
        ? _resolveTone(tmpl.contextualObservations, resolvedTone)
        : [];
    }

    const observation = _antiRepeatPick(observationPool);

    // ── 6. Pick supporting line (probabilistic — ~60% chance) ─
    // Always from the primary issue's own templates.
    // Uses anti-repeat to avoid the same line across regenerations.
    let supportingLine = null;
    if (Math.random() < 0.60) {
      const tmpl = templates[primaryIssue];
      if (tmpl?.supportingLines?.length > 0) {
        supportingLine = _antiRepeatPick(tmpl.supportingLines);
      }
    }

    // ── 7. Pick CTA angle ─────────────────────────────────────
    const ctaTmpl = templates[primaryIssue];
    const ctaAngle = ctaTmpl?.ctaAngles?.length > 0
      ? _randomPick(ctaTmpl.ctaAngles)
      : null;

    // ── 8. Dominant category (for scoring/analytics) ──────────
    const dominantCategory = defs[primaryIssue]?.category || null;

    return {
      observation,
      supportingLine,
      ctaAngle,
      dominantGroup,
      dominantCategory,
    };
  }

  /**
   * Clear the anti-repeat session cache.
   * Call between test runs or when explicitly resetting.
   */
  function clearCache() {
    _usedObservations.clear();
  }

  // ── Expose ───────────────────────────────────────────────────
  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.ContextualBuilder = { build, clearCache };
  }

})();
