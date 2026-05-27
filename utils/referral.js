/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — utils/referral.js
   Referral Tracking System — Extension Client Module

   Depends on:  window.Config       (utils/config.js — loads first)
                window.Subscription (utils/subscription.js)

   ── How it works ────────────────────────────────────────────
   • Each install gets a unique `installId` (UUID in chrome.storage)
   • On first popup open, user is registered → receives a referral_code
   • Referral link: <WEBSITE_URL>/?ref=<code>
   • When a referred user pays → referrer gets REFERRAL_BONUS_DAYS free days
   • Stats are fetched from Supabase and cached for STATS_CACHE_TTL_MS

   ── Abuse prevention (enforced server-side) ─────────────────
   • One referral event per (referrer, referred) pair (DB UNIQUE constraint)
   • Self-referral blocked server-side
   • First-touch attribution only (referred_by set once, never overwritten)
   • Rewards granted exactly once per conversion (reward_granted flag)
   • Paying subscribers (unlimited_paid) are never downgraded

   ── Network resilience ──────────────────────────────────────
   • All API calls retry up to MAX_RETRIES times with exponential backoff
   • Non-critical calls (trackInstall) fail silently and are retried on
     next popup open via the PENDING_REF flag
   • Stats are served from stale cache on network failure
═══════════════════════════════════════════════════════════ */

'use strict';

// ─── Storage keys ──────────────────────────────────────────
const _K = {
  INSTALL_ID:   'le_install_id',          // Persistent UUID for this install
  REF_CODE:     'le_referral_code',       // This user's referral code
  REFERRED_BY:  'le_referred_by',         // Code of who referred this user
  PENDING_REF:  'le_referred_by_pending', // true = trackInstall not yet sent
  STATS_CACHE:  'le_ref_stats_cache',     // { data, fetchedAt }
};

// ─── Retry config ──────────────────────────────────────────
const MAX_RETRIES   = 2;
const BASE_DELAY_MS = 500; // doubles each retry: 500ms → 1000ms

// ─── Storage helpers ───────────────────────────────────────

function _get(keys) {
  return new Promise(resolve => {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.get(keys, resolve);
    } else {
      const r = {};
      keys.forEach(k => {
        const v = localStorage.getItem(k);
        if (v !== null) try { r[k] = JSON.parse(v); } catch { r[k] = v; }
      });
      resolve(r);
    }
  });
}

function _set(obj) {
  return new Promise(resolve => {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.set(obj, resolve);
    } else {
      Object.entries(obj).forEach(([k, v]) => {
        if (v === null || v === undefined) localStorage.removeItem(k);
        else localStorage.setItem(k, JSON.stringify(v));
      });
      resolve();
    }
  });
}

// ─── Get or create the persistent install ID ───────────────

async function _installId() {
  const d = await _get([_K.INSTALL_ID]);
  if (d[_K.INSTALL_ID]) return d[_K.INSTALL_ID];

  const id =
    (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
          const r = (Math.random() * 16) | 0;
          return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
        });

  await _set({ [_K.INSTALL_ID]: id });
  return id;
}

// ─── Config guard ──────────────────────────────────────────

function _assertConfigured(fnName) {
  const cfg = window.Config;
  if (!cfg || !cfg.isConfigured) {
    throw new Error(
      `[Referral] ${fnName}: Supabase not configured. ` +
      'Set SUPABASE_URL and SUPABASE_ANON_KEY in utils/config.js'
    );
  }
}

// ─── Core API call (single attempt) ───────────────────────

async function _apiOnce(action, payload = {}) {
  const cfg  = window.Config;
  const resp = await fetch(cfg.REFERRAL_FUNCTION_URL, {
    method:  'POST',
    headers: {
      'Content-Type':  'application/json',
      'Authorization': `Bearer ${cfg.SUPABASE_ANON_KEY}`,
      'apikey':        cfg.SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ action, ...payload }),
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => `HTTP ${resp.status}`);
    const err  = new Error(`Referral API error (${resp.status}): ${text}`);
    err.status = resp.status;
    throw err;
  }

  return resp.json();
}

// ─── API call with exponential-backoff retry ───────────────
// Does NOT retry 4xx client errors — they won't change on retry.

async function _api(action, payload = {}) {
  _assertConfigured(`_api(${action})`);

  let lastError;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await _apiOnce(action, payload);
    } catch (err) {
      lastError = err;
      const status = err.status || 0;
      if (status >= 400 && status < 500) throw err; // client error — don't retry
      if (attempt < MAX_RETRIES) {
        await new Promise(r => setTimeout(r, BASE_DELAY_MS * Math.pow(2, attempt)));
      }
    }
  }

  throw lastError;
}

// ─── Checkout / Verify / Cancel API calls ─────────────────
// Separate helpers because they hit different Edge Function URLs.

async function _postJson(url, payload) {
  _assertConfigured(`_postJson(${url})`);
  const cfg = window.Config;

  let lastError;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const resp = await fetch(url, {
        method:  'POST',
        headers: {
          'Content-Type':  'application/json',
          'apikey':        cfg.SUPABASE_ANON_KEY,
          'Authorization': `Bearer ${cfg.SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify(payload),
      });

      const result = await resp.json();

      if (!resp.ok) {
        const err     = new Error(result.error || `HTTP ${resp.status}`);
        err.status    = resp.status;
        err.errorCode = result.error;
        throw err;
      }

      return result;
    } catch (err) {
      lastError = err;
      const status = err.status || 0;
      if (status >= 400 && status < 500) throw err;
      if (attempt < MAX_RETRIES) {
        await new Promise(r => setTimeout(r, BASE_DELAY_MS * Math.pow(2, attempt)));
      }
    }
  }

  throw lastError;
}

// ═══════════════════════════════════════════════════════════
//  PUBLIC API
// ═══════════════════════════════════════════════════════════

/**
 * Register this install with the referral system.
 * Creates the user record if it doesn't exist.
 * Returns { referralCode, plan, bonusExpiresAt, subscriptionStatus,
 *           subscriptionEndsAt, remainingBonusDays }
 * Sends any pending referral attribution captured on install.
 * Syncs plan state via window.Subscription.syncFromServer.
 * Safe to call multiple times (idempotent).
 */
async function register(options = {}) {
  const installId = await _installId();
  const stored    = await _get([_K.REFERRED_BY, _K.PENDING_REF]);

  // Get Google email for Stripe customer matching (optional)
  let email = options.email || null;
  if (!email) {
    try {
      const g = await _get(['le_google_email']);
      email = g.le_google_email || null;
    } catch (_) {}
  }

  const result = await _api('register', {
    installId,
    email,
    referredBy: stored[_K.REFERRED_BY] || null,
  });

  if (result.referralCode) {
    await _set({ [_K.REF_CODE]: result.referralCode });
  }

  if (window.Subscription?.syncFromServer) {
    await window.Subscription.syncFromServer(result);
  }

  // Deliver pending attribution if not yet sent
  if (stored[_K.REFERRED_BY] && stored[_K.PENDING_REF]) {
    try {
      await _api('trackInstall', {
        referrerCode: stored[_K.REFERRED_BY],
        newInstallId: installId,
      });
      await _set({ [_K.PENDING_REF]: false });
    } catch (_) {
      // Non-critical — retried on next popup open
    }
  }

  return result;
}

/**
 * Record a referral install attribution.
 * Called from background.js on first install when a ?ref= code is detected.
 * Persists the code locally first so register() can use it even if API is down.
 */
async function trackInstall(referrerCode) {
  if (!referrerCode || typeof referrerCode !== 'string') return;

  await _set({
    [_K.REFERRED_BY]: referrerCode,
    [_K.PENDING_REF]: true,
  });

  try {
    const installId = await _installId();
    await _api('trackInstall', { referrerCode, newInstallId: installId });
    await _set({ [_K.PENDING_REF]: false });
  } catch (_) {
    // register() will retry on next popup open
  }
}

/**
 * Fetch referral stats for the current user.
 * Returns { referralCode, plan, bonusExpiresAt, subscriptionStatus,
 *           subscriptionEndsAt, remainingBonusDays,
 *           stats: { invited, installs, paid, freeDays } }
 * Served from local cache for STATS_CACHE_TTL_MS.
 * On network failure returns stale cache rather than throwing.
 */
async function getStats() {
  const installId  = await _installId();
  const storedRef  = await _get([_K.REFERRED_BY]);
  const referredBy = storedRef[_K.REFERRED_BY] || null;

  const cached = await _get([_K.STATS_CACHE]);
  const cache  = cached[_K.STATS_CACHE];
  const ttl    = window.Config?.STATS_CACHE_TTL_MS ?? 5 * 60 * 1000;

  if (cache?.fetchedAt && (Date.now() - cache.fetchedAt) < ttl) {
    return cache.data;
  }

  let result;
  try {
    result = await _api('getStats', { installId, referredBy });
  } catch (err) {
    if (cache?.data) {
      console.warn('[Referral] getStats network error — serving stale cache:', err.message);
      return cache.data;
    }
    throw err;
  }

  if (result.referralCode) {
    await _set({ [_K.REF_CODE]: result.referralCode });
  }

  if (window.Subscription?.syncFromServer) {
    await window.Subscription.syncFromServer(result);
  }

  await _set({ [_K.STATS_CACHE]: { data: result, fetchedAt: Date.now() } });

  return result;
}

/**
 * Get the referral link for this user.
 * Returns: <WEBSITE_URL>/?ref=<code>
 */
async function getLink() {
  const stored = await _get([_K.REF_CODE]);
  let code     = stored[_K.REF_CODE];

  if (!code) {
    try {
      const result = await register();
      code = result.referralCode;
    } catch (_) {
      return null; // caller should show error instead of a broken link
    }
  }

  return (window.Config?.WEBSITE_URL ?? 'https://leadexcavator.com') + `/?ref=${code}`;
}

/**
 * Clear the stats cache so the next getStats() call fetches fresh data.
 */
async function invalidateCache() {
  await _set({ [_K.STATS_CACHE]: null, le_early_adopter_cache: null });
}

/**
 * Check if the user currently has any active premium access.
 */
async function isBonusActive() {
  return window.Subscription?.hasAccess() ?? false;
}

/**
 * Return a human-readable label describing the user's current plan state.
 * Examples: "Unlimited — Active subscription" / "Bonus expires in 12 days" / null
 */
async function bonusExpiryLabel() {
  if (!window.Subscription?.getStatus) return null;

  const status = await window.Subscription.getStatus();
  if (!status.hasAccess) return null;

  if (status.source === 'stripe') {
    const sub = status.subscriptionStatus;
    if (sub === 'active')   return 'Unlimited — Active subscription';
    if (sub === 'past_due') return 'Unlimited — Payment pending';
    if (sub === 'canceled') {
      if (status.bonusExpiresAt && status.remainingDays) {
        const d = status.remainingDays;
        return d === 1
          ? 'Subscription ended — Bonus expires tomorrow'
          : `Subscription ended — Bonus expires in ${d} day${d !== 1 ? 's' : ''}`;
      }
      return 'Unlimited — Subscription ending soon';
    }
    return 'Unlimited — Active subscription';
  }

  // Referral bonus
  const days = status.remainingDays;
  if (!days || days <= 0) return 'Bonus expired';
  if (days === 1)          return 'Bonus expires tomorrow';
  return `Bonus expires in ${days} day${days !== 1 ? 's' : ''}`;
}

/**
 * Create a Stripe Checkout Session for the PRO (Unlimited) plan.
 * Returns the hosted checkout URL for the caller to open in a new tab.
 * Throws with .errorCode === 'already_subscribed' if user already subscribed.
 *
 * @param   {Object} [opts]
 * @param   {'monthly'|'yearly'} [opts.billingInterval='monthly']
 * @returns {Promise<string>}  Stripe Checkout URL
 */
async function createCheckout(opts = {}) {
  let billingInterval = 'monthly';
  if (opts.billingInterval === 'yearly') billingInterval = 'yearly';
  else if (opts.billingInterval === 'lifetime') billingInterval = 'lifetime';

  let planTier = opts.planTier === 'founder' ? 'founder' : opts.planTier === 'standard' ? 'standard' : null;
  if (!planTier) {
    try {
      const ea = await getEarlyAdopterStatus();
      planTier = ea.available ? 'founder' : 'standard';
    } catch (_) {
      planTier = 'standard';
    }
  }

  if (planTier === 'founder' && billingInterval === 'yearly') {
    billingInterval = 'monthly';
  }

  const installId = await _installId();

  let email = null;
  try {
    if (typeof chrome !== 'undefined' && chrome.identity?.getProfileUserInfo) {
      const identity = await chrome.identity.getProfileUserInfo({ accountStatus: 'ANY' });
      if (identity?.email) email = identity.email;
    }
  } catch (_) {}

  if (!email) {
    try {
      const g = await _get(['le_google_email']);
      email = g.le_google_email || null;
    } catch (_) {}
  }

  const result = await _postJson(window.Config.CHECKOUT_FUNCTION_URL, {
    installId, email, billingInterval, planTier,
  });
  if (!result.url) throw new Error('No checkout URL returned from server');
  return result.url;
}

/**
 * Fetch early-adopter deal availability (paid users only count toward cap).
 * Cached for STATS_CACHE_TTL_MS.
 *
 * @returns {Promise<{ available: boolean, paidCount: number, cap: number, spotsLeft: number }>}
 */
async function getEarlyAdopterStatus(forceRefresh = false) {
  const cfg = window.Config;
  const ttl = cfg?.STATS_CACHE_TTL_MS ?? 60000;
  const cacheKey = 'le_early_adopter_cache';

  if (!forceRefresh) {
    try {
      const cached = await _get([cacheKey]);
      const entry = cached[cacheKey];
      if (entry?.data && (Date.now() - entry.fetchedAt) < ttl) {
        return entry.data;
      }
    } catch (_) {}
  }

  const data = await _api('getEarlyAdopterStatus', {});
  await _set({ [cacheKey]: { data, fetchedAt: Date.now() } });
  return data;
}

/**
 * Verify a Stripe Checkout Session after the success redirect.
 * Syncs updated plan state to local storage.
 *
 * @param   {string} sessionId  The Stripe session_id from the success URL
 * @returns {Promise<Object>}   Updated plan state
 */
async function verifyCheckoutSession(sessionId) {
  if (!sessionId) throw new Error('sessionId is required');
  const installId = await _installId();
  const result    = await _postJson(
    window.Config.VERIFY_SESSION_URL,
    { sessionId, installId }
  );
  if (window.Subscription?.syncFromServer) {
    await window.Subscription.syncFromServer(result);
  }
  return result;
}

/**
 * Cancel the active Stripe subscription (at period end — user keeps access until then).
 * Syncs updated plan state to local storage.
 *
 * @returns {Promise<Object>}  Updated plan state with subscriptionEndsAt
 */
async function cancelSubscription() {
  const installId = await _installId();
  const result    = await _postJson(
    window.Config.CANCEL_SUBSCRIPTION_URL,
    { installId }
  );
  if (window.Subscription?.syncFromServer) {
    await window.Subscription.syncFromServer(result);
  }
  return result;
}

// ─── Export ────────────────────────────────────────────────

window.Referral = {
  register,
  trackInstall,
  getStats,
  getLink,
  createCheckout,
  getEarlyAdopterStatus,
  verifyCheckoutSession,
  cancelSubscription,
  invalidateCache,
  isBonusActive,
  bonusExpiryLabel,

  // Read-only derived from Config — used by background.js
  get websiteUrl() { return window.Config?.WEBSITE_URL ?? ''; },
};
