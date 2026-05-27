/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — utils/config.js
   Single source of truth for all runtime configuration.

   ── HOW TO CONFIGURE ──────────────────────────────────────
   Fill in the three required values below, then deploy.
   Every other file reads from window.Config — never edit
   individual files to change these values.

   ── WHERE TO GET THE VALUES ───────────────────────────────
   SUPABASE_URL / SUPABASE_ANON_KEY:
     Supabase Dashboard → Project Settings → API

   WEBSITE_URL:
     Your public landing page (used to build referral links).

   ── WHAT NOT TO CHANGE ────────────────────────────────────
   FREE_MONTHLY_LIMIT, REFERRAL_BONUS_DAYS, STATS_CACHE_TTL_MS
   are product constants shared between extension and backend.
   Change them here AND in the Edge Functions if needed.
═══════════════════════════════════════════════════════════ */

'use strict';

window.Config = Object.freeze({

  // ─── Required: Supabase project credentials ────────────
  // Anon key is intentionally public (protected by RLS + Edge Functions).
  SUPABASE_URL:      'https://uqvhnpebdxpyujwzrybi.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVxdmhucGViZHhweXVqd3pyeWJpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzgxODMxNDgsImV4cCI6MjA5Mzc1OTE0OH0.GB_CuPmtCXbWsaHOmh2_nuthMZnBLrY9XByr11SJJHw',

  // ─── Required: Your website ────────────────────────────
  WEBSITE_URL:       'https://leadexcavator.com',

  // ─── Product constants (keep in sync with Edge Functions) ─
  FREE_MONTHLY_LIMIT:      999999,   // unlimited — no scan limit
  FREE_SCAN_WEEK_LIMIT:    999999,   // unlimited — no scan limit
  FREE_BULK_MONTH_LIMIT:   50,   // max bulk URLs processed per month (Free plan)
  BULK_FREE_LIMIT:         50,   // URLs processed before paywall in bulk (kept for compat)
  REFERRAL_BONUS_DAYS: 14,    // days granted per successful referral
  REFERRAL_MAX_REWARDS: 10,   // max referral rewards per account
  STATS_CACHE_TTL_MS:  60 * 1000,  // 1-minute local stats cache

  // ─── Derived helpers (read-only computed props) ────────
  get UPGRADE_URL()  { return this.WEBSITE_URL + '/upgrade'; },
  get SUCCESS_URL()  { return this.WEBSITE_URL + '/success'; },
  get REFERRAL_FUNCTION_URL() {
    return this.SUPABASE_URL + '/functions/v1/referral';
  },
  get CHECKOUT_FUNCTION_URL() {
    return this.SUPABASE_URL + '/functions/v1/create-checkout';
  },
  get VERIFY_SESSION_URL() {
    return this.SUPABASE_URL + '/functions/v1/verify-session';
  },
  get CANCEL_SUBSCRIPTION_URL() {
    return this.SUPABASE_URL + '/functions/v1/cancel-subscription';
  },
  get VERIFY_EMAIL_URL() {
    return this.SUPABASE_URL + '/functions/v1/verify-email';
  },
  get TOPUP_SESSION_URL() {
    return this.SUPABASE_URL + '/functions/v1/create-topup-session';
  },
  get EXPORT_VERIFICATIONS_URL() {
    return this.SUPABASE_URL + '/functions/v1/export-verifications';
  },

  // ─── Plan pricing (shown in upgrade button) ────────────
  PLAN_PRICE:               '$9.99/mo',
  EMAIL_VERIF_FREE_LIMIT:    50,
  EMAIL_VERIF_PAID_LIMIT:    250,   // 250/lună pentru planuri plătite (+ topup)
  EMAIL_VERIF_TOPUP_CREDITS: 500,   // credite per top-up ($5.99)
  HISTORY_FREE_DAYS:          7,
  HISTORY_PAID_DAYS:         90,

  // ─── Runtime check: is the extension configured? ──────
  get isConfigured() {
    return (
      this.SUPABASE_URL      !== 'YOUR_SUPABASE_URL' &&
      this.SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY' &&
      this.SUPABASE_URL.startsWith('https://')
    );
  },
});
