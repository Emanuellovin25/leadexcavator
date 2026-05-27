/**
 * Lead Excavator — Outreach Randomizer
 * utils/outreach/generators/randomizer.js
 *
 * Weighted random selection + anti-repeat logic.
 * Pure utility — no DOM, no storage dependencies.
 */

'use strict';

(function () {

  // In-memory anti-repeat state per session key
  // key → Set of recently used indices
  const _usedSets = {};
  const MAX_HISTORY = 5; // how many recent picks to remember per key

  /**
   * Pick one item from an array using weight field.
   * Items without weight default to weight=1.
   *
   * @param {Array<{weight?: number}>} items
   * @returns {*} selected item
   */
  function weightedPick(items) {
    if (!items || items.length === 0) return null;
    if (items.length === 1) return items[0];

    const totalWeight = items.reduce((sum, item) => sum + (item.weight || 1), 0);
    let rand = Math.random() * totalWeight;

    for (const item of items) {
      rand -= (item.weight || 1);
      if (rand <= 0) return item;
    }
    return items[items.length - 1];
  }

  /**
   * Pick one item using weighted selection, avoiding recently used indices.
   * Falls back to full pool if all items have been recently used.
   *
   * @param {Array<{weight?: number}>} items  — source pool
   * @param {string} sessionKey               — namespaces the used-set (e.g. 'intro')
   * @returns {*} selected item
   */
  function antiRepeatPick(items, sessionKey) {
    if (!items || items.length === 0) return null;

    const key = sessionKey || 'default';
    if (!_usedSets[key]) _usedSets[key] = [];

    const used = _usedSets[key];

    // Build candidate pool excluding recently used indices
    let candidates = items
      .map((item, idx) => ({ item, idx }))
      .filter(({ idx }) => !used.includes(idx));

    // Degrade gracefully: if pool exhausted, use full set
    if (candidates.length === 0) {
      candidates = items.map((item, idx) => ({ item, idx }));
      _usedSets[key] = []; // reset history
    }

    // Weighted pick from candidates
    const totalWeight = candidates.reduce((sum, c) => sum + (c.item.weight || 1), 0);
    let rand = Math.random() * totalWeight;
    let chosen = candidates[candidates.length - 1];

    for (const c of candidates) {
      rand -= (c.item.weight || 1);
      if (rand <= 0) { chosen = c; break; }
    }

    // Record usage
    used.push(chosen.idx);
    if (used.length > MAX_HISTORY) used.shift();

    return chosen.item;
  }

  /**
   * Filter items by tone and niche before picking.
   * Items with empty tones[] or niches[] arrays match everything.
   *
   * @param {Array} items
   * @param {string} tone   — e.g. 'professional'
   * @param {string} niche  — e.g. 'saas'
   * @returns {Array} filtered items
   */
  function filterItems(items, tone, niche) {
    if (!items) return [];
    return items.filter(item => {
      const toneMatch  = !item.tones  || item.tones.length  === 0 || item.tones.includes(tone);
      const nicheMatch = !item.niches || item.niches.length === 0 || item.niches.includes(niche);
      return toneMatch && nicheMatch;
    });
  }

  /**
   * Convenience: filter then anti-repeat pick.
   *
   * @param {Array}  items
   * @param {string} tone
   * @param {string} niche
   * @param {string} sessionKey
   * @returns {*}
   */
  function filteredPick(items, tone, niche, sessionKey) {
    const filtered = filterItems(items, tone, niche);
    // Fall back to tone-only filter, then unfiltered if nothing matched
    const pool = filtered.length > 0
      ? filtered
      : (filterItems(items, tone, '') || items);
    return antiRepeatPick(pool.length > 0 ? pool : items, sessionKey);
  }

  /**
   * Reset all anti-repeat history (useful for testing or new sessions).
   */
  function resetHistory() {
    Object.keys(_usedSets).forEach(k => delete _usedSets[k]);
  }

  // ── Expose ────────────────────────────────────────────────
  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.Randomizer = {
      weightedPick,
      antiRepeatPick,
      filterItems,
      filteredPick,
      resetHistory,
    };
  }

})();
