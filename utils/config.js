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
   Plan limits, pricing, REFERRAL_BONUS_DAYS, STATS_CACHE_TTL_MS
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

  // ─── Free plan monthly quotas ───────────────────────────
  // ALL LIMITS REMOVED — every quota set to the unlimited sentinel so no
  // monthly cap is ever hit. Access is also globally unlocked in
  // utils/subscription.js (UNLOCK_ALL), so these are belt-and-suspenders.
  FREE_SCAN_MONTH_LIMIT:     999999,   // Scan Page (incl. multi-page crawl)
  FREE_OUTREACH_MONTH_LIMIT: 999999,   // Outreach Builder generations
  FREE_GMAPS_MONTH_LIMIT:    999999,   // Google Maps businesses saved
  FREE_BULK_MONTH_LIMIT:     999999,   // Bulk CSV URLs processed
  FREE_CSV_EXPORT_LIMIT:     999999,   // Max rows per CSV export (Free)
  /** Bump to force-zero all monthly usage counters on next side-panel open (see resetMonthlyQuotas). */
  QUOTA_RESET_VERSION:       2,

  // ─── Backward-compat aliases (prefer FREE_* keys above) ─
  UNLIMITED_SENTINEL:    999999,   // sentinel = no practical cap (Unlimited plan)
  FREE_MONTHLY_LIMIT:    999999,   // alias → FREE_SCAN_MONTH_LIMIT
  FREE_SCAN_WEEK_LIMIT:  999999,   // legacy weekly key → monthly scan limit
  BULK_FREE_LIMIT:       999999,   // alias → FREE_BULK_MONTH_LIMIT

  REFERRAL_BONUS_DAYS: 14,    // days granted per successful referral
  REFERRAL_MAX_REWARDS: 10,   // max referral rewards per account
  STATS_CACHE_TTL_MS:  60 * 1000,  // 1-minute local stats cache
  DISCOVERY_CACHE_TTL_MS: 30 * 60 * 1000,  // per-hostname scan discovery (chrome.storage.session)
  /** Dev: log per-phase scan timings to console (extract, sync, discovery, multipage, ocr). */
  DEBUG_SCAN_TIMING: false,
  /** Scan Page Phase A: extract contacts in content script (skip full HTML transfer). */
  SCAN_INLINE_EXTRACT: true,
  /** background.js FETCH_URL — discovery probes (sitemap, robots, fallback paths). */
  SCAN_FETCH_PROBE_TIMEOUT_MS: 5000,
  /** background.js FETCH_URL — confirmed pages (multi-page scan, homepage). */
  SCAN_FETCH_PAGE_TIMEOUT_MS:  15000,

  // ─── Scan Page depth modes (Faza 6) ───────────────────────
  SCAN_MODE_STORAGE_KEY: 'le_scan_mode',
  SCAN_MODE_DEFAULT:     'smart',
  SCAN_MODES: Object.freeze(['current', 'smart', 'full']),
  /** OCR + embedded PDF enrichment on Scan Page (OFF by default — slower). */
  DEEP_SCAN_STORAGE_KEY: 'le_deep_scan',
  /** Hard ceiling when paid scans all discovered pages (not a target — site with 8 pages scans 8). */
  SCAN_PAGE_SAFETY_MAX: 500,
  /** Total pages per scan session (including the active tab). */
  SCAN_PAGE_CAPS: Object.freeze({
    current: Object.freeze({ free: 1, paid: 1 }),
    smart:   Object.freeze({ free: 15, paid: null }),
    full:    Object.freeze({ free: 15, paid: null }),
  }),
  /** Max level-2 sub-pages when plan budget allows (see getScanL2Cap). */
  SCAN_L2_PAGE_CAP: 20,

  // ─── Bulk CSV crawl (Faza 7) — shared scan depth via resolveActiveScanMode ─
  BULK_URL_CONCURRENCY:   5,
  BULK_BATCH_DELAY_MS:    800,
  BULK_PAGE_CONCURRENCY:  8,

  // ─── Google Maps extraction (Faza 8) ────────────────────
  GMAPS_SCROLL_MS:              90_000,
  GMAPS_SCROLL_TICK_MS:         500,
  GMAPS_SCROLL_STABLE_TICKS:    5,
  GMAPS_SCROLL_RETRY_WAIT_MS:   3000,
  GMAPS_SCROLL_RETRY_COUNT:     2,
  GMAPS_FETCH_BATCH:            8,
  GMAPS_FETCH_TIMEOUT_MS:       9000,
  GMAPS_FETCH_RETRY_DELAY_MS:   2000,
  GMAPS_FETCH_RETRY_COUNT:      1,
  GMAPS_CLICK_BUDGET_MS:        60_000,
  GMAPS_CLICK_CAP_FREE:         50,
  GMAPS_CLICK_CAP_PAID:         150,
  GMAPS_WATCHDOG_MS:            45_000,
  GMAPS_SITE_CONCURRENCY:       4,
  GMAPS_PAGE_CONCURRENCY:       5,
  /** Total pages per business website (homepage counts as 1). */
  GMAPS_CRAWL_CAP_FREE:         15,
  GMAPS_CRAWL_CAP_PAID:         30,
  /** Conditional OCR/PDF on homepage when crawl found no emails. */
  GMAPS_DEEP_SCAN_CAP_FREE:     0,
  GMAPS_DEEP_SCAN_CAP_PAID:     10,

  /** Stable vs brittle Maps DOM selectors — update here when Google changes UI. */
  GMAPS_SELECTORS: Object.freeze({
    feed: [
      'div[role="feed"]',
      '.m6QErb[aria-label]',
      '.m6QErb[data-value]',
      '[role="main"] div[tabindex="-1"]',
      '.m6QErb',
    ],
    placeLink: 'a[href*="/maps/place/"]',
    placeLinkAlt: 'a.hfpxzc',
    cardClass: 'div.Nv2PK',
    endOfList: '.HlvSq, .lXJj5c, .PbZDve',
    panelTitle: 'h1.DUwDvf, .fontHeadlineLarge, h1[jslog], h1',
    panelBody: '.Io6YTe, .fontBodyMedium, .rogA2c, .CsEnBe, .DkEaL, .UsdlK',
    websiteItemId: 'a[data-item-id="authority"]',
  }),

  getGmapsClickCap(unlimited) {
    return unlimited ? this.GMAPS_CLICK_CAP_PAID : this.GMAPS_CLICK_CAP_FREE;
  },

  getGmapsCrawlCap(unlimited) {
    return unlimited ? this.GMAPS_CRAWL_CAP_PAID : this.GMAPS_CRAWL_CAP_FREE;
  },

  getGmapsDeepScanCap(unlimited) {
    return unlimited ? this.GMAPS_DEEP_SCAN_CAP_PAID : this.GMAPS_DEEP_SCAN_CAP_FREE;
  },

  /** Website crawl depth for GMaps Phase 3 — aligned with Scan Page caps. */
  resolveGmapsScanSettings(unlimited) {
    const mode = this.resolveActiveScanMode(unlimited);
    const maxPages = this.getGmapsCrawlCap(unlimited);
    const maxAdditional = Math.max(0, maxPages - 1);
    return {
      mode,
      unlimited: !!unlimited,
      maxPages,
      maxAdditional,
      skipMultiPage: maxAdditional <= 0,
    };
  },

  // ─── History retention (local chrome.storage only — no cloud sync) ─
  HISTORY_FREE_DAYS:  14,   // Free plan: show/keep last 14 days on this device
  HISTORY_PAID_DAYS:   0,   // Unlimited: 0 = no day cap (still capped at 500 sessions)

  // ─── ZeroBounce (Unlimited / paid only) ─────────────────
  EMAIL_VERIF_FREE_LIMIT:    50,   // legacy Free cap — reworked in quota tasks
  EMAIL_VERIF_PAID_LIMIT:   250,   // included verifications per 30 days
  EMAIL_VERIF_TOPUP_CREDITS: 500, // credits per Stripe top-up

  // ─── PRO & early-adopter pricing (USD) ─────────────────
  PRO_MONTHLY_PRICE:              19.99,
  PRO_YEARLY_PRICE:              149,
  EARLY_ADOPTER_MONTHLY_PRICE:     9.99,
  EARLY_ADOPTER_LIFETIME_PRICE:     97,
  EARLY_ADOPTER_PAID_USER_CAP:     250,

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
  get CHECK_EMAIL_BASIC_URL() {
    return this.SUPABASE_URL + '/functions/v1/check-email-basic';
  },
  get TOPUP_SESSION_URL() {
    return this.SUPABASE_URL + '/functions/v1/create-topup-session';
  },
  get EXPORT_VERIFICATIONS_URL() {
    return this.SUPABASE_URL + '/functions/v1/export-verifications';
  },

  get PRO_MONTHLY_PRICE_LABEL() {
    return '$' + this.PRO_MONTHLY_PRICE.toFixed(2) + '/mo';
  },
  get PRO_YEARLY_PRICE_LABEL() {
    return '$' + this.PRO_YEARLY_PRICE + '/yr';
  },
  get EARLY_ADOPTER_MONTHLY_PRICE_LABEL() {
    return '$' + this.EARLY_ADOPTER_MONTHLY_PRICE.toFixed(2) + '/mo';
  },
  get EARLY_ADOPTER_LIFETIME_PRICE_LABEL() {
    return '$' + this.EARLY_ADOPTER_LIFETIME_PRICE;
  },
  /** Annual savings vs 12× monthly PRO ($19.99 × 12 − $149 ≈ $90.88, ~38%). */
  get PRO_YEARLY_SAVINGS_AMOUNT() {
    return Math.round((this.PRO_MONTHLY_PRICE * 12 - this.PRO_YEARLY_PRICE) * 100) / 100;
  },
  get PRO_YEARLY_SAVINGS_PERCENT() {
    const fullYear = this.PRO_MONTHLY_PRICE * 12;
    return fullYear > 0
      ? Math.round((1 - this.PRO_YEARLY_PRICE / fullYear) * 100)
      : 0;
  },
  /** e.g. "Save $90.88/yr vs monthly (~38% off)" */
  get PRO_YEARLY_SAVINGS_LABEL() {
    return 'Save $' + this.PRO_YEARLY_SAVINGS_AMOUNT.toFixed(2)
      + '/yr vs monthly (~' + this.PRO_YEARLY_SAVINGS_PERCENT + '% off)';
  },
  /** Default upgrade label — PRO monthly (early-adopter UI uses EARLY_ADOPTER_*). */
  get PLAN_PRICE() { return this.PRO_MONTHLY_PRICE_LABEL; },

  // ─── Product copy — Free vs PRO positioning ─────────────
  COPY_FREE_TAGLINE:    'Find your first leads',
  COPY_PRO_TAGLINE:     'Build a lead pipeline',
  COPY_FOUNDER_TAGLINE: 'Lock in founder pricing before PRO becomes $19.99/mo',

  /** Scan limit overlay — value first, then pipeline unlock. */
  get COPY_LIMIT_SCAN_DESC() {
    return `You've used all ${this.FREE_SCAN_MONTH_LIMIT} Free scans this month — full-site crawl was included on every one. Upgrade to PRO to build a lead pipeline with unlimited scans.`;
  },
  /** Google Maps limit overlay. */
  get COPY_LIMIT_GMAPS_DESC() {
    return `You've saved ${this.FREE_GMAPS_MONTH_LIMIT} businesses this month — a solid start finding your first leads. PRO unlocks unlimited Maps extraction to build your full pipeline.`;
  },
  /** Bulk CSV limit overlay. */
  get COPY_LIMIT_BULK_DESC() {
    return `You've processed ${this.FREE_BULK_MONTH_LIMIT} bulk URLs this month — page crawl was included on each. Upgrade to PRO to build a lead pipeline with unlimited CSV extraction.`;
  },
  /** Outreach limit overlay. */
  get COPY_LIMIT_OUTREACH_DESC() {
    return `You've used all ${this.FREE_OUTREACH_MONTH_LIMIT} outreach generations this month. Upgrade to PRO to build a lead pipeline with unlimited message generation.`;
  },
  /** Free CSV export modal line. */
  get COPY_EXPORT_CSV_FREE() {
    return `Export up to ${this.FREE_CSV_EXPORT_LIMIT} rows — sample your first leads. PRO unlocks full CSV export for your pipeline.`;
  },
  COPY_EXPORT_SHEETS_FREE: 'Preview only — PRO unlocks real Google Sheets export for your pipeline',
  /** Founder FOMO compare line (settings progress bar). */
  get COPY_FOUNDER_COMPARE() {
    return `Founder ${this.EARLY_ADOPTER_MONTHLY_PRICE_LABEL} — PRO ${this.PRO_MONTHLY_PRICE_LABEL} after ${this.EARLY_ADOPTER_PAID_USER_CAP} founders`;
  },

  /** Max pages for a scan mode (1 = current page only, no multi-page crawl). */
  getScanPageCap(mode, unlimited) {
    const m = this.SCAN_MODES.includes(mode) ? mode : this.SCAN_MODE_DEFAULT;
    const row = this.SCAN_PAGE_CAPS[m] || this.SCAN_PAGE_CAPS.smart;
    const val = unlimited ? row.paid : row.free;
    if (val == null) return this.SCAN_PAGE_SAFETY_MAX;
    return val;
  },

  /** Extra pages still allowed beyond the active tab (homepage counts as 1). */
  getScanMaxAdditional(mode, unlimited) {
    return Math.max(0, this.getScanPageCap(mode, unlimited) - 1);
  },

  /**
   * Level-2 sub-crawl cap — never exceeds remaining plan/mode page budget.
   * @param {number} maxAdditional — from getScanMaxAdditional
   * @param {number} primaryQueueLength — URLs already queued for primary multi-page crawl
   */
  getScanL2Cap(maxAdditional, primaryQueueLength) {
    const remaining = Math.max(0, maxAdditional - primaryQueueLength);
    return Math.min(this.SCAN_L2_PAGE_CAP, remaining);
  },

  /** Full-site mode requires PRO/Unlimited. */
  isScanModeAllowed(mode, unlimited) {
    if (mode === 'full' && !unlimited) return false;
    return this.SCAN_MODES.includes(mode);
  },

  /** PRO crawls all discovered pages; Free uses smart crawl within quota. */
  resolveAutoScanMode(unlimited) {
    return unlimited ? 'full' : 'smart';
  },

  /** Normalize stored preference for the user's plan. */
  resolveScanMode(storedMode, unlimited) {
    const mode = this.SCAN_MODES.includes(storedMode) ? storedMode : this.SCAN_MODE_DEFAULT;
    return this.isScanModeAllowed(mode, unlimited) ? mode : this.SCAN_MODE_DEFAULT;
  },

  /** Scan depth for the active plan — no manual UI selection. */
  resolveActiveScanMode(unlimited) {
    return this.resolveScanMode(this.resolveAutoScanMode(unlimited), unlimited);
  },

  // ─── Runtime check: is the extension configured? ──────
  get isConfigured() {
    return (
      this.SUPABASE_URL      !== 'YOUR_SUPABASE_URL' &&
      this.SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY' &&
      this.SUPABASE_URL.startsWith('https://')
    );
  },
});
