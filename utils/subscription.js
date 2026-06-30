/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — utils/subscription.js
   Unified Premium Access Module

   Single source of truth for determining whether a user has
   Unlimited access, regardless of whether it comes from an
   active Stripe subscription or referral-earned free days.

   ── Access is granted when ANY of the following is true ───
     1. Active Stripe subscription
        plan=unlimited_paid, subscription_status=active
     2. Stripe in grace period (payment failed, retrying)
        plan=unlimited_paid, subscription_status=past_due
     3. Stripe canceled but still within paid billing period
        plan=unlimited_paid, subscription_status=canceled,
        subscription_ends_at > now
     4. Active referral bonus
        plan=unlimited, bonus_expires_at > now

   ── Fallback chain ─────────────────────────────────────────
     When a Stripe subscription fully expires (canceled +
     subscription_ends_at passed), the system automatically
     falls back to any remaining referral bonus days.
     If no bonus remains → Free Plan.

   ── Stacking ───────────────────────────────────────────────
     Multiple referral rewards stack: each reward adds 14 days
     on top of the current bonus_expires_at, so two rewards
     yield 28 days, three yield 42 days, and so on.

   ── Storage keys used ──────────────────────────────────────
     le_plan                 'free' | 'unlimited' | 'unlimited_paid'
     le_plan_expires         ISO string — referral bonus expiry
     le_subscription_status  'active' | 'past_due' | 'canceled' | null
     le_subscription_ends_at ISO string — Stripe current_period_end
═══════════════════════════════════════════════════════════ */

'use strict';

window.Subscription = (() => {

  // ─── Storage keys ──────────────────────────────────────
  const KEYS = {
    PLAN:         'le_plan',                 // 'free' | 'unlimited' | 'unlimited_paid'
    BONUS_EXP:    'le_plan_expires',         // ISO string — referral bonus expiry
    SUB_STATUS:   'le_subscription_status',  // 'active' | 'past_due' | 'canceled' | 'lifetime' | null
    SUB_ENDS_AT:  'le_subscription_ends_at', // ISO string — Stripe period end
    LIFETIME:     'le_lifetime_access',      // true = one-time founder lifetime purchase
  };

  // Flat array — pass to _storageGet to ensure all fields are loaded
  const STORAGE_KEYS = Object.values(KEYS);

  // ─── Global unlock ────────────────────────────────────
  // All plan limits removed: every user has full Unlimited access,
  // regardless of stored plan / Stripe subscription / referral state.
  // The original plan-resolution logic below is preserved (and used as
  // a fallback) so this can be reverted by flipping this single flag.
  const UNLOCK_ALL = true;

  // ─── Pure access computation (no I/O) ─────────────────
  /**
   * Compute premium access state from raw chrome.storage data.
   * This is a pure function — no async I/O — so it can be called
   * directly inside an existing _storageGet callback.
   *
   * @param   {Object} data  Raw storage key→value map
   * @returns {AccessStatus}
   *
   * @typedef {Object} AccessStatus
   * @property {boolean}        hasAccess          — true = Unlimited features active
   * @property {'stripe'|'referral'|'free'} source — what is granting access
   * @property {string}         plan               — resolved effective plan
   * @property {string|null}    subscriptionStatus — Stripe status (or null)
   * @property {Date|null}      bonusExpiresAt     — referral bonus expiry (or null)
   * @property {number|null}    remainingDays      — bonus days left (or null)
   */
  function computeAccess(data) {
    // Global unlock — grant lifetime Unlimited access to everyone.
    if (UNLOCK_ALL) {
      return _result(true, 'stripe', 'unlimited_paid', 'lifetime', null, null);
    }

    const plan      = data[KEYS.PLAN]        || 'free';
    const bonusRaw  = data[KEYS.BONUS_EXP]   || null;
    const subStatus = data[KEYS.SUB_STATUS]  || null;
    const subEndRaw = data[KEYS.SUB_ENDS_AT] || null;
    const lifetime  = !!data[KEYS.LIFETIME];
    const now       = new Date();

    const bonusDate  = bonusRaw  ? new Date(bonusRaw)  : null;
    const subEndDate = subEndRaw ? new Date(subEndRaw) : null;

    // ── Path 0: Founder lifetime (never expires) ─────────
    if (lifetime || subStatus === 'lifetime') {
      return _result(true, 'stripe', 'unlimited_paid', 'lifetime', bonusDate, null);
    }

    // ── Path 1: Stripe subscription ──────────────────────
    if (plan === 'unlimited_paid') {

      // Active or in payment-retry grace period → full access
      if (subStatus === 'active' || subStatus === 'past_due') {
        return _result(true, 'stripe', plan, subStatus, bonusDate, null);
      }

      // Canceled but still within the paid billing window
      if (subStatus === 'canceled') {
        if (subEndDate && subEndDate > now) {
          return _result(true, 'stripe', plan, subStatus, bonusDate, null);
        }
        // Sub fully lapsed — fall back to referral bonus if still active
        if (bonusDate && bonusDate > now) {
          const days = _daysRemaining(bonusDate, now);
          return _result(true, 'referral', 'unlimited', subStatus, bonusDate, days);
        }
        // Nothing remaining → free
        return _result(false, 'free', 'free', subStatus, bonusDate, null);
      }

      // Unknown / null status (e.g. just upgraded, webhook not yet received)
      // Be optimistic — grant access until webhook clarifies
      return _result(true, 'stripe', plan, subStatus, bonusDate, null);
    }

    // ── Path 2: Referral bonus ────────────────────────────
    if (plan === 'unlimited') {
      if (bonusDate && bonusDate > now) {
        const days = _daysRemaining(bonusDate, now);
        return _result(true, 'referral', plan, null, bonusDate, days);
      }
      // Bonus expired → free
      return _result(false, 'free', 'free', null, bonusDate, null);
    }

    // ── Path 3: Free plan ─────────────────────────────────
    return _result(false, 'free', 'free', null, null, null);
  }

  function _daysRemaining(futureDate, now) {
    return Math.ceil((futureDate - now) / (1000 * 60 * 60 * 24));
  }

  function _result(hasAccess, source, plan, subStatus, bonusDate, remainingDays) {
    return {
      hasAccess,
      source,
      plan,
      subscriptionStatus: subStatus,
      bonusExpiresAt: bonusDate,
      remainingDays,
    };
  }

  /**
   * Whether Unlimited features are active.
   * Prefer AccessStatus from computeAccess/getStatus; also accepts raw storage
   * map (le_plan keys) or legacy plain plan strings.
   *
   * @param {AccessStatus|Object|string|null} accessOrData
   * @returns {boolean}
   */
  function isUnlimited(accessOrData) {
    if (UNLOCK_ALL) return true;
    if (accessOrData == null) return false;
    if (typeof accessOrData === 'object' && 'hasAccess' in accessOrData) {
      return !!accessOrData.hasAccess;
    }
    if (typeof accessOrData === 'string') {
      return (
        accessOrData === 'pro' ||
        accessOrData === 'unlimited' ||
        accessOrData === 'unlimited_paid'
      );
    }
    return computeAccess(accessOrData).hasAccess;
  }

  /**
   * Local history retention window (days) for Free vs Unlimited.
   * Reads HISTORY_*_DAYS from window.Config when available.
   * Returns 0 for Unlimited (no day-based cap).
   *
   * @param {boolean} hasAccess  From AccessStatus.hasAccess
   * @returns {number}  Days to keep, or 0 = unlimited local retention
   */
  function getHistoryRetentionDays(hasAccess) {
    const cfg = typeof window !== 'undefined' ? window.Config : null;
    if (cfg) {
      return hasAccess ? cfg.HISTORY_PAID_DAYS : cfg.HISTORY_FREE_DAYS;
    }
    return hasAccess ? 0 : 14;
  }

  /**
   * Filter history sessions to the plan retention window.
   * maxDays 0 or negative = no date filter (Unlimited local history).
   *
   * @param {object[]} sessions
   * @param {number}   maxDays  From getHistoryRetentionDays()
   * @returns {object[]}
   */
  function filterSessionsByRetention(sessions, maxDays) {
    const list = Array.isArray(sessions) ? sessions : [];
    if (!maxDays || maxDays <= 0) return list;
    const cutoff = Date.now() - maxDays * 24 * 60 * 60 * 1000;
    return list.filter(s => {
      const t = s.createdAt ? new Date(s.createdAt).getTime() : 0;
      return t >= cutoff;
    });
  }

  /**
   * Apply Free-plan row cap for CSV / HubSpot exports.
   * Unlimited returns all contacts unchanged.
   *
   * @param {object[]} emailContacts
   * @param {object[]} phoneContacts
   * @param {boolean}  unlimited  From AccessStatus.hasAccess
   * @returns {{ emailContacts: object[], phoneContacts: object[], capped: boolean, total: number, exported: number, limit: number }}
   */
  function capExportContacts(emailContacts, phoneContacts, unlimited) {
    const emails = emailContacts || [];
    const phones = phoneContacts || [];
    const limit  = window.Config?.FREE_CSV_EXPORT_LIMIT ?? 25;

    if (unlimited) {
      return {
        emailContacts: emails,
        phoneContacts: phones,
        capped: false,
        total: emails.length,
        exported: emails.length,
        limit,
      };
    }

    const total = emails.length;
    if (total <= limit) {
      return {
        emailContacts: emails,
        phoneContacts: phones,
        capped: false,
        total,
        exported: total,
        limit,
      };
    }

    const emailSlice = emails.slice(0, limit);
    const urlSet     = new Set(emailSlice.map(e => e.sourceUrl));
    const phoneSlice = phones.filter(p => urlSet.has(p.sourceUrl));

    return {
      emailContacts: emailSlice,
      phoneContacts: phoneSlice,
      capped: true,
      total,
      exported: limit,
      limit,
    };
  }

  // ─── Async helpers ────────────────────────────────────
  /**
   * Read all subscription-related fields from storage and return
   * the full computed AccessStatus object.
   */
  async function getStatus() {
    const data = await _read(STORAGE_KEYS);
    return computeAccess(data);
  }

  /**
   * Quick boolean: does this user currently have Unlimited access?
   */
  async function hasAccess() {
    const status = await getStatus();
    return status.hasAccess;
  }

  /**
   * Persist server-returned plan data to local storage.
   * Call this after any Edge Function response that includes plan fields.
   *
   * Accepted fields on serverData:
   *   plan                — 'free' | 'unlimited' | 'unlimited_paid'
   *   bonusExpiresAt      — ISO string or null
   *   subscriptionStatus  — 'active' | 'past_due' | 'canceled' | null
   *   subscriptionEndsAt  — ISO string or null
   */
  async function syncFromServer(serverData) {
    if (!serverData) return;

    const update = {};

    if (serverData.plan !== undefined) {
      update[KEYS.PLAN] = serverData.plan;
    }

    if (serverData.bonusExpiresAt !== undefined) {
      // Write value (or remove key if null to avoid stale dates)
      update[KEYS.BONUS_EXP] = serverData.bonusExpiresAt || null;
    }

    if (serverData.subscriptionStatus !== undefined) {
      update[KEYS.SUB_STATUS] = serverData.subscriptionStatus;
    }

    if (serverData.subscriptionEndsAt !== undefined) {
      update[KEYS.SUB_ENDS_AT] = serverData.subscriptionEndsAt;
    }

    if (serverData.lifetimeAccess !== undefined) {
      update[KEYS.LIFETIME] = !!serverData.lifetimeAccess;
    }

    if (Object.keys(update).length > 0) {
      await _write(update);
    }
  }

  // ─── Storage helpers (mirrors referral.js pattern) ────
  function _read(keys) {
    return new Promise(resolve => {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        chrome.storage.local.get(keys, resolve);
      } else {
        const r = {};
        keys.forEach(k => {
          const v = localStorage.getItem(k);
          if (v !== null) {
            try { r[k] = JSON.parse(v); } catch { r[k] = v; }
          }
        });
        resolve(r);
      }
    });
  }

  function _write(obj) {
    return new Promise(resolve => {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        // Filter out null values — chrome.storage.local.set ignores null-ish write,
        // so explicitly remove keys that should be cleared.
        const toSet    = {};
        const toRemove = [];
        Object.entries(obj).forEach(([k, v]) => {
          if (v === null || v === undefined) toRemove.push(k);
          else toSet[k] = v;
        });
        const writes = [];
        if (Object.keys(toSet).length)  writes.push(new Promise((r, rej) => chrome.storage.local.set(toSet, () => chrome.runtime.lastError ? rej(new Error(chrome.runtime.lastError.message)) : r())));
        if (toRemove.length)            writes.push(new Promise(r => chrome.storage.local.remove(toRemove, r)));
        Promise.all(writes).then(() => resolve()).catch(err => { console.error('[subscription] write failed:', err.message); resolve(); });
      } else {
        Object.entries(obj).forEach(([k, v]) => {
          if (v === null || v === undefined) localStorage.removeItem(k);
          else localStorage.setItem(k, JSON.stringify(v));
        });
        resolve();
      }
    });
  }

  // ─── Public API ───────────────────────────────────────
  return {
    /** Storage key constants — import into any module that needs them */
    KEYS,
    /** Flat array of all storage keys — spread into _storageGet calls */
    STORAGE_KEYS,
    /** Pure sync function — call inside existing storage callbacks */
    computeAccess,
    /** True when Unlimited features are active (AccessStatus, storage map, or legacy string) */
    isUnlimited,
    /** History retention days — Free vs Unlimited (uses Config.HISTORY_*_DAYS) */
    getHistoryRetentionDays,
    /** Filter le_history sessions to the plan window (0 = no cap) */
    filterSessionsByRetention,
    /** Cap export row count for Free plan (CSV / HubSpot) */
    capExportContacts,
    /** Async — reads storage and returns full AccessStatus */
    getStatus,
    /** Async — quick boolean check */
    hasAccess,
    /** Async — write server response fields to local storage */
    syncFromServer,
  };

})();
