/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — popup.js  (Side Panel)
   - UI navigation, modals, filter tabs, copy
   - Email verification via ZeroBounce + feedback loop
   - PAGE_CHANGED listener: auto-detects current site
═══════════════════════════════════════════════════════════ */

'use strict';

// ─── Current Page Tracking ───────────────────────────────

let _currentPageHostname = '';

/**
 * Extract a clean hostname from a URL string.
 * Returns something like "laserdentmedical.ro"
 */
function _hostnameFromUrl(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url || '—';
  }
}

/**
 * Update every place in the UI that shows the current page URL.
 */
function updateCurrentPage(url) {
  const hostname = _hostnameFromUrl(url);
  _currentPageHostname = hostname;

  // Main screen — small bar below logo
  const bar = document.getElementById('current-page-url');
  if (bar) bar.textContent = hostname || '—';
}

// Keep a live port so background.js knows the panel is open (used for toggle)
if (typeof chrome !== 'undefined' && chrome.runtime?.connect) {
  chrome.runtime.connect({ name: 'le-side-panel' });
}

// Listen for messages from background.js
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'PAGE_CHANGED') {
    updateCurrentPage(msg.url);
  }
  if (msg.type === 'ZB_TOPUP_CONFIRMED') {
    chrome.storage.local.remove('le_topup_confirmed');
    showToast('Topup successful! Credits will appear after your next verification.');
    window._zbUpdateWidget?.();
  }
});

// On first load, ask the active tab for its URL
chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  if (tabs[0]?.url) updateCurrentPage(tabs[0].url);
});


// ─── Screen Navigation ───────────────────────────────────

const screens = document.querySelectorAll('.screen');

/** Screens that map to a bottom-nav button */
const NAV_SCREEN_MAP = {
  'screen-main':    'nav-home',
  'screen-history': 'btn-history',
  'screen-stats':   'btn-stats',
};

/** Update active state on the bottom nav */
function _updateBottomNav(screenId) {
  document.querySelectorAll('.bottom-nav-btn').forEach(btn => btn.classList.remove('active'));
  const activeId = NAV_SCREEN_MAP[screenId];
  if (activeId) document.getElementById(activeId)?.classList.add('active');
}

/** Show a screen by id, hide all others */
function showScreen(id) {
  screens.forEach(s => s.classList.toggle('active', s.id === id));
  _updateBottomNav(id);
  if (typeof window._syncZbWidgetVisibility === 'function') window._syncZbWidgetVisibility();
}

/** nav buttons with data-nav="screen-id" */
document.querySelectorAll('[data-nav]').forEach(btn => {
  btn.addEventListener('click', () => showScreen(btn.dataset.nav));
});

/** Back buttons go to main menu */
document.querySelectorAll('[data-back]').forEach(btn => {
  btn.addEventListener('click', () => showScreen('screen-main'));
});

/** Home nav button */
document.getElementById('nav-home')?.addEventListener('click', () => showScreen('screen-main'));


// ─── Keyboard Shortcuts ───────────────────────────────────

document.addEventListener('keydown', e => {
  const mod = e.metaKey || e.ctrlKey;

  if (mod && e.key === 'a') {
    e.preventDefault();
    document.getElementById('btn-select-all')?.click();
  }

  if (mod && e.key === 's') {
    e.preventDefault();
    window.ExportUI.openDownloadModal();
  }

  if (e.key === 'Escape') {
    if (document.getElementById('modal-download').classList.contains('open')) {
      window.ExportUI.closeDownloadModal();
    } else if (document.getElementById('modal-referral')?.classList.contains('open')) {
      window.closeReferralModal?.();
    } else {
      showScreen('screen-main');
    }
  }
});




// ─── Storage helpers (chrome.storage with localStorage fallback) ──────────
// Thin callback wrappers — delegate to window.Storage (utils/storage.js) so
// the storage logic lives in exactly one place. Popup.js keeps the callback
// interface because all 23 call sites use it; converting to Promise would
// require a full refactor.
function _storageGet(keys, cb) {
  if (window.Storage) {
    window.Storage.get(keys).then(cb);
  } else if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.get(keys, cb);
  } else {
    const result = {};
    keys.forEach(k => { const v = localStorage.getItem(k); if (v !== null) try { result[k] = JSON.parse(v); } catch { result[k] = v; } });
    cb(result);
  }
}
function _storageSet(obj, cb) {
  if (window.Storage) {
    window.Storage.set(obj).then(cb || (() => {})).catch(err => {
      console.error('[storage] set failed:', err.message);
      showToast('⚠ Storage full — consider clearing History to free space');
    });
  } else if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.set(obj, cb || (() => {}));
  } else {
    Object.entries(obj).forEach(([k, v]) => {
      if (v === null || v === undefined) localStorage.removeItem(k);
      else localStorage.setItem(k, JSON.stringify(v));
    });
    if (cb) cb();
  }
}

// ─── HTML escaping ───────────────────────────────────────
function _escHtml(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function _dedupSocialLinks(links) {
  if (!Array.isArray(links)) return [];
  const seenPlatform = new Set();
  const seenUrl      = new Set();
  return links.filter(s => {
    if (!s || !s.url) return false;
    const urlKey = s.url.replace(/\/$/, '').toLowerCase();
    if (seenUrl.has(urlKey)) return false;
    seenUrl.add(urlKey);
    if (s.platform) {
      if (seenPlatform.has(s.platform)) return false;
      seenPlatform.add(s.platform);
    }
    return true;
  });
}



// ─── Email Capture (mandatory first-launch) ───────────────

function initOnboarding() {
  _storageGet(['le_onboarding_done', 'le_google_email'], data => {
    // Already has email → skip email capture, go straight to tips if not done
    if (data.le_google_email) {
      if (!data.le_onboarding_done) {
        document.getElementById('onboarding-overlay')?.classList.add('active');
      }
      return;
    }
    // No email yet → try silent Google identity first
    _tryAutoEmail(data.le_onboarding_done);
  });
}

async function _tryAutoEmail(onboardingDone) {
  try {
    if (typeof chrome !== 'undefined' && chrome.identity?.getProfileUserInfo) {
      const identity = await chrome.identity.getProfileUserInfo({ accountStatus: 'ANY' });
      if (identity?.email) {
        await _saveEmail(identity.email);
        if (!onboardingDone) {
          document.getElementById('onboarding-overlay')?.classList.add('active');
        }
        return;
      }
    }
  } catch (_) {}
  // Fallback: show mandatory email capture screen
  document.getElementById('email-capture-overlay')?.classList.add('active');
}

async function _saveEmail(email) {
  // Always save locally first — extension works regardless of server sync.
  _storageSet({ le_google_email: email });

  // Best-effort server sync: update referral_users row for this install_id.
  // Failure here is non-critical (email is stored locally), but we log it
  // so network issues are visible in DevTools.
  try {
    const { le_install_id } = await new Promise(r => _storageGet(['le_install_id'], r));
    if (!le_install_id || !window.Config?.SUPABASE_URL) return;
    const resp = await fetch(`${window.Config.SUPABASE_URL}/rest/v1/referral_users?install_id=eq.${le_install_id}`, {
      method: 'PATCH',
      headers: {
        'apikey': window.Config.SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${window.Config.SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal',
      },
      body: JSON.stringify({ email }),
    });
    if (!resp.ok) console.warn('[LeadExcavator] Email sync failed:', resp.status);
  } catch (err) {
    console.warn('[LeadExcavator] Email sync network error:', err.message);
  }
}

// Google button
document.getElementById('btn-email-google')?.addEventListener('click', async () => {
  const btn = document.getElementById('btn-email-google');
  btn.textContent = 'Connecting…'; btn.disabled = true;
  let _success = false;
  try {
    if (typeof chrome !== 'undefined' && chrome.identity?.getProfileUserInfo) {
      const identity = await chrome.identity.getProfileUserInfo({ accountStatus: 'ANY' });
      if (identity?.email) {
        _success = true;
        await _saveEmail(identity.email);
        _closeEmailCapture();
        return;
      }
    }
    // identity returned empty — show manual input
    document.getElementById('email-capture-error').textContent = 'Could not detect Google account. Enter email manually.';
  } catch (e) {
    document.getElementById('email-capture-error').textContent = 'Could not connect. Enter email manually.';
  } finally {
    if (!_success) {
      btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg> Continue with Google`;
      btn.disabled = false;
    }
  }
});

// Manual submit
document.getElementById('btn-email-submit')?.addEventListener('click', _submitManualEmail);
document.getElementById('email-capture-input')?.addEventListener('keydown', e => {
  if (e.key === 'Enter') _submitManualEmail();
});

async function _submitManualEmail() {
  const input  = document.getElementById('email-capture-input');
  const errEl  = document.getElementById('email-capture-error');
  const btn    = document.getElementById('btn-email-submit');
  const email  = input?.value?.trim().toLowerCase();
  const valid  = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (!valid) { errEl.textContent = 'Please enter a valid email address.'; return; }
  errEl.textContent = '';
  if (btn) { btn.textContent = 'Saving…'; btn.disabled = true; }
  await _saveEmail(email);
  if (btn) { btn.textContent = 'Continue →'; btn.disabled = false; }
  _closeEmailCapture();
}

function _closeEmailCapture() {
  document.getElementById('email-capture-overlay')?.classList.remove('active');
  // Show onboarding tips if not done yet
  _storageGet(['le_onboarding_done'], data => {
    if (!data.le_onboarding_done) {
      document.getElementById('onboarding-overlay')?.classList.add('active');
    }
  });
}

// ─── Onboarding tips ──────────────────────────────────────

document.querySelectorAll('.tip-next').forEach(btn => {
  btn.addEventListener('click', () => {
    const to = btn.dataset.to;
    if (to === 'done') {
      finishOnboarding();
    } else {
      document.querySelectorAll('.tip-bubble').forEach(b => b.style.display = 'none');
      const next = document.getElementById(`tip-${to}`);
      if (next) next.style.display = '';
    }
  });
});

document.getElementById('onboarding-skip')?.addEventListener('click', finishOnboarding);

function finishOnboarding() {
  document.getElementById('onboarding-overlay')?.classList.remove('active');
  _storageSet({ le_onboarding_done: true });
}


// ─── Plan quotas (Free Plan only) ─────────────────────────
//
const PAYMENT_URL    = 'https://leadexcavator.com/upgrade'; // fallback if Stripe not configured

const QUOTA_RING_CIRC = 100;

/** Show / hide the 4-ring quota row on the main screen. */
function _setMainQuotaRingsVisible(unlimited) {
  const row = document.getElementById('main-quota-rings');
  if (row) row.style.display = unlimited ? 'none' : '';
}

/** Update one circular quota ring (used / total + green fill). */
function _updateQuotaRing(ringId, usedElId, totalElId, used, limit) {
  const ring = document.getElementById(ringId);
  if (!ring) return;

  const capped = Math.min(used, limit);
  const pct    = limit > 0 ? (capped / limit) * 100 : 0;

  const usedEl  = document.getElementById(usedElId);
  const totalEl = document.getElementById(totalElId);
  if (usedEl)  usedEl.textContent  = capped;
  if (totalEl) totalEl.textContent = limit;

  const progress = ring.querySelector('.quota-ring-progress');
  if (progress) {
    progress.setAttribute('stroke-dashoffset', String(QUOTA_RING_CIRC - (pct / 100) * QUOTA_RING_CIRC));
  }

  ring.classList.toggle('quota-ring-warn', pct >= 70 && pct < 100);
  ring.classList.toggle('quota-ring-full', pct >= 100);
  ring.setAttribute('aria-valuenow', String(capped));
  ring.setAttribute('aria-valuemax', String(limit));
}

/** Returns the current calendar month as "YYYY-MM". */
function _getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Build a short, human-readable label describing current plan/subscription state.
 * Works synchronously with a pre-computed AccessStatus object.
 *
 * @param   {Object} status  Result of window.Subscription.computeAccess(data)
 * @returns {string}
 */


// ─── Stripe Checkout ──────────────────────────────────────
//
//  Calls the Supabase create-checkout Edge Function to get a
//  Stripe-hosted Checkout URL, then opens it in a new tab.
//
//  While loading:
//    - Button text changes to "Opening…" + spinner
//    - Button is disabled to prevent double-clicks
//  On success:  new tab opens with Stripe Checkout
//  On error:    falls back to PAYMENT_URL (website upgrade page)

/**
 * Set all upgrade buttons to a loading or default state.
 * @param {boolean} loading
 */
function _setUpgradeBtnsLoading(loading) {
  const ids = ['btn-upgrade-pro', 'btn-csv-limit-upgrade', 'btn-limit-upgrade', 'btn-outreach-limit-upgrade', 'btn-gmaps-limit-upgrade', 'btn-header-upgrade'];
  ids.forEach(id => {
    const btn = document.getElementById(id);
    if (!btn) return;
    if (loading) {
      btn.dataset.origText = btn.innerHTML;
      btn.innerHTML        = 'Opening…';
      btn.disabled         = true;
      btn.classList.add('btn-loading');
    } else {
      if (btn.dataset.origText) btn.innerHTML = btn.dataset.origText;
      btn.disabled = false;
      btn.classList.remove('btn-loading');
    }
  });
}

/**
 * Open Stripe Checkout. Falls back to the PAYMENT_URL if
 * Referral module is not configured yet.
 */
async function openStripeCheckout() {
  // Guard: don't run if already loading
  const mainBtn = document.getElementById('btn-upgrade-pro');
  if (mainBtn?.disabled) return;

  // Check if Referral module is available and configured
  const referralReady = (
    typeof window.Referral?.createCheckout === 'function'
  );

  if (!referralReady) {
    // Referral not configured — fall back to website
    _openTab(PAYMENT_URL);
    return;
  }

  _setUpgradeBtnsLoading(true);
  try {
    const url = await window.Referral.createCheckout();
    _openTab(url);
  } catch (err) {
    if (err.errorCode === 'already_subscribed') {
      showToast('You already have an active subscription!', false);
    } else {
      console.warn('[popup] createCheckout failed, falling back to payment page:', err.message);
      _openTab(PAYMENT_URL);
    }
  } finally {
    _setUpgradeBtnsLoading(false);
  }
}

/** Open a URL in a new tab (works in extension and plain browser). */
function _openTab(url) {
  if (typeof chrome !== 'undefined' && chrome.tabs) {
    chrome.tabs.create({ url });
  } else {
    window.open(url, '_blank');
  }
}

document.getElementById('btn-csv-limit-upgrade')?.addEventListener('click', openStripeCheckout);
document.getElementById('btn-limit-upgrade')?.addEventListener('click', openStripeCheckout);
document.getElementById('btn-gmaps-limit-upgrade')?.addEventListener('click', openStripeCheckout);
document.getElementById('btn-go-upgrade')?.addEventListener('click', openStripeCheckout);
document.getElementById('btn-upgrade-pro')?.addEventListener('click', openStripeCheckout);
document.getElementById('btn-header-upgrade')?.addEventListener('click', openStripeCheckout);




// ─── Toast ────────────────────────────────────────────────

let toastTimer;

function showToast(msg) {
  _displayToast(msg, false);
}

function showErrorToast(msg) {
  _displayToast(msg, true);
}

function _displayToast(msg, isError) {
  const toast   = document.getElementById('toast');
  const msgEl   = document.getElementById('toast-msg');
  const iconOk  = toast?.querySelector('.toast-icon-ok');
  const iconErr = toast?.querySelector('.toast-icon-err');
  if (!toast || !msgEl) return;
  clearTimeout(toastTimer);
  msgEl.textContent = msg;
  toast.classList.toggle('toast-error', isError);
  toast.classList.add('show');
  if (iconOk)  iconOk.style.display  = isError ? 'none' : '';
  if (iconErr) iconErr.style.display = isError ? '' : 'none';
  toastTimer = setTimeout(() => {
    toast.classList.remove('show', 'toast-error');
    if (iconOk)  iconOk.style.display  = '';
    if (iconErr) iconErr.style.display = 'none';
  }, isError ? 4000 : 2000);
}




// ─── Settings / Graphify shortcuts ────────────────────────

document.getElementById('btn-settings')?.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('pages/settings.html') });
});

// ─── Lead Graph (Graphify) Button ─────────────────────────

document.getElementById('btn-graphify')?.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('pages/graphify.html') });
});





// ─── "Go to Settings" inline link (no-key notice) ────────

document.getElementById('btn-go-settings')?.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('pages/settings.html') });
});


// ═══════════════════════════════════════════════════════════
//  STEP 5 — Export helpers
// ═══════════════════════════════════════════════════════════

/**
 * Walk every .le-card in #cards-wrap and reconstruct contact objects
 * for window.Exporter (CSV / Google Sheets).
 *
 * Each card stores data in dataset attributes:
 *   data-emails, data-phones, data-source-url, data-source-type,
 *   data-email-type, data-verification, data-date-extracted, data-business-name
 *
 * @returns {{ emailContacts: object[], phoneContacts: object[] }}
 */
/**
 * Collect contacts from .le-card elements and return them in the shape
 * expected by window.Exporter (exportCsv / exportSheets).
 *
 * This is the single source of truth for contact collection — used by
 * Manual Scan, CSV-import, History, and any future result screen.
 *
 * @param {string|NodeList|HTMLCollection} [source]
 *   • omit / falsy  → all cards in #cards-wrap   (Manual Scan default)
 *   • CSS selector  → querySelectorAll(selector + ' .le-card')
 *                     e.g. '#csv-cards-wrap'
 *   • NodeList/Array → exactly those card elements
 *                     e.g. a pre-filtered selection
 */
function _collectContactsFromDOM(source) {
  const emailContacts = [];
  const phoneContacts = [];

  let cards;
  if (!source) {
    cards = document.querySelectorAll('#cards-wrap .le-card');
  } else if (typeof source === 'string') {
    cards = document.querySelectorAll(source + ' .le-card');
  } else {
    cards = source; // NodeList / Array passed directly (selection export)
  }

  Array.from(cards).forEach(card => {
    const sourceUrl          = card.dataset.sourceUrl     || '';
    const businessName       = card.dataset.businessName  || '';
    const sourceType         = card.dataset.sourceType    || 'Website';
    const dateExtracted      = card.dataset.dateExtracted || new Date().toISOString();
    const verificationStatus = card.dataset.verification  || 'unverified';

    // Social links — stored as JSON array in dataset.socialLinks
    let socialLinks = [];
    try { socialLinks = JSON.parse(card.dataset.socialLinks || '[]'); } catch (_) {}

    // Emails — comma-separated in dataset.emails; normalise to lowercase
    const emailsStr = (card.dataset.emails || '').trim();
    emailsStr.split(',').map(e => e.trim().toLowerCase()).filter(e => e.includes('@')).forEach(email => {
      emailContacts.push({
        email,
        businessName,
        sourceUrl,
        sourceType,
        verificationStatus,
        feedbackStatus:     card.dataset.feedback || null,
        dateExtracted,
        socialLinks,
      });
    });

    // Phones — comma-separated in dataset.phones
    const phonesStr = (card.dataset.phones || '').trim();
    phonesStr.split(',').map(p => p.trim()).filter(Boolean).forEach(phone => {
      phoneContacts.push({ phone, sourceUrl, dateExtracted, socialLinks });
    });
  });

  return { emailContacts, phoneContacts };
}


// ─── Recent Activity Widget ────────────────────────────────

function _initRecentActivity() {
  function _relativeTime(ts) {
    const diff = Date.now() - ts;
    const m = Math.floor(diff / 60000);
    if (m < 1)  return 'just now';
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  }

  function _render(entries) {
    const wrap    = document.getElementById('recent-activity');
    const list    = document.getElementById('recent-list');
    const counter = document.getElementById('recent-total-leads');
    const strip   = document.getElementById('qs-strip');
    if (!wrap || !list) return;

    // filter only entries that have contacts
    const valid = entries.filter(e => (e.emails?.length || e.phones?.length));
    if (!valid.length) return;

    const recent     = valid.slice(-4).reverse(); // last 4, newest first
    const todayStr    = new Date().toLocaleDateString('en-CA');
    const todayValid  = valid.filter(e => e.timestamp && new Date(e.timestamp).toLocaleDateString('en-CA') === todayStr);
    const scansToday  = todayValid.length;
    const emailsToday = todayValid.reduce((acc, e) => acc + (e.emails?.length || 0), 0);
    const phonesToday = todayValid.reduce((acc, e) => acc + (e.phones?.length || 0), 0);

    // ── Populate stats strip ──
    if (strip) {
      document.getElementById('qs-today').textContent  = scansToday;
      document.getElementById('qs-emails').textContent = emailsToday;
      document.getElementById('qs-phones').textContent = phonesToday;
      strip.style.display = 'flex';
    }

    // ── Populate recent list ──
    counter.textContent = `${valid.length} scan${valid.length !== 1 ? 's' : ''}`;

    list.innerHTML = recent.map(e => {
      const name    = e.businessName || e.hostname || e.url || 'Unknown';
      const count   = (e.emails?.length || 0) + (e.phones?.length || 0);
      const time    = _relativeTime(e.timestamp || 0);
      const checkIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
      return `
        <div class="recent-item" data-url="${e.url || ''}">
          <div class="recent-item-icon">${checkIcon}</div>
          <div class="recent-item-body">
            <span class="recent-item-name">${name}</span>
            <span class="recent-item-meta">${time}</span>
          </div>
          <span class="recent-item-badge">${count} lead${count !== 1 ? 's' : ''}</span>
        </div>`;
    }).join('');

    wrap.style.display = '';

    // click → open detail modal
    list.querySelectorAll('.recent-item').forEach(item => {
      item.addEventListener('click', () => {
        const url = item.dataset.url;
        const entry = recent.find(e => e.url === url);
        if (entry) _openRecentDetailModal(entry);
      });
    });
  }

  function _openRecentDetailModal(entry) {
    const modal  = document.getElementById('recent-detail-modal');
    const nameEl = document.getElementById('rdm-name');
    const urlEl  = document.getElementById('rdm-url');
    const body   = document.getElementById('rdm-body');
    if (!modal) return;

    const copyIcon = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
    const emailIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#818cf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>`;
    const phoneIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6ee7b7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`;

    nameEl.textContent = entry.businessName || entry.hostname || 'Unknown';
    if (entry.url) {
      urlEl.href        = entry.url;
      urlEl.style.display = 'inline-block';
    } else {
      urlEl.style.display = 'none';
    }

    let html = '';

    // Emails
    if (entry.emails?.length) {
      html += `<div class="rdm-section-label">Emails</div>`;
      html += entry.emails.map(e => `
        <div class="rdm-row">
          <span class="rdm-row-icon">${emailIcon}</span>
          <span class="rdm-row-val">${e.email}</span>
          <button class="rdm-copy" data-copy="${e.email}" aria-label="Copy">${copyIcon}</button>
        </div>`).join('');
    }

    // Phones
    if (entry.phones?.length) {
      html += `<div class="rdm-section-label">Phones</div>`;
      html += entry.phones.map(p => {
        const pv = typeof p === 'string' ? p : p.phone;
        return `
        <div class="rdm-row">
          <span class="rdm-row-icon">${phoneIcon}</span>
          <span class="rdm-row-val">${pv}</span>
          <button class="rdm-copy" data-copy="${pv}" aria-label="Copy">${copyIcon}</button>
        </div>`;
      }).join('');
    }

    // Socials
    const _rdmSocials = _dedupSocialLinks(entry.socialLinks);
    if (_rdmSocials.length) {
      html += `<div class="rdm-section-label">Social Links</div>`;
      html += _rdmSocials.map(s => {
        const pIcon = (typeof getSocialPlatformIcon === 'function' && getSocialPlatformIcon(s.platform, 18)) || null;
        const iconHtml = pIcon
          ? `<span class="rdm-row-icon" title="${s.platform}" style="background:none;box-shadow:none">${pIcon}</span>`
          : `<span class="rdm-row-icon" style="background:none;box-shadow:none;font-size:14px">🔗</span>`;
        return `
        <div class="rdm-row">
          ${iconHtml}
          <a class="rdm-social-link" href="${_escHtml(s.url)}" target="_blank" rel="noopener">${_escHtml(s.url)}</a>
          <button class="rdm-copy" data-copy="${_escHtml(s.url)}" aria-label="Copy">${copyIcon}</button>
        </div>`;
      }).join('');
    }

    if (!html) html = `<div class="rdm-empty">No contacts found for this scan.</div>`;

    body.innerHTML = html;

    // Copy buttons
    body.querySelectorAll('.rdm-copy').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        navigator.clipboard?.writeText(btn.dataset.copy).then(() => showToast('Copied!'));
      });
    });

    modal.classList.add('open');
  }

  // Close modal
  const _rdmModal = document.getElementById('recent-detail-modal');
  document.getElementById('rdm-close')?.addEventListener('click', () => _rdmModal?.classList.remove('open'));
  _rdmModal?.addEventListener('click', e => { if (e.target === _rdmModal) _rdmModal.classList.remove('open'); });

  // Load & render
  chrome.storage.local.get(['scanHistory'], ({ scanHistory }) => {
    _render(Array.isArray(scanHistory) ? scanHistory : []);
  });

  // Re-render whenever a new scan is saved
  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.scanHistory) {
        _render(changes.scanHistory.newValue || []);
      }
    });
  }
}


// ─── Init ─────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  // Sync theme from chrome.storage → localStorage (keeps them in sync after Settings changes)
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.get(['le_theme'], r => {
      const theme = r.le_theme || 'dark';
      document.documentElement.setAttribute('data-theme', theme);
      try { localStorage.setItem('le_theme', theme); } catch(_) {}
    });
  }

  // Load CSV delimiter preference (default ';' for European locale)
  _storageGet(['le_csv_delimiter'], d => {
    window._csvDelimiter = d.le_csv_delimiter || ';';
  });

  // Load ICP keywords + build already-scanned hostname index
  _storageGet(['le_icp_keywords', 'le_history'], d => {
    window.Scan.setIcpKeywords(d.le_icp_keywords);
    window.Scan.indexHistoryHosts(d.le_history?.sessions || []);
  });

  initOnboarding();
  window.CsvBulk.initQuota();       // bulk URL quota bar + CSV lockout
  window.Scan.initQuota();          // page scan quota bar + scan lockout
  window.OutreachUI.initQuota();  // outreach generation quota bar + lockout
  window.Gmaps.initQuota();     // Google Maps business quota bar + lockout
  window.CsvBulk.initResumeBanner();
  window.Scan.init();
  window.Account.init(); // ZeroBounce widget listeners + usage bar
  setTimeout(() => window.Account.initReferralStats(), 350);
  _initPopupLeadMeta();
  _initRecentActivity();
  window.OutreachUI.init();

  // ── Real-time plan/quota updates ────────────────────────
  // Re-run quota inits whenever any subscription or usage key changes in
  // storage (e.g. Stripe webhook arrives, background.js updates plan, or
  // a CSV upload is recorded in another context).
  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    const PLAN_KEYS = new Set([
      'le_plan', 'le_plan_expires',
      'le_subscription_status', 'le_subscription_ends_at',
      'le_trial_expires',
    ]);
    const CSV_KEYS  = new Set(['le_bulk_urls', 'le_bulk_month']);
    const SCAN_KEYS     = new Set(['le_scan_count', 'le_scan_month']);
    const OUTREACH_KEYS = new Set(['le_outreach_count', 'le_outreach_month']);
    const GMAPS_KEYS    = new Set(['le_gmaps_count', 'le_gmaps_month']);

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      const keys = Object.keys(changes);
      // Any plan change → full re-init (badges + quota + lockout)
      if (keys.some(k => PLAN_KEYS.has(k) || CSV_KEYS.has(k) || SCAN_KEYS.has(k) || OUTREACH_KEYS.has(k) || GMAPS_KEYS.has(k))) {
        window.CsvBulk.initQuota();
        window.Scan.initQuota();
        window.OutreachUI.initQuota();
        window.Gmaps.initQuota();
      }
      // Theme change → apply immediately
      if ('le_theme' in changes) {
        const theme = changes['le_theme'].newValue || 'dark';
        document.documentElement.setAttribute('data-theme', theme);
        try { localStorage.setItem('le_theme', theme); } catch(_) {}
      }
    });
  }
});


// ═══════════════════════════════════════════════════════════
//  STAR RATING STRIP
// ═══════════════════════════════════════════════════════════
(function initRatingStrip() {
  const STORE_URL = 'https://chromewebstore.google.com/detail/lead-excavator/reviews'; // placeholder – update when published
  const stars = document.querySelectorAll('.rating-strip .star');
  const link  = document.getElementById('rating-link');

  if (!stars.length || !link) return;

  link.href = STORE_URL;

  const highlight = (n) => {
    stars.forEach((s, i) => {
      if (i < n) {
        s.style.color = '#f59e0b';
        s.style.webkitTextStrokeColor = '#f59e0b';
      } else {
        s.style.color = '';
        s.style.webkitTextStrokeColor = '';
      }
    });
  };

  // Default: all outline (no fill)
  highlight(0);

  const REVIEW_URL = 'https://chromewebstore.google.com/detail/lead-excavator/reviews?utm_source=ext_rating#reviews-write';

  // Tooltip element
  const tooltip = document.createElement('div');
  tooltip.id = 'rating-tooltip';
  tooltip.style.cssText = `
    position:fixed; bottom:90px; left:50%; transform:translateX(-50%);
    background:var(--accent); color:#fff; font-size:11px; font-weight:600;
    padding:5px 12px; border-radius:20px; white-space:nowrap;
    z-index:1100; opacity:0; transition:opacity 0.2s; pointer-events:none;
  `;
  tooltip.textContent = '⭐ Apasă Submit în tab-ul deschis!';
  document.body.appendChild(tooltip);

  let tooltipTimer;
  const showTooltip = () => {
    clearTimeout(tooltipTimer);
    tooltip.style.opacity = '1';
    tooltipTimer = setTimeout(() => { tooltip.style.opacity = '0'; }, 3500);
  };

  stars.forEach((star) => {
    const idx = parseInt(star.dataset.i, 10);
    star.addEventListener('mouseenter', () => highlight(idx));
    star.addEventListener('click', (e) => {
      e.preventDefault();
      highlight(idx);
      showTooltip();
      if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
        chrome.tabs.create({ url: REVIEW_URL });
      } else {
        window.open(REVIEW_URL, '_blank');
      }
    });
  });

  link.addEventListener('mouseleave', () => highlight(0));
})();

// ═══════════════════════════════════════════════════════════
/* ═══════════════════════════════════════════════════════════
   POPUP LEAD META — Tags + Notes per contact
═══════════════════════════════════════════════════════════ */

const _PLM_KEY = 'le_lead_meta';
const _PLM_PRESETS = [
  { label: 'Hot',           color: '#EF4444', bg: 'rgba(239,68,68,0.12)',    border: 'rgba(239,68,68,0.25)' },
  { label: 'Follow-up',     color: '#F97316', bg: 'rgba(249,115,22,0.12)',   border: 'rgba(249,115,22,0.25)' },
  { label: 'Interested',    color: '#22C55E', bg: 'rgba(34,197,94,0.12)',    border: 'rgba(34,197,94,0.25)' },
  { label: 'Client',        color: '#3B82F6', bg: 'rgba(59,130,246,0.12)',   border: 'rgba(59,130,246,0.25)' },
  { label: 'Not Interested',color: '#888888', bg: 'rgba(136,136,136,0.10)', border: 'rgba(136,136,136,0.20)' },
  { label: 'Ignore',        color: '#EAB308', bg: 'rgba(234,179,8,0.12)',    border: 'rgba(234,179,8,0.25)' },
];

let _plmCache    = {};   // { contactKey: { tags:[], notes:'' } }
let _plmContact  = null; // current key string
let _plmTags     = [];
let _plmLoaded   = false;

async function _plmLoad() {
  if (_plmLoaded) return;
  if (typeof chrome === 'undefined' || !chrome.storage?.local) { _plmLoaded = true; return; }
  await new Promise(r => chrome.storage.local.get([_PLM_KEY], res => {
    _plmCache = res[_PLM_KEY] || {};
    _plmLoaded = true;
    r();
  }));
}

async function _plmSave() {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  await new Promise(r => chrome.storage.local.set({ [_PLM_KEY]: _plmCache }, r));
}

function _plmGet(key) {
  if (!key) return { tags: [], notes: '' };
  const m = _plmCache[key];
  return m ? { tags: Array.isArray(m.tags) ? m.tags : [], notes: m.notes || '' } : { tags: [], notes: '' };
}

function _plmTagIcon(size = 13) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>`;
}

function _plmMiniTagsHtml(meta) {
  const tags = meta.tags || [];
  const notes = meta.notes || '';
  if (!tags.length && !notes) return '';
  let html = '<div class="le-mini-tags">';
  tags.forEach(tag => {
    const preset = _PLM_PRESETS.find(p => p.label === tag);
    if (preset) {
      html += `<span class="le-mini-tag" style="color:${preset.color};background:${preset.bg};border:1px solid ${preset.border}">${tag}</span>`;
    } else {
      html += `<span class="le-mini-tag le-mini-tag-custom">${tag}</span>`;
    }
  });
  if (notes) {
    html += `<span class="le-note-icon" title="${notes.slice(0,80).replace(/"/g,'&quot;')}"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></span>`;
  }
  html += '</div>';
  return html;
}

function _plmOpenPanel(contactKey, displayName, subText) {
  _plmContact = contactKey;
  const meta = _plmGet(contactKey);
  _plmTags = [...(meta.tags || [])];

  document.getElementById('plm-email').textContent = displayName || contactKey;
  document.getElementById('plm-sub').textContent   = subText || '';
  document.getElementById('plm-notes').value       = meta.notes || '';
  document.getElementById('plm-custom-input').value = '';

  _plmRenderPresets();
  _plmRenderActiveTags();

  document.getElementById('popup-lead-meta-panel').classList.add('open');
}

function _plmRenderPresets() {
  const wrap = document.getElementById('plm-presets');
  if (!wrap) return;
  wrap.innerHTML = '';
  _PLM_PRESETS.forEach(pt => {
    const isActive = _plmTags.includes(pt.label);
    const chip = document.createElement('button');
    chip.className = 'lm-preset-chip' + (isActive ? ' active' : '');
    chip.textContent = pt.label;
    chip.style.setProperty('--chip-color', pt.color);
    chip.style.setProperty('--chip-bg', pt.bg);
    chip.style.setProperty('--chip-border', pt.border);
    chip.addEventListener('click', () => {
      if (_plmTags.includes(pt.label)) {
        _plmTags = _plmTags.filter(t => t !== pt.label);
        chip.classList.remove('active');
      } else {
        _plmTags.push(pt.label);
        chip.classList.add('active');
      }
      _plmRenderActiveTags();
    });
    wrap.appendChild(chip);
  });
}

function _plmRenderActiveTags() {
  const wrap = document.getElementById('plm-active-tags');
  if (!wrap) return;
  if (!_plmTags.length) { wrap.style.display = 'none'; wrap.innerHTML = ''; return; }
  wrap.style.display = 'flex';
  wrap.innerHTML = '';
  _plmTags.forEach(tag => {
    const preset = _PLM_PRESETS.find(p => p.label === tag);
    const pill = document.createElement('span');
    pill.className = 'lm-active-tag';
    if (preset) {
      pill.style.setProperty('--chip-color', preset.color);
      pill.style.setProperty('--chip-bg', preset.bg);
      pill.style.setProperty('--chip-border', preset.border);
    }
    pill.innerHTML = `${tag}<button class="lm-tag-remove" aria-label="Remove">×</button>`;
    pill.querySelector('.lm-tag-remove').addEventListener('click', () => {
      _plmTags = _plmTags.filter(t => t !== tag);
      _plmRenderPresets();
      _plmRenderActiveTags();
    });
    wrap.appendChild(pill);
  });
}

function _plmAddCustomTag() {
  const input = document.getElementById('plm-custom-input');
  if (!input) return;
  const val = input.value.trim();
  if (!val || _plmTags.includes(val)) { input.value = ''; return; }
  _plmTags.push(val);
  input.value = '';
  _plmRenderPresets();
  _plmRenderActiveTags();
}

async function _plmSaveAndClose() {
  if (_plmContact) {
    const notes = (document.getElementById('plm-notes')?.value || '').trim();
    _plmCache[_plmContact] = { tags: [..._plmTags], notes };
    await _plmSave();
    _plmRefreshRows();
    showToast('Saved');
  }
  document.getElementById('popup-lead-meta-panel').classList.remove('open');
  _plmContact = null;
}

function _plmRefreshRows() {
  document.querySelectorAll('#hist-list .le-field-row[data-meta-key]').forEach(row => {
    const key = row.dataset.metaKey;
    const meta = _plmGet(key);
    // update mini tags
    const miniWrap = row.querySelector('.le-mini-tags-wrap');
    if (miniWrap) miniWrap.innerHTML = _plmMiniTagsHtml(meta);
    // update button state
    const btn = row.querySelector('.le-tag-btn');
    if (btn) btn.classList.toggle('has-meta', !!(meta.tags.length || meta.notes));
  });
}

function _initPopupLeadMeta() {
  document.getElementById('plm-close')?.addEventListener('click', () => _plmSaveAndClose());
  document.getElementById('popup-lead-meta-panel')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) _plmSaveAndClose();
  });
  document.getElementById('plm-save-btn')?.addEventListener('click', () => _plmSaveAndClose());
  document.getElementById('plm-add-btn')?.addEventListener('click', () => _plmAddCustomTag());
  document.getElementById('plm-custom-input')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); _plmAddCustomTag(); }
  });
}


