/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — pages/settings.js  (Step 7)

   Full settings logic:
   ─ Section 1: Email verification usage, Google Account OAuth, plan badge
   ─ Section 2: Phone format segmented control
   ─ Section 3: Domain blacklist CRUD
   ─ Section 4: Dark / Light theme toggle
   ─ Section 5: Keyboard shortcut display (Mac ⌘ vs Win Ctrl)
   ─ Section 6: Upgrade card (hidden on Pro)
═══════════════════════════════════════════════════════════ */

'use strict';


/* ═══════════════════════════════════════════════════════════
   STORAGE KEYS
═══════════════════════════════════════════════════════════ */

const _planKeys = window.Subscription.KEYS;
const KEYS = {
  GOOGLE_EMAIL: 'le_google_email',
  GOOGLE_TOKEN: 'le_google_token',
  USAGE:        'le_usage',                  // { count, month: 'YYYY-MM', limit }
  PHONE_FMT:    'le_phone_format',           // 'international' | 'local'
  BLACKLIST:    'le_blacklist',              // string[]
  THEME:        'le_theme',                  // 'dark' | 'light'
  PLAN:         _planKeys.PLAN,
  PLAN_EXP:     _planKeys.BONUS_EXP,
  SUB_STATUS:   _planKeys.SUB_STATUS,
  SUB_ENDS_AT:  _planKeys.SUB_ENDS_AT,
  CSV_DELIM:    'le_csv_delimiter',          // ';' (EU default) | ','
};

const DEFAULT_BLACKLIST = [
  'noreply', 'donotreply', 'example.com',
  'test.com', 'mailinator.com', 'tempmail.com',
];

const FREE_LIMIT              = window.Config.FREE_MONTHLY_LIMIT;
const EMAIL_VERIF_FREE_LIMIT  = window.Config.EMAIL_VERIF_FREE_LIMIT;
const EMAIL_VERIF_PAID_LIMIT  = window.Config.EMAIL_VERIF_PAID_LIMIT;
// Fallback upgrade URL: used when Supabase is not configured or checkout fails
const PAYMENT_URL = window.Config?.UPGRADE_URL || 'https://leadexcavator.com/upgrade';

/** Selected plan tier and billing interval for checkout. */
let _planTier = 'founder';
let _billingInterval = 'monthly';
let _founderAvailable = false;
let _earlyAdopterStatus = { paidCount: 0, cap: 250, spotsLeft: 250, available: true };
let _founderPollTimer = null;
let _founderVisibilityBound = false;
let _showStandardPricing = false;
const OAUTH_SCOPES      = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];


/* ═══════════════════════════════════════════════════════════
   UTILITIES
═══════════════════════════════════════════════════════════ */

const _hasChromeStorage = () =>
  typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;

const _hasIdentity = () =>
  typeof chrome !== 'undefined' && chrome.identity;

function storageGet(keys) {
  if (!_hasChromeStorage()) return Promise.resolve({});
  return new Promise(resolve =>
    chrome.storage.local.get(keys, resolve)
  );
}

function storageSet(obj) {
  if (!_hasChromeStorage()) return Promise.resolve();
  return new Promise(resolve =>
    chrome.storage.local.set(obj, resolve)
  );
}

/* Toast */
let _toastTimer;
function showToast(msg, isError = false) {
  const toast   = document.getElementById('settings-toast');
  const msgEl   = document.getElementById('settings-toast-msg');
  if (!toast || !msgEl) return;
  clearTimeout(_toastTimer);
  msgEl.textContent = msg;
  toast.classList.toggle('toast-error', isError);
  toast.classList.add('show');
  _toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
}

/* Month slug YYYY-MM */
function thisMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/* Next reset date: 1st of next month */
function nextResetLabel() {
  const d   = new Date();
  const nm  = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  const MONTHS = ['January','February','March','April','May','June',
                  'July','August','September','October','November','December'];
  return `Resets on 1 ${MONTHS[nm.getMonth()]} ${nm.getFullYear()}`;
}

/* Detect Mac for keyboard shortcut display */
const IS_MAC = /Mac|iPhone|iPad/i.test(navigator.platform || '');


/* ═══════════════════════════════════════════════════════════
   INIT
═══════════════════════════════════════════════════════════ */

document.addEventListener('DOMContentLoaded', async () => {
  const data = await storageGet([
    KEYS.GOOGLE_EMAIL, KEYS.GOOGLE_TOKEN,
    KEYS.USAGE, KEYS.PHONE_FMT, KEYS.BLACKLIST,
    KEYS.THEME, KEYS.PLAN, KEYS.PLAN_EXP, KEYS.SUB_STATUS, KEYS.SUB_ENDS_AT,
    'le_icp_keywords',
  ]);

  // Compute unified premium access — covers Stripe subscription + referral bonus
  const premiumStatus = window.Subscription.computeAccess(data);

  initBack();
  initAccountZone(premiumStatus);
  initUsage(data[KEYS.USAGE] || null, premiumStatus);
  initEmailVerification(premiumStatus);
  initGoogle(data[KEYS.GOOGLE_EMAIL] || '', data[KEYS.GOOGLE_TOKEN] || '');
  initPhoneFormat(data[KEYS.PHONE_FMT] || 'international');
  initCsvDelimiter(data[KEYS.CSV_DELIM] || ';');
  initBlacklist(data[KEYS.BLACKLIST] || DEFAULT_BLACKLIST.slice());
  initIcpKeywords(data['le_icp_keywords'] || []);
  initTheme(data[KEYS.THEME] || 'dark');
  initShortcuts();
  await initProPricing();
  initUpgrade(premiumStatus);
  initFooterLinks();
  initVersion();
});


/* ═══════════════════════════════════════════════════════════
   BACK BUTTON
═══════════════════════════════════════════════════════════ */

function initBack() {
  document.getElementById('btn-back')?.addEventListener('click', () => {
    if (window.history.length > 1) window.history.back();
    else window.close();
  });
}


/* ═══════════════════════════════════════════════════════════
   SECTION 1 — EMAIL VERIFICATION USAGE
═══════════════════════════════════════════════════════════ */

function initEmailVerification(premiumStatus) {
  const usageBlock   = document.getElementById('verif-usage-block');
  const upgradeBlock = document.getElementById('verif-upgrade-block');
  const labelEl      = document.getElementById('verif-usage-label');
  const fillEl       = document.getElementById('verif-bar-fill');
  const resetEl      = document.getElementById('verif-reset-note');

  const isPremium = window.Subscription.isUnlimited(premiumStatus);

  const limit     = isPremium ? EMAIL_VERIF_PAID_LIMIT : 0;

  // Update badge
  const badgeEl = document.getElementById('verif-plan-badge');
  if (badgeEl) {
    badgeEl.textContent = isPremium ? 'PRO' : 'FREE';
    badgeEl.classList.toggle('badge-pro', isPremium);
  }

  if (!isPremium) {
    if (labelEl) labelEl.textContent = 'ZeroBounce not included — PRO builds a verified lead pipeline (250 credits / 30 days)';
    if (fillEl)  { fillEl.style.width = '0%'; fillEl.className = 'usage-bar-fill fill-safe'; }
    if (resetEl) resetEl.textContent = 'Basic email check (format + domain) is free from scan results';
    if (usageBlock) usageBlock.style.display = '';
    if (upgradeBlock) upgradeBlock.style.display = '';
    return;
  }

  // Read locally cached usage (PRO only)
  if (typeof chrome === 'undefined' || !chrome.storage) return;
  chrome.storage.local.get(['le_verif_used', 'le_verif_cycle_start'], r => {
    const used       = r.le_verif_used ?? 0;
    const pct        = Math.min(100, limit > 0 ? Math.round((used / limit) * 100) : 0);
    const cycleStart = r.le_verif_cycle_start;
    let   resetLabel = 'Resets every 30 days from your install date';
    if (cycleStart) {
      const nextReset = new Date(new Date(cycleStart).getTime() + 30 * 24 * 60 * 60 * 1000);
      const MONTHS    = ['January','February','March','April','May','June','July','August','September','October','November','December'];
      resetLabel = 'Resets on ' + nextReset.getDate() + ' ' + MONTHS[nextReset.getMonth()] + ' ' + nextReset.getFullYear();
    }

    if (labelEl) labelEl.textContent = used + ' / ' + limit + ' ZeroBounce credits used (30-day cycle)';
    if (fillEl)  { fillEl.style.width = pct + '%'; fillEl.className = 'usage-bar-fill ' + (pct < 60 ? 'fill-safe' : pct < 85 ? 'fill-warn' : 'fill-danger'); }
    if (resetEl) resetEl.textContent = resetLabel;
  });
}


/* ═══════════════════════════════════════════════════════════
   SECTION 1 — GOOGLE ACCOUNT
═══════════════════════════════════════════════════════════ */

function initGoogle(savedEmail, savedToken) {
  const stateDisconnected = document.getElementById('google-disconnected');
  const stateConnecting   = document.getElementById('google-connecting');
  const stateConnected    = document.getElementById('google-connected');
  const btnConnect        = document.getElementById('btn-google-connect');
  const btnDisconnect     = document.getElementById('btn-google-disconnect');
  const emailEl           = document.getElementById('google-email');
  const avatarEl          = document.getElementById('google-avatar');

  if (!stateDisconnected) return;

  // Restore saved state
  if (savedEmail && savedToken) {
    showConnected(savedEmail);
  }

  btnConnect?.addEventListener('click', async () => {
    if (!_hasIdentity()) {
      showGoogleError('chrome.identity API not available. Make sure the extension is loaded correctly.');
      return;
    }

    // Check if OAuth client_id is still the placeholder
    let manifest = {};
    try { manifest = chrome.runtime.getManifest(); } catch (_) {}
    const clientId = manifest?.oauth2?.client_id || '';
    if (!clientId || clientId.includes('REPLACE_WITH')) {
      showGoogleError('Google OAuth is not configured. Add your Client ID to manifest.json → oauth2.client_id.');
      return;
    }

    hideGoogleError();
    showState('connecting');

    // Timeout safeguard: if nothing happens after 15 s, show error
    const timeoutId = setTimeout(() => {
      showState('disconnected');
      showGoogleError('Connection timed out. Please try again.');
    }, 15000);

    try {
      const token = await new Promise((resolve, reject) =>
        chrome.identity.getAuthToken(
          { interactive: true, scopes: OAUTH_SCOPES },
          t => {
            if (chrome.runtime.lastError) {
              reject(new Error(chrome.runtime.lastError.message));
            } else if (!t) {
              reject(new Error('No token returned'));
            } else {
              resolve(t);
            }
          }
        )
      );

      clearTimeout(timeoutId);

      // Fetch user profile
      const resp    = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error(`Profile fetch failed: HTTP ${resp.status}`);
      const profile = await resp.json();
      const email   = profile.email || 'Unknown account';

      await storageSet({ [KEYS.GOOGLE_EMAIL]: email, [KEYS.GOOGLE_TOKEN]: token });
      hideGoogleError();
      showConnected(email);
      showToast('Google account connected!');
    } catch (err) {
      clearTimeout(timeoutId);
      showState('disconnected');
      const msg = err.message || '';
      if (msg === 'The user did not approve access.') {
        // User cancelled — no error message needed
      } else {
        showGoogleError('Could not connect: ' + msg);
      }
    }
  });

  function showGoogleError(msg) {
    let errEl = document.getElementById('google-error-msg');
    if (!errEl) {
      errEl = document.createElement('p');
      errEl.id        = 'google-error-msg';
      errEl.className = 'google-error-msg';
      stateDisconnected.appendChild(errEl);
    }
    errEl.textContent = msg;
    errEl.style.display = '';
  }

  function hideGoogleError() {
    const errEl = document.getElementById('google-error-msg');
    if (errEl) errEl.style.display = 'none';
  }

  btnDisconnect?.addEventListener('click', async () => {
    // Revoke cached token
    if (_hasIdentity()) {
      const data = await storageGet([KEYS.GOOGLE_TOKEN]);
      const tok  = data[KEYS.GOOGLE_TOKEN];
      if (tok) {
        await new Promise(resolve =>
          chrome.identity.removeCachedAuthToken({ token: tok }, resolve)
        );
      }
    }
    await storageSet({ [KEYS.GOOGLE_EMAIL]: '', [KEYS.GOOGLE_TOKEN]: '' });
    showState('disconnected');
    showToast('Google account disconnected');
  });

  function showConnected(email) {
    if (emailEl)  emailEl.textContent  = email;
    if (avatarEl) avatarEl.textContent = (email.charAt(0) || 'G').toUpperCase();
    showState('connected');
  }

  function showState(s) {
    stateDisconnected.style.display = s === 'disconnected' ? ''     : 'none';
    stateConnecting.style.display   = s === 'connecting'   ? ''     : 'none';
    stateConnected.style.display    = s === 'connected'    ? ''     : 'none';
  }
}


/* ═══════════════════════════════════════════════════════════
   SECTION 1 — USAGE COUNTER
═══════════════════════════════════════════════════════════ */

function initUsage(usageData, premiumStatus) {
  const labelEl = document.getElementById('usage-label');
  const fillEl  = document.getElementById('usage-bar-fill');
  const noteEl  = document.getElementById('usage-reset-note');
  const badgeEl = document.getElementById('usage-plan-badge');

  if (!labelEl) return;

  const isPremium = window.Subscription.isUnlimited(premiumStatus);

  // Normalise usage data
  const month    = thisMonth();
  const limit    = (usageData?.month === month ? (usageData?.limit  || FREE_LIMIT) : FREE_LIMIT);
  const count    = (usageData?.month === month ? (usageData?.count  || 0)          : 0);
  const pct      = Math.min(100, limit > 0 ? Math.round((count / limit) * 100) : 0);

  if (isPremium) {
    labelEl.textContent  = 'Build a lead pipeline — unlimited extractions on PRO';
    badgeEl.textContent  = 'PRO';
    badgeEl.classList.add('badge-pro');
    fillEl.style.width   = '100%';
    fillEl.className     = 'usage-bar-fill fill-safe';
    noteEl.textContent   = 'No monthly limit on your plan';
  } else {
    labelEl.textContent  = `${count} / ${limit} scans used — find your first leads`;
    fillEl.style.width   = `${pct}%`;
    fillEl.className     = 'usage-bar-fill ' + (pct < 60 ? 'fill-safe' : pct < 85 ? 'fill-warn' : 'fill-danger');
    noteEl.textContent   = nextResetLabel();
    badgeEl.textContent  = 'FREE';
  }
}


/* ═══════════════════════════════════════════════════════════
   SECTION 2 — PHONE FORMAT
═══════════════════════════════════════════════════════════ */

function initPhoneFormat(saved) {
  const seg = document.getElementById('seg-phone');
  if (!seg) return;

  // Set initial active button
  seg.querySelectorAll('.seg-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.value === saved);
  });

  seg.addEventListener('click', async e => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    const val = btn.dataset.value;
    seg.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    await storageSet({ [KEYS.PHONE_FMT]: val });
    showToast('Phone format saved');
  });
}


/* ═══════════════════════════════════════════════════════════
   SECTION 2b — CSV DELIMITER
═══════════════════════════════════════════════════════════ */

function initCsvDelimiter(saved) {
  const seg = document.getElementById('seg-csv-delimiter');
  if (!seg) return;

  seg.querySelectorAll('.seg-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.value === saved);
  });

  seg.addEventListener('click', async e => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    const val = btn.dataset.value;
    seg.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    await storageSet({ [KEYS.CSV_DELIM]: val });
    // Update popup's cached value if it's in the same window context
    if (typeof window !== 'undefined') window._csvDelimiter = val;
    showToast('CSV delimiter saved');
  });
}


/* ═══════════════════════════════════════════════════════════
   SECTION 3 — DOMAIN BLACKLIST
═══════════════════════════════════════════════════════════ */

function initBlacklist(savedList) {
  const tagsEl  = document.getElementById('blacklist-tags');
  const input   = document.getElementById('input-blacklist');
  const addBtn  = document.getElementById('btn-blacklist-add');
  if (!tagsEl || !input) return;

  let list = [...savedList];
  renderTags();

  function renderTags() {
    tagsEl.innerHTML = '';
    if (!list.length) {
      tagsEl.innerHTML = `<span style="font-size:12px;color:var(--text-dim);line-height:2">No blocked domains yet</span>`;
      return;
    }
    list.forEach(item => {
      const tag = document.createElement('span');
      tag.className = 'bl-tag';
      tag.innerHTML = `${_escHtml(item)}<button class="bl-tag-remove" data-item="${_escHtml(item)}" aria-label="Remove ${_escHtml(item)}">✕</button>`;
      tag.querySelector('.bl-tag-remove').addEventListener('click', () => removeItem(item));
      tagsEl.appendChild(tag);
    });
  }

  function addItem(raw) {
    const val = raw.trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/$/, '');
    if (!val) return;
    if (list.includes(val)) { showToast(`"${val}" is already in the list`, true); return; }
    list.push(val);
    renderTags();
    savePersist();
    showToast(`Added "${val}"`);
  }

  function removeItem(item) {
    list = list.filter(i => i !== item);
    renderTags();
    savePersist();
  }

  async function savePersist() {
    await storageSet({ [KEYS.BLACKLIST]: list });
  }

  addBtn?.addEventListener('click', () => {
    addItem(input.value);
    input.value = '';
    input.focus();
  });

  input?.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addItem(input.value);
      input.value = '';
    }
  });
}

function _escHtml(s) {
  return String(s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}


/* ═══════════════════════════════════════════════════════════
   SECTION 4 — THEME
═══════════════════════════════════════════════════════════ */

function initTheme(saved) {
  const seg = document.getElementById('seg-theme');
  if (!seg) return;

  // Apply theme (already applied in <head> inline script from localStorage,
  // but set here too so chrome.storage.local is authoritative)
  applyTheme(saved);

  seg.querySelectorAll('.seg-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.value === saved);
  });

  seg.addEventListener('click', async e => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    const val = btn.dataset.value;
    seg.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    applyTheme(val);
    await storageSet({ [KEYS.THEME]: val });
    // Also cache in localStorage for instant load on next open
    try { localStorage.setItem('le_theme', val); } catch (_) {}
    showToast(`${val.charAt(0).toUpperCase() + val.slice(1)} theme applied`);
  });
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
}


/* ═══════════════════════════════════════════════════════════
   SECTION 5 — KEYBOARD SHORTCUTS  (display only)
═══════════════════════════════════════════════════════════ */

function initShortcuts() {
  // Use a reliable platform check (navigator.platform is deprecated but still works)
  const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent);

  // Replace ⌘ with Ctrl on Windows/Linux
  document.querySelectorAll('.kbd-mod').forEach(el => {
    el.textContent = isMac ? '⌘' : 'Ctrl';
  });

  // Update the description text to mention both platforms
  const desc = document.querySelector('#section-shortcuts .settings-row-desc');
  if (desc) {
    desc.textContent = 'These shortcuts work while you have the side panel open. '
      + (isMac ? 'Mac shortcuts shown (⌘ Cmd).' : 'Windows/Linux shortcuts shown (Ctrl).');
  }
}


/* ═══════════════════════════════════════════════════════════
   SECTION 6 — UPGRADE / MANAGE SUBSCRIPTION
═══════════════════════════════════════════════════════════ */

/** Open a URL in a new tab (works in both extension and browser contexts). */
function _openTab(url) {
  if (typeof chrome !== 'undefined' && chrome.tabs) {
    chrome.tabs.create({ url });
  } else {
    window.open(url, '_blank');
  }
}

/** Set all upgrade buttons to a disabled/loading state. */
function _setUpgradeBtnState(loading, label) {
  const btn = document.getElementById('btn-upgrade');
  if (!btn) return;
  btn.disabled = loading;
  const ctaLabel = document.getElementById('upgrade-cta-label');
  if (loading) {
    if (ctaLabel) ctaLabel.textContent = label || 'Loading…';
    else btn.textContent = label || 'Loading…';
  } else {
    _applyPricingUI();
  }
}

/** Update founder FOMO progress bar from cached status. */
function _updateFounderProgressBar() {
  const cfg = window.Config || {};
  const cap = _earlyAdopterStatus.cap || cfg.EARLY_ADOPTER_PAID_USER_CAP || 250;
  const paid = _earlyAdopterStatus.paidCount || 0;
  const spotsLeft = _earlyAdopterStatus.spotsLeft ?? Math.max(0, cap - paid);
  const pct = cap > 0 ? Math.min(100, (paid / cap) * 100) : 0;
  const urgent = spotsLeft <= 25;

  document.querySelectorAll('.js-founder-spots-label').forEach(el => {
    el.textContent = `${spotsLeft} / ${cap} spots left`;
  });
  document.querySelectorAll('.js-founder-pct').forEach(el => {
    el.textContent = `${Math.round(pct)}% claimed`;
  });
  document.querySelectorAll('.js-founder-spots-fill').forEach(el => {
    el.style.width = pct + '%';
  });
  document.querySelectorAll('.founder-spots-track, .founder-meter-range').forEach(el => {
    el.setAttribute('aria-valuemax', String(cap));
    el.setAttribute('aria-valuenow', String(paid));
  });
  document.querySelectorAll('.founder-meter').forEach(el => {
    el.classList.toggle('is-urgent', urgent);
  });
  document.querySelectorAll('.js-founder-compare').forEach(el => {
    el.textContent = window.Config.COPY_FOUNDER_TAGLINE || window.Config.COPY_FOUNDER_COMPARE;
  });
}

function _onFounderVisibility() {
  if (document.visibilityState === 'visible') _refreshEarlyAdopterStatus(true);
}

function _startFounderPoll() {
  if (_founderPollTimer) clearInterval(_founderPollTimer);
  if (!_founderAvailable) return;
  _founderPollTimer = setInterval(() => _refreshEarlyAdopterStatus(true), 45000);
  if (!_founderVisibilityBound) {
    document.addEventListener('visibilitychange', _onFounderVisibility);
    _founderVisibilityBound = true;
  }
}

function _stopFounderPoll() {
  if (_founderPollTimer) {
    clearInterval(_founderPollTimer);
    _founderPollTimer = null;
  }
}

/** Fetch live founder cap status and refresh pricing UI. */
async function _refreshEarlyAdopterStatus(force = false) {
  if (!window.Referral?.getEarlyAdopterStatus) return;

  try {
    const status = await window.Referral.getEarlyAdopterStatus(force);
    _earlyAdopterStatus = status;
    const wasAvailable = _founderAvailable;
    _founderAvailable = !!status.available;

    if (_founderAvailable) {
      if (_planTier !== 'standard') _planTier = 'founder';
      _startFounderPoll();
    } else {
      _planTier = 'standard';
      _showStandardPricing = false;
      _stopFounderPoll();
    }

    _applyPricingUI();
    if (wasAvailable === _founderAvailable) _updateFounderProgressBar();
  } catch (err) {
    console.warn('[settings] early adopter refresh failed:', err.message);
    _founderAvailable = false;
    _planTier = 'standard';
    _applyPricingUI();
  }
}

/** Build display strings for the selected billing tier + interval. */
function _pricingDisplay() {
  const cfg = window.Config;
  const founder = _planTier === 'founder' && _founderAvailable;

  if (founder && _billingInterval === 'lifetime') {
    return {
      amount: '$' + cfg.EARLY_ADOPTER_LIFETIME_PRICE,
      period: ' once',
      savings: '',
      cta: 'Upgrade — Founder Lifetime ' + cfg.EARLY_ADOPTER_LIFETIME_PRICE_LABEL,
      note: 'One-time payment · Unlimited access forever',
    };
  }

  if (founder) {
    return {
      amount: '$' + cfg.EARLY_ADOPTER_MONTHLY_PRICE.toFixed(2),
      period: '/mo',
      savings: window.Config.COPY_FOUNDER_TAGLINE || ('Then PRO becomes ' + cfg.PRO_MONTHLY_PRICE_LABEL + ' after 250 founders'),
      cta: 'Upgrade — Founder ' + cfg.EARLY_ADOPTER_MONTHLY_PRICE_LABEL,
      note: 'Locked founder rate · Cancel anytime',
    };
  }

  if (_billingInterval === 'yearly') {
    return {
      amount: '$' + cfg.PRO_YEARLY_PRICE,
      period: '/yr',
      savings: cfg.PRO_YEARLY_SAVINGS_LABEL,
      cta: 'Upgrade to PRO — ' + cfg.PRO_YEARLY_PRICE_LABEL,
      note: 'Annual subscription · Cancel anytime',
    };
  }

  return {
    amount: '$' + cfg.PRO_MONTHLY_PRICE.toFixed(2),
    period: '/mo',
    savings: cfg.PRO_YEARLY_SAVINGS_LABEL,
    cta: 'Upgrade to PRO — ' + cfg.PRO_MONTHLY_PRICE_LABEL,
    note: 'Monthly subscription · Cancel anytime',
  };
}

/** Sync all pricing UI to tier + interval. */
function _applyPricingUI() {
  const founderTier = _planTier === 'founder' && _founderAvailable;
  const info = _pricingDisplay();

  const promoFounder = document.getElementById('promo-founder-block');
  if (promoFounder) {
    promoFounder.hidden = !_founderAvailable;
    promoFounder.querySelectorAll('.pro-billing-opt').forEach(btn => {
      btn.classList.toggle('is-active', founderTier && btn.dataset.interval === _billingInterval);
    });
  }

  document.querySelectorAll('.founder-deal-block').forEach(el => {
    if (el.id === 'promo-founder-block') return;
    el.hidden = !founderTier;
  });

  const spotsBar = document.getElementById('founder-spots-bar');
  if (spotsBar) spotsBar.hidden = !_founderAvailable;

  document.querySelectorAll('.founder-interval-toggle').forEach(group => {
    if (group.id === 'promo-founder-block') return;
    group.hidden = !founderTier;
    group.querySelectorAll('.pro-billing-opt').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.interval === _billingInterval);
    });
  });

  document.querySelectorAll('.js-show-pro-standard').forEach(btn => {
    if (btn.closest('#account-monetize-zone')) {
      btn.hidden = !_founderAvailable || _showStandardPricing;
      return;
    }
    btn.hidden = !founderTier;
  });

  document.querySelectorAll('.pro-standard-billing').forEach(el => {
    if (el.id === 'promo-standard-billing') {
      el.hidden = _founderAvailable && founderTier && !_showStandardPricing;
      return;
    }
    el.hidden = founderTier;
  });

  document.querySelectorAll('.pro-standard-billing .pro-billing-opt, .pro-billing-toggle[data-pricing-scope] .pro-billing-opt').forEach(btn => {
    if (btn.closest('.founder-interval-toggle')) return;
    if (!btn.closest('.pro-standard-billing') && !btn.closest('#promo-standard-billing')) return;
    btn.classList.toggle('is-active', btn.dataset.interval === _billingInterval);
  });

  document.querySelectorAll('.js-founder-monthly-label').forEach(el => {
    el.textContent = window.Config.EARLY_ADOPTER_MONTHLY_PRICE_LABEL;
  });
  document.querySelectorAll('.js-founder-lifetime-label').forEach(el => {
    el.textContent = window.Config.EARLY_ADOPTER_LIFETIME_PRICE_LABEL;
  });

  const heroBadge = document.getElementById('pro-hero-badge');
  if (heroBadge) heroBadge.classList.toggle('is-hidden', !founderTier);

  _updateFounderProgressBar();

  const promoPrice = document.getElementById('promo-pro-price');
  const promoPeriod = document.getElementById('promo-pro-period');
  const heroPrice = document.getElementById('pro-hero-price');
  const nextAmount = info.amount;
  const nextPeriod = ' ' + info.period.trim();
  if (promoPrice && promoPrice.textContent !== nextAmount && heroPrice) {
    heroPrice.classList.add('is-updating');
    requestAnimationFrame(() => {
      if (promoPrice) promoPrice.textContent = nextAmount;
      if (promoPeriod) promoPeriod.textContent = nextPeriod;
      heroPrice.classList.remove('is-updating');
    });
  } else {
    if (promoPrice) promoPrice.textContent = nextAmount;
    if (promoPeriod) promoPeriod.textContent = nextPeriod;
  }

  document.querySelectorAll('.js-pro-monthly-label').forEach(el => {
    el.textContent = window.Config.PRO_MONTHLY_PRICE_LABEL;
  });
  document.querySelectorAll('.js-pro-yearly-label').forEach(el => {
    el.textContent = window.Config.PRO_YEARLY_PRICE_LABEL;
  });
  const monthlyPrice = document.getElementById('upgrade-monthly-price');
  const yearlyPrice = document.getElementById('upgrade-yearly-price');
  if (monthlyPrice) monthlyPrice.textContent = window.Config.PRO_MONTHLY_PRICE_LABEL;
  if (yearlyPrice) yearlyPrice.textContent = window.Config.PRO_YEARLY_PRICE_LABEL;

  const showYearlySavings = !founderTier && _billingInterval === 'yearly';
  document.querySelectorAll('.pro-annual-savings').forEach(el => {
    el.hidden = !showYearlySavings;
    if (showYearlySavings) el.textContent = info.savings;
  });

  const ctaLabel = document.getElementById('upgrade-cta-label');
  if (ctaLabel) ctaLabel.textContent = info.cta;

  const noteEl = document.getElementById('upgrade-billing-note');
  if (noteEl) noteEl.textContent = info.note;

  const promoCta = document.getElementById('btn-upgrade-pro');
  if (promoCta) promoCta.textContent = info.cta + ' →';
}

/** Wire pricing toggles and load founder availability. */
async function initProPricing() {
  if (!window.Config) return;

  await _refreshEarlyAdopterStatus(true);

  document.querySelectorAll('.js-show-pro-standard').forEach(btn => {
    btn.addEventListener('click', () => {
      _planTier = 'standard';
      _billingInterval = 'monthly';
      if (btn.closest('#account-monetize-zone')) _showStandardPricing = true;
      _applyPricingUI();
    });
  });

  document.querySelectorAll('.pro-billing-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      const interval = btn.dataset.interval;
      if (!interval || interval === _billingInterval) return;
      _billingInterval = interval;
      if (interval === 'yearly') _planTier = 'standard';
      else if (_founderAvailable && (interval === 'monthly' || interval === 'lifetime')) {
        _planTier = 'founder';
        if (btn.closest('#account-monetize-zone')) _showStandardPricing = false;
      }
      _applyPricingUI();
    });
  });
}

/**
 * Open Stripe Checkout via the Edge Function.
 * Falls back to the website upgrade page if Supabase isn't configured
 * or if the network request fails.
 */
async function _openStripeCheckout() {
  // If Supabase is not configured, go straight to the website
  if (!window.Config?.isConfigured || !window.Referral?.createCheckout) {
    _openTab(PAYMENT_URL);
    return;
  }

  _setUpgradeBtnState(true, 'Opening checkout…');

  try {
    const url = await window.Referral.createCheckout({
      planTier: _planTier === 'founder' && _founderAvailable ? 'founder' : 'standard',
      billingInterval: _billingInterval,
    });
    _openTab(url);
  } catch (err) {
    if (err.errorCode === 'already_subscribed') {
      showToast('You already have an active subscription!', false);
    } else if (err.errorCode === 'founder_sold_out') {
      await _refreshEarlyAdopterStatus(true);
      showToast('Founder pricing sold out — showing PRO standard pricing.', false);
    } else {
      console.warn('[settings] createCheckout failed, falling back:', err.message);
      _openTab(PAYMENT_URL);
    }
  } finally {
    _setUpgradeBtnState(false);
  }
}

/**
 * Cancel the current Stripe subscription (at period end).
 * Shows confirmation dialog before proceeding.
 */
async function _cancelSubscription(premiumStatus) {
  const endsAt = premiumStatus?.bonusExpiresAt
    ? new Date(premiumStatus.bonusExpiresAt).toLocaleDateString()
    : null;

  const msg = endsAt
    ? `Cancel your subscription? You'll keep Unlimited access until ${endsAt}.`
    : 'Cancel your subscription? You\'ll keep access until the end of your billing period.';

  if (!window.confirm(msg)) return;

  const btn = document.getElementById('btn-cancel-sub');
  if (btn) { btn.disabled = true; btn.textContent = 'Canceling…'; }

  try {
    const result = await window.Referral.cancelSubscription();
    const ends   = result.subscriptionEndsAt
      ? new Date(result.subscriptionEndsAt).toLocaleDateString()
      : 'end of billing period';
    showToast(`Subscription canceled — access until ${ends}`);

    // Refresh section after short delay to reflect new status
    setTimeout(() => location.reload(), 2000);
  } catch (err) {
    showToast('Could not cancel — please try again or contact support.', true);
    if (btn) { btn.disabled = false; btn.textContent = 'Cancel Subscription'; }
  }
}

function initUpgrade(premiumStatus) {
  const upgradeSection = document.getElementById('section-upgrade');
  const manageSection  = document.getElementById('section-manage-sub');

  const isPremium = window.Subscription.isUnlimited(premiumStatus);

  const isStripeSub = (typeof premiumStatus === 'object')
    ? premiumStatus.source === 'stripe'
    : false;

  const isActiveOrPastDue = isStripeSub && (
    premiumStatus.subscriptionStatus === 'active' ||
    premiumStatus.subscriptionStatus === 'past_due'
  );

  // ── Free user: show upgrade section ─────────────────────
  if (!isPremium) {
    if (upgradeSection) upgradeSection.style.display = '';
    if (manageSection)  manageSection.style.display  = 'none';

    document.getElementById('btn-upgrade')?.addEventListener('click', _openStripeCheckout);
    return;
  }

  // ── Premium user: hide upgrade section ──────────────────
  if (upgradeSection) upgradeSection.style.display = 'none';

  // ── Active Stripe subscriber: show manage section ────────
  if (isActiveOrPastDue && manageSection) {
    manageSection.style.display = '';

    // Subscription status label
    const statusEl = document.getElementById('sub-status-label');
    if (statusEl) {
      const sub = premiumStatus.subscriptionStatus;
      statusEl.textContent = sub === 'past_due' ? 'Payment pending' : 'Active';
      statusEl.className   = 'sub-status-label ' + (sub === 'past_due' ? 'status-warn' : 'status-ok');
    }

    // Renewal date
    const renewEl = document.getElementById('sub-renewal-date');
    if (renewEl && premiumStatus.subscriptionEndsAt) {
      const d = new Date(premiumStatus.subscriptionEndsAt);
      renewEl.textContent = `Renews on ${d.toLocaleDateString()}`;
    }

    // Cancel button
    document.getElementById('btn-cancel-sub')?.addEventListener('click', () => {
      _cancelSubscription(premiumStatus);
    });
  } else if (manageSection) {
    manageSection.style.display = 'none';
  }
}


/* ═══════════════════════════════════════════════════════════
   FOOTER LINKS
═══════════════════════════════════════════════════════════ */

function initFooterLinks() {
  document.getElementById('btn-open-dashboard')?.addEventListener('click', () => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
      chrome.tabs.create({ url: chrome.runtime.getURL('pages/dashboard.html') });
    }
  });

  document.getElementById('btn-open-history')?.addEventListener('click', () => {
    if (typeof chrome !== 'undefined' && chrome.tabs) {
      chrome.tabs.create({ url: chrome.runtime.getURL('pages/history.html') });
    }
  });
}


/* ═══════════════════════════════════════════════════════════
   VERSION
═══════════════════════════════════════════════════════════ */

function initVersion() {
  const el = document.getElementById('settings-version');
  if (!el) return;
  try {
    const v = typeof chrome !== 'undefined'
      ? chrome.runtime.getManifest()?.version
      : null;
    if (v) el.textContent = `v${v}`;
  } catch (_) { /* leave default */ }
}


/* ═══════════════════════════════════════════════════════════
   ACCOUNT ZONE — Referral Stats, Plan Cards, ZeroBounce Widget
═══════════════════════════════════════════════════════════ */

let _acct_referralLink = null;

function initAccountZone(premiumStatus) {
  const isPremium = window.Subscription.isUnlimited(premiumStatus);

  // ── Plan state: hide upgrade card for paid users ─────────
  const proHero = document.getElementById('pro-hero-card');
  if (proHero) proHero.style.display = isPremium ? 'none' : '';

  const inviteBanner = document.getElementById('invite-banner');
  if (inviteBanner) inviteBanner.classList.toggle('invite-banner--solo', isPremium);

  // ── ZeroBounce widget lock ───────────────────────────────
  const zbWidget = document.getElementById('zb-widget');
  if (zbWidget) zbWidget.classList.toggle('zb-locked', !isPremium);
  if (isPremium) _acct_zbUpdateWidget();

  // ── btn-upgrade-pro ──────────────────────────────────────
  document.getElementById('btn-upgrade-pro')?.addEventListener('click', _openStripeCheckout);
  document.getElementById('zb-lock-upgrade-btn')?.addEventListener('click', _openStripeCheckout);

  // ── Referral modal ───────────────────────────────────────
  document.getElementById('btn-referral')?.addEventListener('click', _acct_openReferralModal);
  document.getElementById('modal-referral-close')?.addEventListener('click', _acct_closeReferralModal);
  document.getElementById('modal-referral')?.addEventListener('click', e => {
    if (e.target === document.getElementById('modal-referral')) _acct_closeReferralModal();
  });

  // ── Referral code copy ───────────────────────────────────
  document.getElementById('ref-stats-code')?.addEventListener('click', async () => {
    const link = _acct_referralLink || await window.Referral?.getLink();
    if (link) {
      navigator.clipboard?.writeText(link).then(() => showToast('Referral link copied!'));
    } else {
      showToast('Could not generate referral link. Try again.', true);
    }
  });

  // ── Referral link copy btn inside modal ──────────────────
  document.getElementById('ref-link-copy-btn')?.addEventListener('click', async () => {
    const linkEl  = document.getElementById('ref-link-display');
    const copyBtn = document.getElementById('ref-link-copy-btn');
    const link    = linkEl?.textContent?.trim();
    if (!link || link === 'Generating your link…') return;
    try {
      await navigator.clipboard.writeText(link);
      if (copyBtn) {
        copyBtn.textContent = '✓ Copied';
        copyBtn.classList.add('copied');
        setTimeout(() => { copyBtn.textContent = 'Copy'; copyBtn.classList.remove('copied'); }, 2000);
      }
      showToast('Referral link copied! Share it to earn 14 free days.');
    } catch (_) {
      showToast('Could not copy — please copy manually.', true);
    }
  });

  // ── ZeroBounce widget event listeners ────────────────────
  _acct_zbUpdateWidget();

  if (typeof chrome !== 'undefined' && chrome.storage) {
    chrome.storage.local.get(['le_auto_verif'], d => {
      const toggle = document.getElementById('zb-auto-toggle');
      if (toggle) toggle.checked = d.le_auto_verif === true;
    });
  }

  document.getElementById('zb-auto-toggle')?.addEventListener('change', e => {
    if (typeof chrome !== 'undefined' && chrome.storage)
      chrome.storage.local.set({ le_auto_verif: e.target.checked });
  });

  document.getElementById('zb-btn-topup')?.addEventListener('click', async () => {
    const btn = document.getElementById('zb-btn-topup');
    if (!btn || btn.disabled) return;
    btn.disabled = true;
    btn.textContent = 'Loading…';
    try {
      const data = await storageGet(['le_install_id']);
      const installId = data.le_install_id;
      const topupUrl  = window.Config?.TOPUP_SESSION_URL;
      const anonKey   = window.Config?.SUPABASE_ANON_KEY || '';
      if (!installId || !topupUrl) {
        showToast('Top-up not configured', true);
        btn.disabled = false; btn.textContent = '+500 credite · $5.99';
        return;
      }
      const resp = await fetch(topupUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': anonKey, 'Authorization': 'Bearer ' + anonKey },
        body: JSON.stringify({ installId }),
      });
      const json = await resp.json();
      if (json.url) { _openTab(json.url); }
      else { showToast(json.error || 'Top-up unavailable', true); }
    } catch (e) {
      showToast('Network error — try again', true);
    } finally {
      btn.disabled = false; btn.textContent = '+500 credite · $5.99';
    }
  });

  document.getElementById('zb-btn-export')?.addEventListener('click', async () => {
    const btn = document.getElementById('zb-btn-export');
    if (!btn || btn.disabled) return;
    btn.disabled = true; btn.textContent = 'Exporting…';
    try {
      const data      = await storageGet(['le_install_id']);
      const installId = data.le_install_id;
      const exportUrl = window.Config?.EXPORT_VERIFICATIONS_URL;
      const anonKey   = window.Config?.SUPABASE_ANON_KEY || '';
      if (!installId || !exportUrl) { showToast('Export unavailable', true); return; }
      const resp = await fetch(exportUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': anonKey, 'Authorization': 'Bearer ' + anonKey },
        body: JSON.stringify({ installId }),
      });
      if (!resp.ok) { const err = await resp.json().catch(() => ({})); showToast(err.error || 'Export failed', true); return; }
      const blob = await resp.blob();
      const blobUrl = URL.createObjectURL(blob);
      const filename = 'verifications_' + new Date().toISOString().slice(0, 10) + '.csv';
      if (typeof chrome !== 'undefined' && chrome.downloads) chrome.downloads.download({ url: blobUrl, filename });
      showToast('CSV downloaded!');
    } catch (e) {
      showToast('Network error — try again', true);
    } finally {
      btn.disabled = false; btn.textContent = 'Verification CSV';
    }
  });

  // ── Load referral stats ──────────────────────────────────
  _acct_initReferralStats(premiumStatus);
}

function _acct_zbUpdateWidget() {
  if (!window.Verifier) return;
  window.Verifier.checkUsage().then(({ used, limit, topup_credits }) => {
    const fill     = document.getElementById('zb-bar-fill');
    const label    = document.getElementById('zb-bar-label');
    const topupRow = document.getElementById('zb-topup-row');
    const topupCnt = document.getElementById('zb-topup-count');
    const displayLimit = limit > 0 ? limit : EMAIL_VERIF_PAID_LIMIT;
    const pct = displayLimit > 0 ? Math.min(100, (used / displayLimit) * 100) : 0;
    if (fill) { fill.style.width = pct + '%'; fill.classList.toggle('zb-bar--danger', pct >= 90); }
    if (label) label.textContent = used + ' / ' + displayLimit + ' · 30 days';
    if (topupRow) topupRow.style.display = (topup_credits > 0) ? 'flex' : 'none';
    if (topupCnt) topupCnt.textContent = topup_credits;
  });
}

async function _acct_initReferralStats(premiumStatus) {
  if (!window.Referral) return;
  const installsEl = document.getElementById('ref-stat-installs');
  const paidEl     = document.getElementById('ref-stat-paid');
  const daysEl     = document.getElementById('ref-stat-days');
  const codeEl     = document.getElementById('ref-stats-code');
  const bonusEl    = document.getElementById('ref-bonus-banner');
  const bonusLbl   = document.getElementById('ref-bonus-label');

  try {
    const stats = await window.Referral.getStats();

    function _setStat(el, value) {
      if (!el) return;
      el.classList.remove('loading');
      el.textContent = value ?? 0;
    }
    _setStat(installsEl, stats.stats?.installs);
    _setStat(paidEl,     stats.stats?.paid);
    _setStat(daysEl,     stats.stats?.freeDays);
    if (codeEl && stats.referralCode) codeEl.textContent = stats.referralCode;

    const fetchedLink = await window.Referral.getLink();
    if (fetchedLink) _acct_referralLink = fetchedLink;

    if (stats.earlyAdopter) {
      _earlyAdopterStatus = stats.earlyAdopter;
      _founderAvailable = !!stats.earlyAdopter.available;
      if (!_founderAvailable) _planTier = 'standard';
      else if (_planTier !== 'standard') _planTier = 'founder';
      _applyPricingUI();
    }

    if (stats.bonusExpiresAt && new Date(stats.bonusExpiresAt) > new Date()) {
      const label = await window.Referral.bonusExpiryLabel();
      if (bonusEl) bonusEl.classList.add('visible');
      if (bonusLbl) bonusLbl.textContent = label || 'Unlimited bonus active';
    }

    // Re-apply plan state after fresh server sync
    const freshData = await storageGet(Object.values(KEYS));
    const freshStatus = window.Subscription.computeAccess(freshData);
    const proHero = document.getElementById('pro-hero-card');
    if (proHero) proHero.style.display = freshStatus.hasAccess ? 'none' : '';
    const inviteBanner = document.getElementById('invite-banner');
    if (inviteBanner) {
      inviteBanner.classList.toggle('invite-banner--solo', freshStatus.hasAccess);
    }
    const zbWidget = document.getElementById('zb-widget');
    if (zbWidget) zbWidget.classList.toggle('zb-locked', !freshStatus.hasAccess);
    if (freshStatus.hasAccess) _acct_zbUpdateWidget();

  } catch (e) {
    ['ref-stat-installs','ref-stat-paid','ref-stat-days'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.remove('loading'); el.textContent = '—'; }
    });
    if (codeEl) codeEl.textContent = '—';
  }
}

function _acct_openReferralModal() {
  const overlay = document.getElementById('modal-referral');
  if (!overlay) return;
  overlay.classList.add('open');
  overlay.style.display = '';
  _acct_renderReferralModal();
}

function _acct_closeReferralModal() {
  const overlay = document.getElementById('modal-referral');
  if (!overlay) return;
  overlay.classList.remove('open');
  setTimeout(() => { overlay.style.display = 'none'; }, 200);
}

async function _acct_renderReferralModal() {
  const linkEl     = document.getElementById('ref-link-display');
  const paidEl     = document.getElementById('ref-modal-paid-num');
  const daysEl     = document.getElementById('ref-modal-days-num');
  const installsEl = document.getElementById('ref-modal-installs-num');
  const bonusEl    = document.getElementById('ref-modal-bonus');
  const bonusLblEl = document.getElementById('ref-modal-bonus-label');

  if (!window.Referral) return;

  if (_acct_referralLink) {
    if (linkEl) linkEl.textContent = _acct_referralLink;
  } else {
    try {
      const link = await window.Referral.getLink();
      _acct_referralLink = link;
      if (linkEl) linkEl.textContent = link || 'Could not generate link — try again.';
    } catch (_) {
      if (linkEl) linkEl.textContent = 'Could not generate link — try again.';
    }
  }

  try {
    await window.Referral.invalidateCache?.();
    const stats = await window.Referral.getStats();
    if (paidEl)     paidEl.textContent     = stats.stats?.paid     ?? 0;
    if (daysEl)     daysEl.textContent     = stats.stats?.freeDays ?? 0;
    if (installsEl) installsEl.textContent = stats.stats?.installs ?? 0;
    if (stats.bonusExpiresAt && new Date(stats.bonusExpiresAt) > new Date()) {
      const label = await window.Referral.bonusExpiryLabel();
      if (bonusEl)    bonusEl.classList.add('visible');
      if (bonusLblEl) bonusLblEl.textContent = label || 'Your Unlimited bonus is active';
    } else {
      bonusEl?.classList.remove('visible');
    }
  } catch (_) {}
}


/* ═══════════════════════════════════════════════════════════
   SECTION 3b — ICP KEYWORDS  (item 8)
═══════════════════════════════════════════════════════════ */

function initIcpKeywords(savedList) {
  const tagsEl = document.getElementById('icp-tags');
  const input  = document.getElementById('input-icp');
  const addBtn = document.getElementById('btn-icp-add');
  if (!tagsEl || !input) return;

  const MAX_KEYWORDS = 20;
  let list = [...savedList];
  renderTags();

  function renderTags() {
    tagsEl.innerHTML = '';
    if (!list.length) {
      tagsEl.innerHTML = `<span style="font-size:12px;color:var(--text-dim);line-height:2">No ICP keywords yet</span>`;
      return;
    }
    list.forEach(item => {
      const tag = document.createElement('span');
      tag.className = 'bl-tag';
      tag.innerHTML = `${_escHtml(item)}<button class="bl-tag-remove" aria-label="Remove ${_escHtml(item)}">✕</button>`;
      tag.querySelector('.bl-tag-remove').addEventListener('click', () => removeItem(item));
      tagsEl.appendChild(tag);
    });
  }

  function addItem(raw) {
    const val = raw.trim().toLowerCase();
    if (!val) return;
    if (list.length >= MAX_KEYWORDS) { showToast('Maximum 20 keywords reached', true); return; }
    if (list.includes(val)) { showToast(`"${val}" already added`, true); return; }
    list.push(val);
    renderTags();
    savePersist();
    showToast(`ICP keyword "${val}" added`);
  }

  function removeItem(item) {
    list = list.filter(i => i !== item);
    renderTags();
    savePersist();
  }

  async function savePersist() {
    await storageSet({ le_icp_keywords: list });
  }

  addBtn?.addEventListener('click', () => { addItem(input.value); input.value = ''; input.focus(); });
  input?.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); addItem(input.value); input.value = ''; }
  });
}
