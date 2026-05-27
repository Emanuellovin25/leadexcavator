/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — utils/cms.js
   CMS Content Loader

   Fetches editable UI text from the Supabase cms_content table.
   Falls back to built-in defaults if the fetch fails or times out.

   Usage:
     await CMS.load();         // call once on startup
     CMS.get('pricing.monthly_price')   // → '$9.99/mo'
     CMS.get('banner.limit_reached')    // → '...'

   The content is cached in memory for the session and in
   chrome.storage.local for 1 hour between extension restarts.
═══════════════════════════════════════════════════════════ */

'use strict';

window.CMS = (() => {

  const CACHE_KEY     = 'le_cms_cache';
  const CACHE_TS_KEY  = 'le_cms_cache_ts';
  const CACHE_TTL_MS  = 60 * 60 * 1000; // 1 hour

  // ─── Built-in defaults (mirrors admin-schema.sql seeds) ──
  const DEFAULTS = {
    'pricing.monthly_price':       '$9.99/mo',
    'pricing.headline':            'Unlock Unlimited Leads',
    'pricing.subheadline':         'Extract unlimited contacts, export to CSV, verify emails, and keep unlimited local history on this device.',
    'pricing.cta_button':          'Upgrade to Unlimited',
    'pricing.free_plan_label':     'Free',
    'pricing.paid_plan_label':     'Unlimited',
    'pricing.per_referral_reward': '14 free days',

    'referral.headline':           'Refer friends, earn free days',
    'referral.subheadline':        'For every friend who upgrades, you get 14 extra days of Unlimited — free.',
    'referral.share_button':       'Share your link',
    'referral.reward_earned':      '🎁 You earned {days} free days!',
    'referral.link_copied':        'Link copied!',
    'referral.invite_message':     'Try Lead Excavator — extract leads from Google Maps instantly. Use my link: {url}',

    'onboarding.welcome_title':    'Welcome to Lead Excavator',
    'onboarding.welcome_subtitle': 'Extract leads from Google Maps in seconds.',
    'onboarding.email_prompt':     'Enter your email to sync your plan across devices',
    'onboarding.free_limit_notice':'You can extract up to 10 leads per month on the Free plan.',

    'banner.limit_reached':        'Free limit reached — PRO builds your lead pipeline.',
    'banner.upgrade_prompt':       'Free helps you find your first leads. PRO unlocks unlimited scans, export, and verification.',
    'banner.trial_expiring':       'Your free access expires in {days} days. Upgrade to keep building your pipeline.',
    'banner.csv_limit':            'Free bulk limit reached. PRO unlocks unlimited CSV extraction for your pipeline.',

    'features.extraction':         'Extract emails, phones, websites, addresses, ratings, and more from any Google Maps search.',
    'features.csv_export':         'Export all your leads to CSV with one click. Compatible with Excel, Google Sheets, and any CRM.',
    'features.email_verify':       'Verify email addresses instantly — know which contacts are real before you reach out.',
    'features.history':            'Keep unlimited local scan history on this device and re-download any past export.',

    'general.app_name':            'Lead Excavator',
    'general.support_email':       'support@leadexcavator.com',
    'general.website_url':         'https://leadexcavator.com',
  };

  // ─── In-memory store (loaded from Supabase or cache) ─────
  let _content = { ...DEFAULTS };
  let _loaded   = false;

  // ─── Public: get a CMS value ──────────────────────────────
  /**
   * Get a CMS string by key.
   * Supports placeholder substitution:
   *   CMS.get('referral.reward_earned', { days: 14 }) → '🎁 You earned 14 free days!'
   *
   * @param {string} key
   * @param {Object} [vars] — key-value pairs to substitute {placeholder} → value
   * @returns {string}
   */
  function get(key, vars) {
    let val = _content[key] ?? DEFAULTS[key] ?? key;
    if (vars) {
      Object.entries(vars).forEach(([k, v]) => {
        val = val.replace(new RegExp(`\\{${k}\\}`, 'g'), v);
      });
    }
    return val;
  }

  // ─── Public: load from Supabase (with cache fallback) ─────
  async function load() {
    if (_loaded) return;

    // 1. Try chrome.storage cache first (avoids network on every open)
    try {
      const cached = await _read([CACHE_KEY, CACHE_TS_KEY]);
      const ts     = cached[CACHE_TS_KEY];
      if (ts && Date.now() - ts < CACHE_TTL_MS && cached[CACHE_KEY]) {
        _content = { ...DEFAULTS, ...cached[CACHE_KEY] };
        _loaded  = true;
        // Refresh in background without blocking UI
        _fetchFromSupabase().then(_cacheAndApply).catch(() => {});
        return;
      }
    } catch (_) {}

    // 2. Fetch fresh from Supabase
    try {
      const fresh = await _fetchFromSupabase();
      await _cacheAndApply(fresh);
    } catch (_) {
      // Silent fallback to defaults — UI still works
    }
    _loaded = true;
  }

  async function _fetchFromSupabase() {
    const url    = window.Config?.SUPABASE_URL;
    const anon   = window.Config?.SUPABASE_ANON_KEY;
    if (!url || !anon) return {};

    const res = await fetch(`${url}/rest/v1/cms_content?select=key,value`, {
      headers: {
        'apikey': anon,
        'Authorization': `Bearer ${anon}`,
      },
      signal: AbortSignal.timeout ? AbortSignal.timeout(3000) : undefined,
    });
    if (!res.ok) return {};
    const rows = await res.json();
    const map  = {};
    rows.forEach(r => { map[r.key] = r.value; });
    return map;
  }

  async function _cacheAndApply(map) {
    if (!map || !Object.keys(map).length) return;
    _content = { ...DEFAULTS, ...map };
    try {
      await _write({ [CACHE_KEY]: map, [CACHE_TS_KEY]: Date.now() });
    } catch (_) {}
  }

  // ─── Storage helpers ─────────────────────────────────────
  function _read(keys) {
    return new Promise(resolve => {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        chrome.storage.local.get(keys, resolve);
      } else {
        const r = {};
        keys.forEach(k => {
          try { const v = localStorage.getItem(k); if (v) r[k] = JSON.parse(v); } catch {}
        });
        resolve(r);
      }
    });
  }

  function _write(obj) {
    return new Promise(resolve => {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        chrome.storage.local.set(obj, resolve);
      } else {
        Object.entries(obj).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)));
        resolve();
      }
    });
  }

  // ─── Public API ───────────────────────────────────────────
  return { load, get, DEFAULTS };

})();
