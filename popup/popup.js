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
    _zbUpdateWidget();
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
  if (typeof _syncZbWidgetVisibility === 'function') _syncZbWidgetVisibility();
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
      closeReferralModal();
    } else {
      showScreen('screen-main');
    }
  }
});


// ─── Feedback Dropdowns ───────────────────────────────────

// Color coding for each feedback option
const FEEDBACK_META = {
  'Sent — got reply':  { color: 'var(--green)',    title: 'Sent — got reply' },
  'Sent — no reply':   { color: 'var(--yellow)',   title: 'Sent — no reply' },
  'Real bounce':       { color: 'var(--accent)',   title: 'Real bounce' },
  'Did not send':      { color: 'var(--text-dim)', title: 'Did not send' },
};

/**
 * Single source-of-truth HTML for the per-card feedback dropdown.
 * Derived from FEEDBACK_META so any new option added there
 * automatically appears in every card — Manual Scan and CSV alike.
 */
const _FEEDBACK_ROW_HTML = `
        <div class="le-feedback-row">
          <button class="btn-icon row-feedback" aria-label="Feedback">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
          <div class="feedback-dd">
            ${Object.keys(FEEDBACK_META).map(label => `<button class="fb-opt">${label}</button>`).join('\n            ')}
          </div>
        </div>`;

/**
 * Bind feedback dropdown to a .le-card element.
 * Feedback button lives inside .le-card-body → .le-feedback-row
 */
function bindFeedbackRow(card) {
  const btn = card.querySelector('.row-feedback');
  const dd  = card.querySelector('.feedback-dd');
  if (!btn || !dd) return;

  btn.addEventListener('click', e => {
    e.stopPropagation();
    const isOpen = dd.classList.contains('open');
    document.querySelectorAll('.feedback-dd.open').forEach(d => d.classList.remove('open'));
    if (!isOpen) dd.classList.add('open');
  });

  dd.querySelectorAll('.fb-opt').forEach(opt => {
    opt.addEventListener('click', e => {
      e.stopPropagation();
      dd.classList.remove('open');

      const label = opt.textContent.trim();
      const meta  = FEEDBACK_META[label] || { color: 'var(--text-dim)', title: label };

      // Show / update the indicator dot inside .feedback-wrap
      const wrap = btn.closest('.le-feedback-row');
      let indicator = wrap.querySelector('.fb-indicator');
      if (!indicator) {
        indicator = document.createElement('span');
        indicator.className = 'fb-indicator';
        wrap.insertBefore(indicator, btn);
      }
      indicator.style.background = meta.color;
      indicator.title = meta.title;

      btn.classList.add('has-feedback');
      card.dataset.feedback = label;

      showToast('Feedback saved');
    });
  });
}

document.addEventListener('click', () => {
  document.querySelectorAll('.feedback-dd.open').forEach(d => d.classList.remove('open'));
});



// ─── Delete Selected ─────────────────────────────────────

document.getElementById('btn-delete-selected')?.addEventListener('click', () => {
  const selected = document.querySelectorAll('#cards-wrap .le-card.is-checked');
  if (!selected.length) { showToast('No cards selected'); return; }
  const count = selected.length;
  selected.forEach(card => card.remove());
  window.ExportUI.resetSelectAllLabel();
  window.ExportUI.updateSelCount();
  // Update title card count after deletion
  const wrap = document.getElementById('cards-wrap');
  const topbarTitle = document.getElementById('scan-topbar-title');
  if (topbarTitle && wrap) {
    const cardCount = wrap.querySelectorAll('.le-card').length;
    if (cardCount === 0) topbarTitle.textContent = 'Results';
    else if (cardCount === 1) topbarTitle.textContent = wrap.querySelector('.le-card-name')?.textContent || 'Results';
    else topbarTitle.textContent = `Results · ${cardCount} sites`;
  }
  showToast(`${count} contact${count !== 1 ? 's' : ''} deleted`);
});

// ─── Multi-page Prompt (scan screen) ─────────────────────

document.getElementById('btn-multipage-no')?.addEventListener('click', () => {
  document.getElementById('multipage-prompt').classList.remove('visible');
  if (_pendingScanResults && _pendingScanTab) {
    const hostname = _hostnameFromUrl(_pendingScanTab.url || '');
    _populateResults(_pendingScanResults, _pendingScanTab.url, hostname);
    const totalFound = (_pendingScanResults.emails?.length || 0) + (_pendingScanResults.phones?.length || 0);
    _notifyScanDone(totalFound, hostname);
  }
});

document.getElementById('btn-multipage-yes')?.addEventListener('click', () => {
  document.getElementById('multipage-prompt').classList.remove('visible');
  _scanAdditionalPages();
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

// ─── Serialized history write queue ──────────────────────
// All read-modify-write operations on le_history go through this queue
// so concurrent saves (e.g. bulk CSV + manual scan completing at the same
// time) cannot corrupt the session list.
let _historyWriteQueue = Promise.resolve();

function _appendSession(session) {
  _historyWriteQueue = _historyWriteQueue.then(() => new Promise(resolve => {
    chrome.storage.local.get([...window.Subscription.STORAGE_KEYS, 'le_history'], stored => {
      const { hasAccess: isPremium } = window.Subscription.computeAccess(stored);
      const maxDays  = window.Subscription.getHistoryRetentionDays(isPremium);
      const hist     = stored.le_history || { sessions: [] };
      let sessions   = Array.isArray(hist.sessions) ? hist.sessions : [];

      if (window.DuplicateDetector && session.contacts && session.contacts.length) {
        window.DuplicateDetector.annotateBulkContacts(session.contacts, sessions);
      }

      sessions.unshift(session);
      sessions = window.Subscription.filterSessionsByRetention(sessions, maxDays);
      if (sessions.length > 500) sessions = sessions.slice(0, 500);

      // Check storage quota before writing — chrome.storage.local is capped at 10 MB.
      // Warn if we're over 8 MB so the user can clear history before data loss occurs.
      try {
        chrome.storage.local.getBytesInUse(null, bytes => {
          if (bytes > 8 * 1024 * 1024) {
            showToast('Storage nearly full (' + Math.round(bytes / 1024 / 1024) + ' MB) — consider clearing History to avoid data loss');
          }
        });
      } catch (_) {}

      chrome.storage.local.set({ le_history: { sessions } }, () => {
        if (chrome.runtime.lastError) {
          showToast('⚠ Storage full — consider clearing History to free space');
          console.error('[history] set failed:', chrome.runtime.lastError.message);
        }
        resolve();
      });
    });
  }));
  return _historyWriteQueue;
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
//  Scan Page  : FREE_SCAN_MONTH_LIMIT scans / calendar month (page crawl included)
//  Outreach   : FREE_OUTREACH_MONTH_LIMIT generations / calendar month
//  Google Maps: FREE_GMAPS_MONTH_LIMIT businesses saved / calendar month (see modules/gmaps.js)
//  Bulk CSV   : see popup/modules/csv-bulk.js
//  Unlimited  : Subscription.computeAccess(data).hasAccess (Stripe + referral)

const FREE_SCAN_MONTH_LIMIT     = window.Config?.FREE_SCAN_MONTH_LIMIT     ?? 25;
const FREE_OUTREACH_MONTH_LIMIT = window.Config?.FREE_OUTREACH_MONTH_LIMIT ?? 25;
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
function _getPlanStatusLabel(status) {
  if (!status.hasAccess) return '';
  if (status.source === 'stripe') {
    const s = status.subscriptionStatus;
    if (s === 'active')   return 'Active subscription';
    if (s === 'past_due') return 'Payment pending';
    if (s === 'canceled') {
      if (status.remainingDays) {
        const d = status.remainingDays;
        return d === 1 ? 'Ends tomorrow' : `Ends in ${d} day${d !== 1 ? 's' : ''}`;
      }
      return 'Subscription ending soon';
    }
    return 'Active subscription';
  }
  // Referral bonus path
  const d = status.remainingDays;
  if (!d || d <= 0) return 'Bonus active';
  if (d === 1) return 'Bonus expires tomorrow';
  return `Bonus · ${d} day${d !== 1 ? 's' : ''} left`;
}

/**
 * Sync the main-screen monetize zone to the current plan state.
 * Called from window.CsvBulk.initQuota() (local storage read) and initReferralStats()
 * (server-fresh data), and from the storage.onChanged listener.
 *
 * What it controls:
 *   - header-badge         — PRO chip next to the title
 *   - hero-plan-badge      — subtitle badge showing plan status
 *   - premium-status-card  — shown for Unlimited users, hidden for Free
 *   - .promo-plan card     — upgrade prompt, hidden for Unlimited users
 *   - .promo-referral      — expands to full width when upgrade card hidden
 *   - .bonus-section       — subscriber enticement, hidden for Unlimited users
 *
 * @param {Object} status  Result of window.Subscription.computeAccess(data)
 */
function _applyMainScreenPlanState(status) {
  const isPremium = status.hasAccess;
  const label     = isPremium ? _getPlanStatusLabel(status) : '';

  // ── 1. Header PRO badge ─────────────────────────────────
  const headerBadge = document.getElementById('header-badge');
  if (headerBadge) headerBadge.style.display = isPremium ? 'inline-block' : 'none';

  // ── 2. Hero plan badge — eliminat, nu mai e folosit ─────

  // ── 3. Premium status card — eliminat din UI ─────────────

  // ── 4. Upgrade prompt card (Free users only) ────────────
  const promoPlan = document.querySelector('.promo-plan');
  if (promoPlan) promoPlan.style.display = isPremium ? 'none' : '';

  // ── 5. Referral card: full-width + centrat pentru paid ───
  const promoRef = document.querySelector('.promo-referral');
  if (promoRef) {
    promoRef.style.maxWidth = isPremium ? '100%' : '';
    promoRef.classList.toggle('referral-centered', isPremium);
  }

  // ── 6. Bonus enticement section (Free users only) ───────
  const bonusSec = document.querySelector('.bonus-section');
  if (bonusSec) bonusSec.style.display = isPremium ? 'none' : '';

  // ── 7. ZeroBounce widget — lock pentru free users ────────
  const zbWidget = document.getElementById('zb-widget');
  if (zbWidget) zbWidget.classList.toggle('zb-locked', !isPremium);
  // Dacă e premium, actualizăm bara cu limita corectă (250)
  if (isPremium) _zbUpdateWidget();

  window.ExportUI.refreshExportModalUI(isPremium);
}


/**
 * Initialise page-scan quota on startup.
 * Tracks total Scan Page runs per calendar month (Free = 25/month).
 * Resets counter at the start of a new calendar month.
 */
function initScanQuota() {
  _storageGet(window.Subscription.STORAGE_KEYS.concat(['le_scan_count', 'le_scan_month']), data => {
    const status    = window.Subscription.computeAccess(data);
    const unlimited = status.hasAccess;
    const month     = _getCurrentMonth();
    let   used      = parseInt(data.le_scan_count || 0, 10);

    if (data.le_scan_month !== month) {
      used = 0;
      _storageSet({ le_scan_count: 0, le_scan_month: month });
    }

    _updateScanQuotaBar(used, unlimited);
    applyScanLimitLockout(!unlimited && used >= FREE_SCAN_MONTH_LIMIT);
  });
}

/** Render / refresh the scan quota ring on the main screen. */
function _updateScanQuotaBar(used, unlimited) {
  _setMainQuotaRingsVisible(unlimited);

  if (unlimited) {
    const desc = document.getElementById('scan-action-desc');
    if (desc) desc.textContent = 'Crawl full site — emails, phones & socials';
    const overlay = document.getElementById('scan-limit-overlay');
    if (overlay) overlay.classList.remove('visible');
    return;
  }

  const capped  = Math.min(used, FREE_SCAN_MONTH_LIMIT);
  const limitEl = document.getElementById('scan-limit-total');

  _updateQuotaRing('scan-quota-ring', 'scan-quota-used', 'scan-quota-total', used, FREE_SCAN_MONTH_LIMIT);
  if (limitEl) limitEl.textContent = FREE_SCAN_MONTH_LIMIT;

  const left = Math.max(0, FREE_SCAN_MONTH_LIMIT - capped);
  const desc = document.getElementById('scan-action-desc');
  if (desc) {
    desc.textContent = left > 0
      ? `${left} scan${left !== 1 ? 's' : ''} left · full-site crawl included — find your first leads`
      : 'Free scan limit reached — PRO builds your lead pipeline';
  }

  const overlay = document.getElementById('scan-limit-overlay');
  if (overlay) overlay.classList.toggle('visible', capped >= FREE_SCAN_MONTH_LIMIT);
}

/**
 * Check scan quota and consume one scan if allowed.
 * Unlimited users: always allowed, no storage write.
 *
 * @param {function(boolean): void} cb  Called with true if scan may proceed
 */
function _checkAndConsumeScanQuota(cb) {
  _storageGet(window.Subscription.STORAGE_KEYS.concat(['le_scan_count', 'le_scan_month']), data => {
    const { hasAccess: unlimited } = window.Subscription.computeAccess(data);
    if (unlimited) { if (cb) cb(true); return; }

    const month = _getCurrentMonth();
    let used    = data.le_scan_month === month
      ? parseInt(data.le_scan_count || 0, 10)
      : 0;

    if (used >= FREE_SCAN_MONTH_LIMIT) {
      _showScanLimitPrompt(used);
      applyScanLimitLockout(true);
      if (cb) cb(false);
      return;
    }

    used += 1;
    _storageSet({ le_scan_count: used, le_scan_month: month }, () => {
      _updateScanQuotaBar(used, false);
      applyScanLimitLockout(used >= FREE_SCAN_MONTH_LIMIT);
      if (cb) cb(true);
    });
  });
}

/** Upgrade prompt when Free scan quota is exhausted. */
function _showScanLimitPrompt(used) {
  const capped = Math.min(used, FREE_SCAN_MONTH_LIMIT);
  showErrorToast(`Free scan limit reached (${capped}/${FREE_SCAN_MONTH_LIMIT}) — PRO builds your lead pipeline`);
  const overlay = document.getElementById('scan-limit-overlay');
  if (overlay) overlay.classList.add('visible');
}

/**
 * Lock / unlock Scan Page entry points when monthly quota is exhausted.
 */
function applyScanLimitLockout(lock) {
  ['btn-manual', 'btn-new-scan', 'btn-scan-refresh'].forEach(id => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.disabled = lock;
    btn.classList.toggle('btn-disabled', lock);
    btn.setAttribute('aria-disabled', lock ? 'true' : 'false');
  });
}

/**
 * Initialise outreach generation quota on startup.
 * Tracks total Outreach Builder runs per calendar month (Free = 25/month).
 */
function initOutreachQuota() {
  _storageGet(window.Subscription.STORAGE_KEYS.concat(['le_outreach_count', 'le_outreach_month']), data => {
    const status    = window.Subscription.computeAccess(data);
    const unlimited = status.hasAccess;
    const month     = _getCurrentMonth();
    let   used      = parseInt(data.le_outreach_count || 0, 10);

    if (data.le_outreach_month !== month) {
      used = 0;
      _storageSet({ le_outreach_count: 0, le_outreach_month: month });
    }

    _updateOutreachQuotaBar(used, unlimited);
    applyOutreachLimitLockout(!unlimited && used >= FREE_OUTREACH_MONTH_LIMIT);
  });
}

/** Render / refresh outreach quota rings (main screen + outreach screen). */
function _updateOutreachQuotaBar(used, unlimited) {
  const capped = Math.min(used, FREE_OUTREACH_MONTH_LIMIT);
  const pct    = (capped / FREE_OUTREACH_MONTH_LIMIT) * 100;
  const left   = Math.max(0, FREE_OUTREACH_MONTH_LIMIT - capped);
  const atLimit = capped >= FREE_OUTREACH_MONTH_LIMIT;

  const fillColor = pct >= 100 ? 'var(--accent)'
                  : pct >= 70  ? 'var(--yellow)'
                  :              'var(--green)';

  _setMainQuotaRingsVisible(unlimited);
  _updateQuotaRing('outreach-quota-ring', 'outreach-quota-used', 'outreach-quota-total', used, FREE_OUTREACH_MONTH_LIMIT);

  const mainDesc = document.getElementById('outreach-action-desc');
  if (mainDesc) {
    mainDesc.textContent = unlimited
      ? 'Generate cold outreach from scan results — scale your pipeline'
      : left > 0
        ? `${left} generation${left !== 1 ? 's' : ''} left · find your first leads`
        : 'Free generation limit reached — PRO builds your lead pipeline';
  }

  // ── Outreach screen quota bar ────────────────────────────
  const screenBar = document.getElementById('outreach-screen-quota-bar');
  if (screenBar) screenBar.style.display = unlimited ? 'none' : '';

  const screenUsed  = document.getElementById('outreach-screen-quota-used');
  const screenTotal = document.getElementById('outreach-screen-quota-total');
  const screenFill  = document.getElementById('outreach-screen-quota-fill');
  if (screenUsed)  screenUsed.textContent  = capped;
  if (screenTotal) screenTotal.textContent = FREE_OUTREACH_MONTH_LIMIT;
  if (screenFill) {
    screenFill.style.width      = `${Math.min(pct, 100)}%`;
    screenFill.style.background = fillColor;
  }

  const limitTotalEls = document.querySelectorAll('#outreach-limit-total');
  limitTotalEls.forEach(el => { el.textContent = FREE_OUTREACH_MONTH_LIMIT; });

  const overlay = document.getElementById('outreach-limit-overlay');
  if (overlay) overlay.classList.toggle('visible', !unlimited && atLimit);
}

/**
 * Check outreach quota and consume one generation if allowed.
 * Unlimited users: always allowed, no storage write.
 *
 * @param {function(boolean): void} cb  Called with true if generation may proceed
 */
function _checkAndConsumeOutreachQuota(cb) {
  _storageGet(window.Subscription.STORAGE_KEYS.concat(['le_outreach_count', 'le_outreach_month']), data => {
    const { hasAccess: unlimited } = window.Subscription.computeAccess(data);
    if (unlimited) { if (cb) cb(true); return; }

    const month = _getCurrentMonth();
    let used    = data.le_outreach_month === month
      ? parseInt(data.le_outreach_count || 0, 10)
      : 0;

    if (used >= FREE_OUTREACH_MONTH_LIMIT) {
      _showOutreachLimitPrompt(used);
      applyOutreachLimitLockout(true);
      if (cb) cb(false);
      return;
    }

    used += 1;
    _storageSet({ le_outreach_count: used, le_outreach_month: month }, () => {
      _updateOutreachQuotaBar(used, false);
      applyOutreachLimitLockout(used >= FREE_OUTREACH_MONTH_LIMIT);
      if (cb) cb(true);
    });
  });
}

/** Upgrade prompt when Free outreach quota is exhausted. */
function _showOutreachLimitPrompt(used) {
  const capped = Math.min(used, FREE_OUTREACH_MONTH_LIMIT);
  showErrorToast(`Free generation limit reached (${capped}/${FREE_OUTREACH_MONTH_LIMIT}) — PRO builds your lead pipeline`);
  const overlay = document.getElementById('outreach-limit-overlay');
  if (overlay) overlay.classList.add('visible');
}

/**
 * Lock / unlock Outreach Builder generate buttons when monthly quota is exhausted.
 */
function applyOutreachLimitLockout(lock) {
  ['btn-outreach-generate', 'btn-outreach-regen-bottom', 'btn-outreach-regenerate'].forEach(id => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.disabled = lock;
    btn.classList.toggle('btn-disabled', lock);
    btn.setAttribute('aria-disabled', lock ? 'true' : 'false');
  });
}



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
document.getElementById('btn-outreach-limit-upgrade')?.addEventListener('click', openStripeCheckout);
document.getElementById('btn-gmaps-limit-upgrade')?.addEventListener('click', openStripeCheckout);
document.getElementById('btn-go-upgrade')?.addEventListener('click', openStripeCheckout);
document.getElementById('btn-upgrade-pro')?.addEventListener('click', openStripeCheckout);
document.getElementById('btn-header-upgrade')?.addEventListener('click', openStripeCheckout);

// ─── Referral System ──────────────────────────────────────
//
//  • On DOMContentLoaded: register user + load stats
//  • "Invite & Earn" button: open invite modal
//  • Copy button inside modal: copy link to clipboard
//  • Referral code chip in stats strip: also copies link

let _referralLink = null;  // cached referral link

// Open the invite modal
function openReferralModal() {
  const overlay = document.getElementById('modal-referral');
  if (!overlay) return;
  overlay.classList.add('open');
  overlay.style.display = '';
  _renderReferralModal();
}

// Close the invite modal
function closeReferralModal() {
  const overlay = document.getElementById('modal-referral');
  if (!overlay) return;
  overlay.classList.remove('open');
  setTimeout(() => { overlay.style.display = 'none'; }, 200);
}

// "Invite & Earn" card button
document.getElementById('btn-referral')?.addEventListener('click', openReferralModal);

// Close button inside modal
document.getElementById('modal-referral-close')?.addEventListener('click', closeReferralModal);

// Click outside modal card to close
document.getElementById('modal-referral')?.addEventListener('click', e => {
  if (e.target === document.getElementById('modal-referral')) closeReferralModal();
});

// Referral code chip in stats strip → copy link
document.getElementById('ref-stats-code')?.addEventListener('click', async () => {
  const link = _referralLink || await window.Referral?.getLink();
  if (link) {
    navigator.clipboard?.writeText(link).then(() => showToast('Referral link copied!'));
  } else {
    showErrorToast('Could not generate referral link. Try again.');
  }
});

// Copy button inside modal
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
      setTimeout(() => {
        copyBtn.textContent = 'Copy';
        copyBtn.classList.remove('copied');
      }, 2000);
    }
    showToast('Referral link copied! Share it to earn 14 free days.');
  } catch (_) {
    showToast('Could not copy — please copy manually.');
  }
});

// Populate the invite modal with current stats + link
let _referralStatsLastFetch = 0;

async function _renderReferralModal() {
  const linkEl      = document.getElementById('ref-link-display');
  const paidEl      = document.getElementById('ref-modal-paid-num');
  const daysEl      = document.getElementById('ref-modal-days-num');
  const installsEl  = document.getElementById('ref-modal-installs-num');
  const bonusEl     = document.getElementById('ref-modal-bonus');
  const bonusLblEl  = document.getElementById('ref-modal-bonus-label');

  if (!window.Referral) return;

  // Show the link (may already be cached)
  if (_referralLink) {
    if (linkEl) linkEl.textContent = _referralLink;
  } else {
    try {
      const link = await window.Referral.getLink();
      _referralLink = link;
      if (linkEl) linkEl.textContent = link || 'Could not generate link — try again.';
    } catch (_) {
      if (linkEl) linkEl.textContent = 'Could not generate link — try again.';
    }
  }

  // Rate-limit stats fetch — at most once every 5 s to avoid hammering Supabase
  // when the user opens/closes the modal rapidly.
  const now = Date.now();
  if (now - _referralStatsLastFetch < 5000) return;
  _referralStatsLastFetch = now;

  try {
    await window.Referral.invalidateCache();
    const stats = await window.Referral.getStats();
    if (paidEl)     paidEl.textContent     = stats.stats?.paid     ?? 0;
    if (daysEl)     daysEl.textContent     = stats.stats?.freeDays ?? 0;
    if (installsEl) installsEl.textContent = stats.stats?.installs ?? 0;

    // Bonus active notice
    if (stats.bonusExpiresAt && new Date(stats.bonusExpiresAt) > new Date()) {
      const label = await window.Referral.bonusExpiryLabel();
      if (bonusEl)    bonusEl.classList.add('visible');
      if (bonusLblEl) bonusLblEl.textContent = label || 'Your Unlimited bonus is active';
    } else {
      bonusEl?.classList.remove('visible');
    }
  } catch (_) {}
}

// Load referral stats into the main-screen strip
async function initReferralStats() {
  if (!window.Referral) return;

  // If not configured yet, hide the stats strip gracefully
  const cfg = window.Referral;
  if (!cfg) return;

  const installsEl = document.getElementById('ref-stat-installs');
  const paidEl     = document.getElementById('ref-stat-paid');
  const daysEl     = document.getElementById('ref-stat-days');
  const codeEl     = document.getElementById('ref-stats-code');
  const bonusEl    = document.getElementById('ref-bonus-banner');
  const bonusLbl   = document.getElementById('ref-bonus-label');

  try {
    // Register + get stats in one go
    const stats = await window.Referral.getStats();

    // Update stat numbers (remove 'loading' class + set value)
    function _setStat(el, value) {
      if (!el) return;
      el.classList.remove('loading');
      el.textContent = value ?? 0;
    }

    _setStat(installsEl, stats.stats?.installs);
    _setStat(paidEl,     stats.stats?.paid);
    _setStat(daysEl,     stats.stats?.freeDays);

    // Show referral code
    if (codeEl && stats.referralCode) {
      codeEl.textContent = stats.referralCode;
    }

    // Cache the referral link (only if successfully generated)
    const _fetchedLink = await window.Referral.getLink();
    if (_fetchedLink) _referralLink = _fetchedLink;

    // Bonus banner
    if (stats.bonusExpiresAt && new Date(stats.bonusExpiresAt) > new Date()) {
      const label = await window.Referral.bonusExpiryLabel();
      if (bonusEl) bonusEl.classList.add('visible');
      if (bonusLbl) bonusLbl.textContent = label || 'Unlimited bonus active';
    }

    // Re-apply main screen plan state now that server data has been synced
    // (getStats() calls Subscription.syncFromServer internally, so re-read storage)
    _storageGet(window.Subscription.STORAGE_KEYS, freshData => {
      _applyMainScreenPlanState(window.Subscription.computeAccess(freshData));
    });

  } catch (e) {
    // Not configured or network error — show dashes quietly
    const dashes = ['ref-stat-installs','ref-stat-paid','ref-stat-days'];
    dashes.forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.remove('loading'); el.textContent = '—'; }
    });
    if (codeEl) codeEl.textContent = '—';
  }
}

// Rescan button on main screen — triggers manual scan flow
function triggerRescan() {
  const manualBtn = document.getElementById('btn-manual');
  if (manualBtn) manualBtn.click();
}
document.getElementById('btn-rescan')?.addEventListener('click', triggerRescan);




// ─── Scan Empty State ─────────────────────────────────────

document.getElementById('btn-scan-empty-yes')?.addEventListener('click', () => {
  document.getElementById('scan-empty')?.classList.remove('visible');
  if (_pendingScanRelevantPages.length > 0) {
    _scanAdditionalPages();
  } else {
    showScreen('screen-main');
  }
});

document.getElementById('btn-scan-empty-no')?.addEventListener('click', () => {
  document.getElementById('scan-empty')?.classList.remove('visible');
  showScreen('screen-main');
});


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


// ─── History ─────────────────────────────────────────────

let _lastScanResults        = null; // set by _populateResults, consumed by _doShowDone

// ── Manual scan enrichment state ─────────────────────────
let _pendingLeadScore    = null;  // website health score (0-100) from DetectorEngine
let _pendingTechStack    = [];    // tech stack chips [{ id, label, full }]
let _pendingAddress      = '';    // physical address from Schema.org
let _pendingDetResults   = [];    // raw detector results (fed to Outreach Builder)

// ── ICP match cache (loaded from storage at startup) ─────
let _icpKeywords         = [];    // string[] from le_icp_keywords

// ── Session stats (reset each fresh scan) ────────────────
let _ss_sites  = 0;
let _ss_emails = 0;
let _ss_phones = 0;
let _ss_scores = [];              // lead scores across append sessions

// ── Already-scanned index (hostname → ISO date string) ───
const _scanHistoryHosts    = new Map();
let _histAllSelected        = false;
let _histAllEntries         = [];   // full loaded history for live search
let _histSearchTimer        = null;

function _saveToHistory(entry) {
  if (!entry || (!entry.emails?.length && !entry.phones?.length)) return;
  if (typeof chrome === 'undefined' || !chrome.storage) return;

  // ── 1. Write to scanHistory (inline popup history) ──────
  chrome.storage.local.get(['scanHistory'], ({ scanHistory }) => {
    const list = Array.isArray(scanHistory) ? scanHistory : [];
    list.push(entry);
    if (list.length > 500) list.splice(0, list.length - 500);
    chrome.storage.local.set({ scanHistory: list });
  });

  // ── 2. Write to le_history (full-page history.html) ─────
  const now              = new Date().toISOString();
  const entrySocialLinks = entry.socialLinks || [];
  const contacts         = [];
  const domColl          = _collectContactsFromDOM('#cards-wrap');

  if (domColl.emailContacts.length || domColl.phoneContacts.length) {
    domColl.emailContacts.forEach(c => {
      contacts.push({
        email:              c.email || '',
        phone:              '',
        sourceUrl:          c.sourceUrl || entry.url || '',
        sourceType:         c.sourceType || 'Website',
        verificationStatus: c.verificationStatus || 'unverified',
        feedbackStatus:     c.feedbackStatus || '',
        dateExtracted:      c.dateExtracted || now,
        socialLinks:        c.socialLinks?.length ? c.socialLinks : entrySocialLinks,
      });
    });
    domColl.phoneContacts.forEach(c => {
      contacts.push({
        email:              '',
        phone:              c.phone || '',
        sourceUrl:          c.sourceUrl || entry.url || '',
        sourceType:         'Website',
        verificationStatus: 'unverified',
        feedbackStatus:     '',
        dateExtracted:      c.dateExtracted || now,
        socialLinks:        c.socialLinks?.length ? c.socialLinks : entrySocialLinks,
      });
    });
  } else {
    (entry.emails || []).forEach(e => {
      contacts.push({
        email:              e.email || '',
        phone:              '',
        sourceUrl:          entry.url || '',
        sourceType:         'Website',
        verificationStatus: 'unverified',
        feedbackStatus:     '',
        dateExtracted:      now,
        socialLinks:        entrySocialLinks,
      });
    });
    (entry.phones || []).forEach(phone => {
      contacts.push({
        email:              '',
        phone:              typeof phone === 'string' ? phone : (phone.phone || ''),
        sourceUrl:          entry.url || '',
        sourceType:         'Website',
        verificationStatus: 'unverified',
        feedbackStatus:     '',
        dateExtracted:      now,
        socialLinks:        entrySocialLinks,
      });
    });
  }

  const sessionId = entry.id || (crypto.randomUUID?.() || (Date.now() + '_' + Math.random().toString(36).substr(2, 9)));
  _lastHistorySessionId = sessionId;

  const session = {
    id:        sessionId,
    createdAt: entry.timestamp ? new Date(entry.timestamp).toISOString() : now,
    name:      entry.hostname || entry.businessName || 'Unknown',
    type:      'manual',
    contacts,
    stats:     _computeContactStats(contacts),
  };

  _appendSession(session);
}

function _loadHistory(cb) {
  if (typeof chrome === 'undefined' || !chrome.storage) { cb([]); return; }
  chrome.storage.local.get(['scanHistory'], ({ scanHistory }) => {
    cb(Array.isArray(scanHistory) ? scanHistory : []);
  });
}

function _fmtHistDate(dateStr) {
  const today = new Date().toLocaleDateString('en-CA');
  const yest  = new Date(Date.now() - 86400000).toLocaleDateString('en-CA');
  if (dateStr === today) return 'Today';
  if (dateStr === yest)  return 'Yesterday';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function _renderHistory(entries) {
  const list  = document.getElementById('hist-list');
  const empty = document.getElementById('hist-empty');
  if (!list) return;
  list.innerHTML = '';
  _histAllSelected = false;

  if (!entries.length) {
    if (empty) empty.style.display = '';
    list.style.display = 'none';
    _updateHistSelCount();
    return;
  }
  if (empty) empty.style.display = 'none';
  list.style.display = '';

  // Group by date, newest day first
  const byDate = {};
  entries.forEach(e => { if (!byDate[e.date]) byDate[e.date] = []; byDate[e.date].push(e); });
  const sortedDates = Object.keys(byDate).sort().reverse();

  sortedDates.forEach((date, di) => {
    // Deduplicate by hostname — keep latest per hostname
    const seen = new Map();
    byDate[date].slice().sort((a, b) => b.timestamp - a.timestamp)
      .forEach(e => { if (!seen.has(e.hostname)) seen.set(e.hostname, e); });
    const unique = Array.from(seen.values());
    const count  = unique.length;

    const dayEl = document.createElement('div');
    dayEl.className = 'hist-day' + (di === 0 ? ' open' : '');
    dayEl.innerHTML = `
      <div class="hist-day-head">
        <span class="hist-day-chev">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
        </span>
        <span class="hist-day-date">${_fmtHistDate(date)}</span>
        <span class="hist-day-count">${count} site${count !== 1 ? 's' : ''}</span>
      </div>
      <div class="hist-day-body"></div>`;

    const body = dayEl.querySelector('.hist-day-body');
    unique.forEach(entry => {
      const emailStr = entry.emails?.map(e => e.email).join(', ') || '';
      const phoneStr = entry.phones?.join(' \u00b7 ') || '';
      const brief    = [emailStr, phoneStr].filter(Boolean).join(' \u00b7 ') || 'No contacts found';
      const item = document.createElement('div');
      item.className = 'hist-scan-item';
      item.dataset.entryJson = JSON.stringify(entry);
      item.innerHTML = `
        <div class="le-card-head">
          <span class="le-card-chk"></span>
          <div class="le-card-info">
            <span class="le-card-name">${entry.businessName || entry.hostname}</span>
            <span class="le-card-brief">${brief}</span>
          </div>
          <span class="le-card-chev">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
          </span>
        </div>
        <div class="le-card-body">
          <div class="le-card-inner">
            <div class="le-field-row">
              <span class="le-field-lbl">NAME</span>
              <span class="le-field-val v-name">${entry.businessName || entry.hostname}</span>
              <button class="le-copy-btn" data-copy="${entry.businessName || entry.hostname}" aria-label="Copy name">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              </button>
            </div>
            ${entry.url ? `
            <div class="le-field-row">
              <span class="le-field-lbl">URL</span>
              <a href="${entry.url}" target="_blank" rel="noopener" class="le-field-val v-url rdm-website-link" style="flex:1">Click here to see website!</a>
              <button class="le-copy-btn" data-copy="${entry.url}" aria-label="Copy URL">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              </button>
            </div>` : ''}
            ${entry.emails && entry.emails.length > 0 ? entry.emails.map(e => `
            <div class="le-field-row" data-contact-val="${e.email}">
              <span class="le-field-icon">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#818cf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
              </span>
              <span class="le-field-val v-email">${e.email}</span>
              <button class="le-copy-btn" data-copy="${e.email}" aria-label="Copy email">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              </button>
            </div>`).join('') : ''}
            ${entry.phones && entry.phones.length > 0 ? entry.phones.map(p => {
              const _pv = typeof p === 'string' ? p : p.phone;
              return `
            <div class="le-field-row" data-contact-val="${_pv}">
              <span class="le-field-icon">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6ee7b7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
              </span>
              <span class="le-field-val v-phone">${_pv}</span>
              <button class="le-copy-btn" data-copy="${_pv}" aria-label="Copy phone">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              </button>
            </div>`;}).join('') : ''}
            ${_dedupSocialLinks(entry.socialLinks).length > 0 ? _dedupSocialLinks(entry.socialLinks).map((s) => {
              const _pIcon = (typeof getSocialPlatformIcon === 'function' && getSocialPlatformIcon(s.platform, 14)) || null;
              const _iconHtml = _pIcon
                ? `<span class="le-field-icon" title="${s.platform}">${_pIcon}</span>`
                : `<span class="le-field-icon">🔗</span>`;
              return `
            <div class="le-field-row">
              ${_iconHtml}
              <a href="${_escHtml(s.url)}" target="_blank" rel="noopener" class="le-field-val v-social rdm-social-link" style="flex:1;font-size:11px">${_escHtml(s.url)}</a>
              <button class="le-copy-btn" data-copy="${_escHtml(s.url)}" aria-label="Copy ${s.platform} URL">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              </button>
            </div>`;}).join('') : ''}
          </div>
        </div>`;

      const chk = item.querySelector('.le-card-chk');
      const head = item.querySelector('.le-card-head');
      const chev = item.querySelector('.le-card-chev');

      // Click on checkbox only toggles selection
      chk.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOn = chk.classList.toggle('on');
        item.classList.toggle('h-checked', isOn);
        if (!isOn) {
          _histAllSelected = false;
          const btn = document.getElementById('btn-hist-select-all');
          if (btn) btn.textContent = 'Select all';
        }
        _updateHistSelCount();
      });

      // Click on head toggles expansion
      head.addEventListener('click', () => {
        item.classList.toggle('expanded');
      });

      // Copy button functionality
      item.querySelectorAll('.le-copy-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const textToCopy = btn.dataset.copy;
          if (textToCopy) {
            navigator.clipboard.writeText(textToCopy).then(() => {
              showToast('Copied!');
            }).catch(() => {
              showToast('Copy failed');
            });
          }
        });
      });

      // Inject tag buttons into each email/phone row
      item.querySelectorAll('.le-field-row[data-contact-val]').forEach(row => {
        const contactVal = row.dataset.contactVal;
        const key = (contactVal || '').trim().toLowerCase();
        row.dataset.metaKey = key;

        const meta   = _plmGet(key);
        const hasMeta = !!(meta.tags.length || meta.notes);

        // mini-tags wrap (before copy btn)
        const miniWrap = document.createElement('div');
        miniWrap.className = 'le-mini-tags-wrap';
        miniWrap.innerHTML = _plmMiniTagsHtml(meta);
        const copyBtn = row.querySelector('.le-copy-btn');
        if (copyBtn) row.insertBefore(miniWrap, copyBtn);
        else row.appendChild(miniWrap);

        // tag button
        const btn = document.createElement('button');
        btn.className = 'le-tag-btn' + (hasMeta ? ' has-meta' : '');
        btn.setAttribute('aria-label', 'Tags & Notes');
        btn.setAttribute('title', 'Tags & Notes');
        btn.innerHTML = _plmTagIcon(12);
        btn.addEventListener('click', e => {
          e.stopPropagation();
          _plmOpenPanel(key, contactVal, '');
        });
        row.appendChild(btn);
      });

      body.appendChild(item);
    });

    dayEl.querySelector('.hist-day-head').addEventListener('click', () => dayEl.classList.toggle('open'));
    list.appendChild(dayEl);
  });

  _updateHistSelCount();
}

function _updateHistSelCount() {
  const selected = document.querySelectorAll('#hist-list .hist-scan-item.h-checked').length;
  const label    = document.getElementById('hist-sel-count-label');
  if (label) label.textContent = selected > 0 ? `${selected} selected` : '';
  const delBtn  = document.getElementById('btn-hist-delete');
  if (delBtn)  delBtn.classList.toggle('vis', selected > 0);
  const dlBtn   = document.getElementById('btn-hist-download');
  if (dlBtn)   dlBtn.disabled = selected === 0;
}

function _buildHistoryExportContacts() {
  const emailContacts = [];
  const phoneContacts = [];
  document.querySelectorAll('#hist-list .hist-scan-item.h-checked').forEach(item => {
    let entry;
    try { entry = JSON.parse(item.dataset.entryJson || '{}'); } catch(_) { return; }
    const dateStr = entry.timestamp ? new Date(entry.timestamp).toISOString() : new Date().toISOString();
    const entrySocialLinks = entry.socialLinks || [];
    (entry.emails || []).forEach(e => {
      emailContacts.push({
        email:              e.email,
        businessName:       entry.businessName || entry.hostname,
        sourceUrl:          entry.url || '',
        sourceType:         'Website',
        verificationStatus: 'unverified',
        feedbackStatus:     null,
        dateExtracted:      dateStr,
        socialLinks:        entrySocialLinks,
      });
    });
    (entry.phones || []).forEach(p => {
      phoneContacts.push({ phone: p, sourceUrl: entry.url || '', dateExtracted: dateStr, socialLinks: entrySocialLinks });
    });
  });
  return { emailContacts, phoneContacts };
}

document.getElementById('btn-history')?.addEventListener('click', async () => {
  showScreen('screen-history');
  await _plmLoad();
  // Reset search on open
  const si = document.getElementById('hist-search');
  const sc = document.getElementById('hist-search-clear');
  if (si) si.value = '';
  if (sc) sc.style.display = 'none';
  _loadHistory(entries => {
    _histAllEntries = entries || [];
    _renderHistory(_histAllEntries);
  });
});

/* ─── History live search ────────────────────────────────── */

function _histMatchesQuery(entry, q) {
  if (!q) return true;
  const name = (entry.businessName || entry.hostname || '').toLowerCase();
  if (name.includes(q)) return true;
  if ((entry.url || '').toLowerCase().includes(q)) return true;
  if ((entry.emails || []).some(e => (e.email || '').toLowerCase().includes(q))) return true;
  if ((entry.phones || []).some(p => {
    const pv = typeof p === 'string' ? p : (p.phone || '');
    return pv.toLowerCase().includes(q);
  })) return true;
  // Date match: raw date string (e.g. "2026-05-09") or formatted label
  if ((entry.date || '').includes(q)) return true;
  if (_fmtHistDate(entry.date || '').toLowerCase().includes(q)) return true;
  return false;
}

(function _bindHistSearch() {
  const input = document.getElementById('hist-search');
  const clear = document.getElementById('hist-search-clear');
  if (!input) return;

  input.addEventListener('input', () => {
    const q = input.value.trim();
    clear.style.display = q ? 'flex' : 'none';
    clearTimeout(_histSearchTimer);
    _histSearchTimer = setTimeout(() => {
      const ql       = q.toLowerCase();
      const filtered = _histAllEntries.filter(e => _histMatchesQuery(e, ql));
      _renderHistory(filtered);
    }, 150);
  });

  clear.addEventListener('click', () => {
    input.value = '';
    clear.style.display = 'none';
    _renderHistory(_histAllEntries);
    input.focus();
  });
})();

document.getElementById('btn-hist-clear')?.addEventListener('click', () => {
  if (typeof chrome === 'undefined' || !chrome.storage) return;
  chrome.storage.local.remove(['scanHistory', 'le_history'], () => {
    _histAllEntries = [];
    _renderHistory([]);
    showToast('History cleared');
  });
});

document.getElementById('btn-hist-select-all')?.addEventListener('click', () => {
  _histAllSelected = !_histAllSelected;
  document.querySelectorAll('#hist-list .hist-scan-item').forEach(item => {
    const chk = item.querySelector('.le-card-chk');
    if (chk) chk.classList.toggle('on', _histAllSelected);
    item.classList.toggle('h-checked', _histAllSelected);
  });
  const btn = document.getElementById('btn-hist-select-all');
  if (btn) btn.textContent = _histAllSelected ? 'Deselect all' : 'Select all';
  _updateHistSelCount();
});

document.getElementById('btn-hist-delete')?.addEventListener('click', () => {
  const count = document.querySelectorAll('#hist-list .hist-scan-item.h-checked').length;
  if (!count) return;
  const selRow     = document.getElementById('hist-sel-row');
  const confirmRow = document.getElementById('hist-confirm-row');
  const confirmTxt = document.getElementById('hist-confirm-text');
  if (confirmTxt) confirmTxt.textContent = `Delete ${count} site${count !== 1 ? 's' : ''}?`;
  if (selRow)     selRow.style.display     = 'none';
  if (confirmRow) confirmRow.style.display = '';
});

document.getElementById('btn-hist-confirm-cancel')?.addEventListener('click', () => {
  document.getElementById('hist-sel-row').style.display     = '';
  document.getElementById('hist-confirm-row').style.display = 'none';
});

document.getElementById('btn-hist-confirm-yes')?.addEventListener('click', () => {
  document.getElementById('hist-sel-row').style.display     = '';
  document.getElementById('hist-confirm-row').style.display = 'none';

  const idsToRemove = new Set();
  document.querySelectorAll('#hist-list .hist-scan-item.h-checked').forEach(item => {
    try {
      const e = JSON.parse(item.dataset.entryJson || '{}');
      if (e.id) idsToRemove.add(e.id);
    } catch(_) {}
  });

  _loadHistory(all => {
    const remaining = all.filter(e => !idsToRemove.has(e.id));
    if (typeof chrome !== 'undefined' && chrome.storage) {
      chrome.storage.local.set({ scanHistory: remaining }, () => {
        _histAllSelected = false;
        _renderHistory(remaining);
        showToast(`${idsToRemove.size} site${idsToRemove.size !== 1 ? 's' : ''} deleted`);
      });
    }
  });
});

document.getElementById('btn-hist-download')?.addEventListener('click', () => {
  const contacts = _buildHistoryExportContacts();
  if (!contacts.emailContacts.length && !contacts.phoneContacts.length) {
    showToast('No contacts in selected sites');
    return;
  }
  window.ExportUI.openDownloadWithContacts(
    contacts.emailContacts,
    contacts.phoneContacts
  );
});


// ─── Settings Button ──────────────────────────────────────

document.getElementById('btn-settings')?.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('pages/settings.html') });
});

// ─── Lead Graph (Graphify) Button ─────────────────────────

document.getElementById('btn-graphify')?.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('pages/graphify.html') });
});




// ═══════════════════════════════════════════════════════════
//  STEP 4 — Email Verification
// ═══════════════════════════════════════════════════════════

let verificationRunning = false;
let zbVerificationRunning = false;
/** Most recent le_history session id — used to sync card verification into History. */
let _lastHistorySessionId = null;

const EMAIL_VERIF_PAID_LIMIT = window.Config?.EMAIL_VERIF_PAID_LIMIT ?? 250;

// ═══════════════════════════════════════════════════════════
// ── ZeroBounce Widget ──────────────────────────────────────
// ═══════════════════════════════════════════════════════════

/** Which results panel is active (scan / bulk / gmaps). */
function _getActiveResultsWrap() {
  const checks = [
    { id: 'cards-wrap',       screen: 'screen-scan' },
    { id: 'csv-cards-wrap',   screen: 'screen-csv' },
    { id: 'gmaps-cards-wrap', screen: 'screen-gmaps' },
  ];
  for (const { id, screen } of checks) {
    const wrap = document.getElementById(id);
    const screenEl = document.getElementById(screen);
    if (wrap?.querySelector('.le-card') && screenEl?.classList.contains('active')) {
      return '#' + id;
    }
  }
  if (document.querySelector('#cards-wrap .le-card')) return '#cards-wrap';
  if (document.querySelector('#csv-cards-wrap .le-card')) return '#csv-cards-wrap';
  if (document.querySelector('#gmaps-cards-wrap .le-card')) return '#gmaps-cards-wrap';
  return '#cards-wrap';
}

/** Collect emails from current results by scope: selected | unverified | all */
function _collectEmailsForVerify(scope) {
  const wrapSel = _getActiveResultsWrap();
  let cards;
  if (scope === 'selected') {
    cards = document.querySelectorAll(wrapSel + ' .le-card.is-checked');
  } else {
    cards = document.querySelectorAll(wrapSel + ' .le-card');
  }

  const emails = [];
  cards.forEach(card => {
    const verif = (card.dataset.verification || 'unverified').toLowerCase();
    if (scope === 'unverified' && window.BasicEmailCheck?.isZeroBounceStatus(verif)) return;

    (card.dataset.emails || '').split(',')
      .map(e => e.trim())
      .filter(e => e.includes('@'))
      .forEach(e => emails.push(e));
  });

  const seen = {};
  return emails.filter(e => {
    const key = e.toLowerCase();
    if (seen[key]) return false;
    seen[key] = true;
    return true;
  });
}

function _syncZbWidgetVisibility() {
  const widget = document.getElementById('zb-widget');
  if (!widget) return;
  const resultsScreens = ['screen-scan', 'screen-csv', 'screen-gmaps'];
  const activeScreen   = document.querySelector('.screen.active')?.id || '';
  const onResultsScreen = resultsScreens.includes(activeScreen);
  const hasResults = !!(
    document.querySelector('#cards-wrap .le-card') ||
    document.querySelector('#csv-cards-wrap .le-card') ||
    document.querySelector('#gmaps-cards-wrap .le-card')
  );
  widget.style.display = (onResultsScreen && hasResults) ? '' : 'none';
}

/** Actualizează bara de usage din cache local */
function _zbUpdateWidget() {
  window.Verifier?.checkUsage().then(({ used, limit, topup_credits }) => {
    const fill      = document.getElementById('zb-bar-fill');
    const label     = document.getElementById('zb-bar-label');
    const topupRow  = document.getElementById('zb-topup-row');
    const topupCnt  = document.getElementById('zb-topup-count');
    const limitMsg  = document.getElementById('zb-limit-msg');
    const cycleNote = document.getElementById('zb-cycle-note');

    const displayLimit = limit > 0 ? limit : EMAIL_VERIF_PAID_LIMIT;
    const pct = displayLimit > 0 ? Math.min(100, (used / displayLimit) * 100) : 0;
    const remainingIncluded = Math.max(0, displayLimit - used);
    const remainingTotal    = remainingIncluded + (topup_credits || 0);

    if (fill) {
      fill.style.width = pct + '%';
      fill.classList.toggle('zb-bar--danger', pct >= 90);
    }
    if (label) label.textContent = used + ' / ' + displayLimit;
    if (topupRow) topupRow.style.display = (topup_credits > 0) ? 'flex' : 'none';
    if (topupCnt) topupCnt.textContent = topup_credits;

    if (cycleNote) {
      cycleNote.textContent = displayLimit + ' credits every 30 days · ' + remainingTotal + ' remaining';
    }

    if (limitMsg) {
      if (remainingIncluded <= 0 && topup_credits <= 0) {
        limitMsg.style.display = '';
        limitMsg.textContent = 'Monthly limit reached. Buy a +500 top-up to continue verifying.';
      } else if (remainingIncluded <= 0 && topup_credits > 0) {
        limitMsg.style.display = '';
        limitMsg.textContent = 'Using top-up credits — included quota exhausted for this cycle.';
      } else if (remainingIncluded <= 10) {
        limitMsg.style.display = '';
        limitMsg.textContent = 'Almost out of included credits — ' + remainingIncluded + ' left this cycle.';
      } else {
        limitMsg.style.display = 'none';
        limitMsg.textContent = '';
      }
    }
  });

  _storageGet(['le_verif_cycle_start'], data => {
    const cycleNote = document.getElementById('zb-cycle-note');
    if (!cycleNote || !data.le_verif_cycle_start) return;
    const nextReset = new Date(new Date(data.le_verif_cycle_start).getTime() + 30 * 24 * 60 * 60 * 1000);
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    cycleNote.textContent = EMAIL_VERIF_PAID_LIMIT + ' credits / 30 days · resets ' +
      months[nextReset.getMonth()] + ' ' + nextReset.getDate();
  });
}

function _zbGetPremiumAccess() {
  return new Promise(resolve => {
    _storageGet(window.Subscription.STORAGE_KEYS, data => {
      resolve(window.Subscription.computeAccess(data).hasAccess);
    });
  });
}

/** ZeroBounce auto-verify toggle — OFF by default (paid advanced setting). */
function _zbGetAutoVerif() {
  return new Promise(resolve => {
    _storageGet(['le_auto_verif'], d => resolve(d.le_auto_verif === true));
  });
}

/** Confirm modal — returns true if user confirms credit consumption. */
function _showZbConfirmModal(emailCount) {
  return new Promise(resolve => {
    const modal   = document.getElementById('modal-zb-confirm');
    const msgEl   = document.getElementById('zb-confirm-msg');
    const noteEl  = document.getElementById('zb-confirm-note');
    const goBtn   = document.getElementById('zb-confirm-go');
    const cancel  = document.getElementById('zb-confirm-cancel');
    const close   = document.getElementById('zb-confirm-close');

    if (!modal) { resolve(false); return; }

    window.Verifier.checkUsage().then(({ used, limit, topup_credits }) => {
      const displayLimit = limit > 0 ? limit : EMAIL_VERIF_PAID_LIMIT;
      const remainingIncluded = Math.max(0, displayLimit - used);
      const remainingTotal    = remainingIncluded + (topup_credits || 0);

      if (msgEl) {
        msgEl.textContent = 'Verify ' + emailCount + ' email' + (emailCount !== 1 ? 's' : '') +
          '? This will use ' + emailCount + ' credit' + (emailCount !== 1 ? 's' : '') + '.';
      }
      if (noteEl) {
        if (emailCount > remainingTotal) {
          noteEl.textContent = 'You have ' + remainingTotal + ' credits left (' + remainingIncluded +
            ' included + ' + (topup_credits || 0) + ' top-up). Verification will stop when credits run out.';
        } else {
          noteEl.textContent = remainingIncluded + ' of ' + displayLimit +
            ' included credits remain this 30-day cycle' +
            (topup_credits > 0 ? ' (+ ' + topup_credits + ' top-up credits).' : '.');
        }
      }

      const finish = (confirmed) => {
        modal.classList.remove('open');
        cancel?.removeEventListener('click', onCancel);
        close?.removeEventListener('click', onCancel);
        goBtn?.removeEventListener('click', onGo);
        resolve(confirmed);
      };
      const onCancel = () => finish(false);
      const onGo     = () => finish(true);

      cancel?.addEventListener('click', onCancel);
      close?.addEventListener('click', onCancel);
      goBtn?.addEventListener('click', onGo);
      modal.classList.add('open');
    });
  });
}

/** Map email → { sourceUrl, businessName } from visible result cards. */
function _buildEmailVerifyContext() {
  const map = {};
  const selectors = ['#cards-wrap .le-card', '#csv-cards-wrap .le-card', '#gmaps-cards-wrap .le-card'];
  selectors.forEach(sel => {
    document.querySelectorAll(sel).forEach(card => {
      const sourceUrl    = card.dataset.sourceUrl    || '';
      const businessName = card.dataset.businessName || '';
      (card.dataset.emails || '').split(',').forEach(raw => {
        const key = raw.trim().toLowerCase();
        if (key.includes('@')) map[key] = { sourceUrl, businessName };
      });
    });
  });
  return map;
}

/** Run ZeroBounce batch verification on email list. */
async function _runZeroBounceVerify(emails, { skipConfirm = false } = {}) {
  if (!emails.length) {
    showToast('No emails to verify');
    return;
  }
  if (zbVerificationRunning || verificationRunning) {
    showToast('Verification already running');
    return;
  }

  const isPremium = await _zbGetPremiumAccess();
  if (!isPremium) {
    document.getElementById('verify-nokey-row')?.classList.add('visible');
    return;
  }

  if (!skipConfirm) {
    const confirmed = await _showZbConfirmModal(emails.length);
    if (!confirmed) return;
  }

  const progressRow  = document.getElementById('verify-progress-row');
  const progressText = document.getElementById('verify-progress-text');
  const nokeyRow     = document.getElementById('verify-nokey-row');

  nokeyRow?.classList.remove('visible');
  zbVerificationRunning = true;
  progressRow?.classList.add('visible');

  await window.Verifier.verifyAll(emails, {
    onNoPlan() {
      nokeyRow?.classList.add('visible');
    },

    onLimitReached(used, lim) {
      const limit = lim || EMAIL_VERIF_PAID_LIMIT;
      showErrorToast('Credit limit reached (' + used + '/' + limit + '). Buy a +500 top-up to continue.');
      _zbUpdateWidget();
    },

    onApiError(msg) {
      console.warn('[ZeroBounce]', msg);
    },

    onProgress(done, total) {
      if (progressText) progressText.textContent = 'ZeroBounce… ' + done + ' / ' + total;
    },

    onResult(email, status) {
      const card = findRowByEmail(email);
      applyVerifyResult(card, status);
    },

    onComplete(summary) {
      zbVerificationRunning = false;
      progressRow?.classList.remove('visible');
      updateSummaryBar(summary);
      _zbUpdateWidget();
      _syncActiveHistoryVerification();
      const valid   = summary.valid   || 0;
      const invalid = summary.invalid || 0;
      const bounce  = summary.bounce  || 0;
      const unknown = summary.unknown || 0;
      showToast(valid + ' Valid · ' + invalid + ' Invalid · ' + bounce + ' Bounce · ' + unknown + ' Unknown');
    },
  }, _buildEmailVerifyContext());
}

/** Basic check after scan (free, no credits) — separate from ZeroBounce auto. */
async function _basicAutoCheck() {
  if (!window.BasicEmailCheck) return;
  const autoOn = await new Promise(resolve => {
    _storageGet(['le_auto_basic_check'], d => resolve(d.le_auto_basic_check !== false));
  });
  if (!autoOn) return;

  const emails = collectEmails();
  if (!emails.length) return;
  if (verificationRunning || zbVerificationRunning) return;

  await window.BasicEmailCheck.checkAll(emails, {
    onProgress(done, total) {
      if (!verificationRunning) verificationRunning = true;
      const progressText = document.getElementById('verify-progress-text');
      const progressRow  = document.getElementById('verify-progress-row');
      if (progressRow)  progressRow.classList.add('visible');
      if (progressText) progressText.textContent = 'Basic check… ' + done + ' / ' + total;
    },
    onResult(email, status) {
      const card = findRowByEmail(email);
      applyVerifyResult(card, status);
    },
    onComplete(summary) {
      verificationRunning = false;
      document.getElementById('verify-progress-row')?.classList.remove('visible');
      updateSummaryBar(summary);
      _syncActiveHistoryVerification();
    },
  });
}

/** ZeroBounce auto-verify after scan — paid only, OFF by default, no confirm prompt. */
async function _zbAutoVerify() {
  const isPremium = await _zbGetPremiumAccess();
  if (!isPremium) return;

  const autoOn = await _zbGetAutoVerif();
  if (!autoOn) return;

  const emails = _collectEmailsForVerify('unverified');
  if (!emails.length) return;
  if (zbVerificationRunning || verificationRunning) return;

  await _runZeroBounceVerify(emails, { skipConfirm: true });
}

// ─── Widget event listeners ────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  chrome.storage.local.get(['le_topup_confirmed'], d => {
    if (d.le_topup_confirmed) {
      chrome.storage.local.remove('le_topup_confirmed');
      showToast('Top-up successful! Credits will appear after your next verification.');
      _zbUpdateWidget();
    }
  });

  _zbUpdateWidget();
  _syncZbWidgetVisibility();

  _storageGet(['le_auto_verif'], d => {
    const toggle = document.getElementById('zb-auto-toggle');
    if (toggle) toggle.checked = d.le_auto_verif === true;
  });

  document.getElementById('zb-auto-toggle')?.addEventListener('change', e => {
    chrome.storage.local.set({ le_auto_verif: e.target.checked });
  });

  document.getElementById('zb-lock-upgrade-btn')?.addEventListener('click', openStripeCheckout);

  document.getElementById('zb-btn-verify-selected')?.addEventListener('click', () => {
    _runZeroBounceVerify(_collectEmailsForVerify('selected'));
  });
  document.getElementById('zb-btn-verify-unverified')?.addEventListener('click', () => {
    _runZeroBounceVerify(_collectEmailsForVerify('unverified'));
  });
  document.getElementById('zb-btn-verify-all')?.addEventListener('click', () => {
    _runZeroBounceVerify(_collectEmailsForVerify('all'));
  });

  document.getElementById('zb-btn-topup')?.addEventListener('click', async () => {
    const btn = document.getElementById('zb-btn-topup');
    if (!btn || btn.disabled) return;

    btn.disabled = true;
    btn.textContent = 'Loading…';

    try {
      _storageGet(['le_install_id'], async (data) => {
        const installId = data.le_install_id;
        if (!installId) {
          showErrorToast('Could not start purchase — please restart the extension and try again.');
          btn.disabled = false;
          btn.textContent = '+500 credite · $5.99';
          return;
        }

        const topupUrl = window.Config?.TOPUP_SESSION_URL;
        if (!topupUrl) {
          showToast('Top-up not configured');
          btn.disabled = false;
          btn.textContent = '+500 credite · $5.99';
          return;
        }

        try {
          const anonKey = window.Config?.SUPABASE_ANON_KEY || '';
          const resp = await fetch(topupUrl, {
            method:  'POST',
            headers: {
              'Content-Type':  'application/json',
              'apikey':        anonKey,
              'Authorization': 'Bearer ' + anonKey,
            },
            body: JSON.stringify({ installId }),
          });
          const json = await resp.json();
          console.log('[topup] response:', resp.status, JSON.stringify(json));
          if (json.url) {
            _openTab(json.url);
          } else {
            showToast(json.error || 'Top-up unavailable — see console');
          }
        } catch (e) {
          console.error('[topup] fetch error:', e.message);
          showToast('Network error — try again');
        } finally {
          btn.disabled = false;
          btn.textContent = '+500 credite · $5.99';
        }
      });
    } catch (e) {
      btn.disabled = false;
      btn.textContent = '+500 credite · $5.99';
    }
  });

  // Buton Export CSV
  document.getElementById('zb-btn-export')?.addEventListener('click', async () => {
    const btn = document.getElementById('zb-btn-export');
    if (!btn || btn.disabled) return;
    btn.disabled = true;
    btn.textContent = 'Exporting…';

    _storageGet(['le_install_id'], async (data) => {
      const installId = data.le_install_id;
      const exportUrl = window.Config?.EXPORT_VERIFICATIONS_URL;
      const anonKey   = window.Config?.SUPABASE_ANON_KEY || '';

      if (!installId || !exportUrl) {
        showToast('Export unavailable');
        btn.disabled = false;
        btn.textContent = 'Verification CSV';
        return;
      }

      try {
        const resp = await fetch(exportUrl, {
          method:  'POST',
          headers: {
            'Content-Type':  'application/json',
            'apikey':        anonKey,
            'Authorization': 'Bearer ' + anonKey,
          },
          body: JSON.stringify({ installId }),
        });

        if (!resp.ok) {
          const err = await resp.json().catch(() => ({}));
          showToast(err.error || 'Export failed');
          return;
        }

        const blob     = await resp.blob();
        const blobUrl  = URL.createObjectURL(blob);
        const filename = 'verifications_' + new Date().toISOString().slice(0, 10) + '.csv';
        chrome.downloads.download({ url: blobUrl, filename });
        showToast('CSV downloaded!');
      } catch (e) {
        console.error('[export] error:', e.message);
        showToast('Network error — try again');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Verification CSV';
      }
    });
  });
});

// ─── DOM helpers ──────────────────────────────────────────

/** Find a .le-card whose dataset.emails contains the given email */
function findRowByEmail(email) {
  const needle = email.toLowerCase().trim();
  const selectors = ['#cards-wrap .le-card', '#csv-cards-wrap .le-card', '#gmaps-cards-wrap .le-card'];
  for (const sel of selectors) {
    const found = [...document.querySelectorAll(sel)].find(card => {
      const list = (card.dataset.emails || '').split(',').map(e => e.trim().toLowerCase());
      return list.includes(needle);
    });
    if (found) return found;
  }
  return undefined;
}

/** Collect all email strings from cards across all result sections */
function collectEmails() {
  const all = [];
  const selectors = ['#cards-wrap .le-card', '#csv-cards-wrap .le-card', '#gmaps-cards-wrap .le-card'];
  selectors.forEach(sel => {
    document.querySelectorAll(sel).forEach(card => {
      const list = (card.dataset.emails || '').split(',').map(e => e.trim()).filter(e => e.includes('@'));
      all.push(...list);
    });
  });
  return [...new Set(all)];
}

// ─── Card update (verification) ──────────────────────────

/** Aggregate verification counts for a contacts array (History session stats). */
function _computeContactStats(contacts) {
  const stats = {
    total: 0, valid: 0, invalid: 0, bounce: 0, unverified: 0,
    basic_valid: 0, basic_invalid: 0, unknown: 0,
    replied: 0, sent: 0, bounceReported: 0,
  };
  (contacts || []).forEach(c => {
    stats.total++;
    const vs = (c.verificationStatus || 'unverified').toLowerCase();
    if      (vs === 'valid')         stats.valid++;
    else if (vs === 'invalid')       stats.invalid++;
    else if (vs === 'bounce')        stats.bounce++;
    else if (vs === 'basic_valid')   stats.basic_valid++;
    else if (vs === 'basic_invalid') stats.basic_invalid++;
    else if (vs === 'unknown')       stats.unknown++;
    else                             stats.unverified++;
  });
  return stats;
}

function _verifTagClass(status) {
  const map = {
    valid: 'vt-valid', invalid: 'vt-invalid', bounce: 'vt-bounce',
    basic_valid: 'vt-basic-valid', basic_invalid: 'vt-basic-invalid',
    unknown: 'vt-unknown', unverified: 'vt-unknown',
  };
  return map[(status || '').toLowerCase()] || 'vt-unknown';
}

/** Push card-level verification statuses into the matching le_history session. */
function _syncHistoryVerification(cardsSelector, sessionId) {
  if (!sessionId || typeof chrome === 'undefined' || !chrome.storage) return;

  const { emailContacts } = _collectContactsFromDOM(cardsSelector);
  const byEmail = {};
  emailContacts.forEach(c => {
    if (c.email) byEmail[c.email.toLowerCase()] = c.verificationStatus || 'unverified';
  });
  if (!Object.keys(byEmail).length) return;

  _historyWriteQueue = _historyWriteQueue.then(() => new Promise(resolve => {
    chrome.storage.local.get(['le_history'], stored => {
      const hist     = stored.le_history || { sessions: [] };
      const sessions = Array.isArray(hist.sessions) ? hist.sessions.slice() : [];
      const idx      = sessions.findIndex(s => s.id === sessionId);
      if (idx < 0) { resolve(); return; }

      const session = sessions[idx];
      let changed     = false;
      (session.contacts || []).forEach(c => {
        const key = (c.email || '').trim().toLowerCase();
        if (!key || !byEmail[key]) return;
        if (c.verificationStatus !== byEmail[key]) {
          c.verificationStatus = byEmail[key];
          changed = true;
        }
      });
      if (!changed) { resolve(); return; }

      session.stats = _computeContactStats(session.contacts);
      sessions[idx]   = session;
      chrome.storage.local.set({ le_history: { sessions } }, () => resolve());
    });
  }));
}

function _syncActiveHistoryVerification() {
  if (!_lastHistorySessionId) return;
  _syncHistoryVerification(_getActiveResultsWrap(), _lastHistorySessionId);
}

/**
 * Apply a verification result to a single .le-card.
 * status: basic_valid | basic_invalid | unknown | valid | invalid | bounce
 * ZeroBounce results are never overwritten by basic check.
 */
function applyVerifyResult(card, status) {
  if (!card) return;

  const current = (card.dataset.verification || 'unverified').toLowerCase();
  const isBasic = ['basic_valid', 'basic_invalid', 'unknown'].includes(status);
  if (isBasic && window.BasicEmailCheck?.isZeroBounceStatus(current)) return;

  const labelFn = window.BasicEmailCheck?.statusLabel || (s => s);
  const dotClass = {
    valid:          's-valid',
    invalid:        's-invalid',
    bounce:         's-bounce',
    basic_valid:    's-basic-valid',
    basic_invalid:  's-basic-invalid',
    unknown:        's-grey',
  }[status] || 's-grey';

  const dot = card.querySelector('.le-card-status');
  if (dot) {
    dot.className = 'le-card-status ' + dotClass;
    dot.title = labelFn(status);
  }

  const headLbl = card.querySelector('.le-card-verif-label');
  if (headLbl) {
    if (status === 'unverified') {
      headLbl.textContent = '';
      headLbl.className = 'le-card-verif-label';
    } else {
      headLbl.textContent = labelFn(status);
      headLbl.className = 'le-card-verif-label visible ' + _verifTagClass(status);
    }
  }

  const emailTag = card.querySelector('.le-email-verif-tag');
  if (emailTag) {
    if (status === 'unverified') {
      emailTag.textContent = '';
      emailTag.className = 'le-email-verif-tag';
    } else {
      emailTag.textContent = labelFn(status);
      emailTag.className = 'le-email-verif-tag verify-tag ' + _verifTagClass(status);
    }
  }

  card.dataset.verification = status;

  if (status === 'invalid' || status === 'bounce' || status === 'basic_invalid') {
    card.classList.add('row-bad-bg');
  } else {
    card.classList.remove('row-bad-bg');
  }
}

// ─── Summary / done-text update ──────────────────────────

/**
 * Update the done-text after verification completes.
 * Accepts basic-check summary or legacy ZeroBounce summary shape.
 */
function updateSummaryBar(summary) {
  const doneText = document.getElementById('done-text');
  if (!doneText) return;

  if (summary.basic_valid != null || summary.basic_invalid != null) {
    const ok  = summary.basic_valid   || 0;
    const bad = summary.basic_invalid || 0;
    const unk = summary.unknown       || 0;
    doneText.textContent = `${ok} Basic OK · ${bad} Basic Fail · ${unk} Unknown`;
    return;
  }

  const valid   = summary.valid   || 0;
  const invalid = summary.invalid || 0;
  const bounce  = summary.bounce  || 0;
  const unknown = summary.unknown || 0;
  doneText.textContent = `${valid} Valid · ${invalid} Invalid · ${bounce} Bounce · ${unknown} Unknown`;
}

// ─── Verify button ────────────────────────────────────────

document.getElementById('btn-verify')?.addEventListener('click', async () => {
  if (verificationRunning) return;
  if (!window.BasicEmailCheck) {
    showToast('Basic check unavailable');
    return;
  }

  document.getElementById('verify-nokey-row')?.classList.remove('visible');
  document.getElementById('verify-progress-row')?.classList.remove('visible');

  const emails = collectEmails();
  if (!emails.length) {
    showToast('No emails to check');
    return;
  }

  const btnVerify    = document.getElementById('btn-verify');
  const progressRow  = document.getElementById('verify-progress-row');
  const progressText = document.getElementById('verify-progress-text');

  await window.BasicEmailCheck.checkAll(emails, {
    onProgress(done, total) {
      if (!verificationRunning) {
        verificationRunning = true;
        btnVerify?.classList.add('verifying');
        progressRow?.classList.add('visible');
      }
      if (progressText) progressText.textContent = `Basic check… ${done} / ${total}`;
    },

    onResult(email, status) {
      const card = findRowByEmail(email);
      applyVerifyResult(card, status);
    },

    onComplete(summary) {
      verificationRunning = false;
      btnVerify?.classList.remove('verifying');
      progressRow?.classList.remove('visible');
      updateSummaryBar(summary);
      _syncActiveHistoryVerification();
      const ok  = summary.basic_valid   || 0;
      const bad = summary.basic_invalid || 0;
      const unk = summary.unknown       || 0;
      showToast(`${ok} Basic OK · ${bad} Basic Fail · ${unk} Unknown`);
    },
  });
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
    _icpKeywords = Array.isArray(d.le_icp_keywords) ? d.le_icp_keywords : [];
    const sessions = d.le_history?.sessions || [];
    sessions.forEach(s => {
      const host = _hostnameFromUrl(s.sourceUrl || s.url || '');
      if (host && !_scanHistoryHosts.has(host)) {
        _scanHistoryHosts.set(host, s.date || s.timestamp || '');
      }
    });
  });

  initOnboarding();
  window.CsvBulk.initQuota();       // bulk URL quota bar + CSV lockout
  initScanQuota();      // page scan quota bar + scan lockout
  initOutreachQuota();  // outreach generation quota bar + lockout
  window.Gmaps.initQuota();     // Google Maps business quota bar + lockout
  window.CsvBulk.initResumeBanner();
  initManualScan();
  setTimeout(initReferralStats, 350); // defer Supabase fetch until after panel open animation
  _initPopupLeadMeta(); // tags + notes panel
  _initRecentActivity(); // mini recent-scans widget on home screen
  _initOutreachBuilder(); // outreach template engine screen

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
        initScanQuota();
        initOutreachQuota();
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
//  MANUAL SCAN — real extraction via content script
// ═══════════════════════════════════════════════════════════

let _scanAborted = false;

// ── Multi-page scan state ─────────────────────────────────
let _pendingScanResults       = null;
let _pendingScanTab           = null;
let _pendingScanRelevantPages = [];
// Promise for the async OCR+PDF phase on the first page.
// _scanAdditionalPages awaits this before seeding its merged extractor
// so that OCR results from page 1 are included in the final merged output.
let _asyncScanPromise         = Promise.resolve();
let _appendMode               = false;
let _totalSitesScanned        = 0;

function initManualScan() {
  /** Gate scan start behind monthly quota (Free plan). */
  function _startScanIfAllowed(startFn) {
    _checkAndConsumeScanQuota(allowed => {
      if (!allowed) return;
      startFn();
    });
  }

  // ── "Manual Scan" button on main screen ──────────────────
  document.getElementById('btn-manual')?.addEventListener('click', () => {
    _startScanIfAllowed(() => {
      _appendMode = false;
      _totalSitesScanned = 0;
      // Reset session stats for a fresh scan session
      _ss_sites = 0; _ss_emails = 0; _ss_phones = 0; _ss_scores = [];
      const statsBar = document.getElementById('session-stats-bar');
      if (statsBar) statsBar.style.display = 'none';
      showScreen('screen-scan');
      _resetScanProgress();
      _startManualScan();
    });
  });

  // ── "New Scan" button — append results, add divider ──────
  document.getElementById('btn-new-scan')?.addEventListener('click', () => {
    _startScanIfAllowed(() => {
      _appendMode = true;
      _resetScanProgress();
      _startManualScan();
    });
  });

  // ── Back arrow — return to main menu ─────────────────────
  document.getElementById('btn-scan-back')?.addEventListener('click', () => {
    _scanAborted = true;
    showScreen('screen-main');
  });

  // ── Refresh button — clear cards, rescan current page ────
  document.getElementById('btn-scan-refresh')?.addEventListener('click', () => {
    _startScanIfAllowed(() => {
      _scanAborted = true;
      // Small tick to let current scan notice the abort flag
      setTimeout(() => {
        _scanAborted  = false;
        _appendMode   = false;
        _totalSitesScanned = 0;
        window.ExportUI.resetSelectAllLabel();
        // Clear all cards
        document.querySelectorAll('#cards-wrap .le-card, #cards-wrap .scan-divider').forEach(el => el.remove());
        window.ExportUI.updateSelCount();
        _resetScanProgress();
        _startManualScan();
      }, 50);
    });
  });
}


// ─── Progress helpers ─────────────────────────────────────

// Bar animation + scan-done coordination
let _barRaf      = null;
let _barStart    = null;
let _barDone     = false;
let _scanDone    = false;
let _donePayload = null;
let _sessionCard = null; // card prepended in current append-mode scan session

const BAR_TAU           = 3000; // ms: exponential time-constant (controls speed curve)
const BAR_FILL_DURATION = 400;  // ms: fast-fill current→100% when scan finishes

/**
 * Start the bar animation: ease-in 0→BAR_CEILING over BAR_MAIN_DURATION, then
 * creeps imperceptibly. Scan completion triggers _fillBarToDone().
 */
function _startBarAnimation() {
  _stopBarAnimation();
  _barDone     = false;
  _scanDone    = false;
  _donePayload = null;
  _sessionCard = null;
  _barStart    = performance.now();
  _tickBar();
}

function _tickBar() {
  const bar     = document.getElementById('prog-bar');
  const pctNum  = document.getElementById('prog-pct-num');
  const elapsed = performance.now() - _barStart;

  // Exponential approach: 99.5*(1 - e^(-t/τ))
  // Velocity decays smoothly — no ceiling, no wall, always moving
  const pct = 99.5 * (1 - Math.exp(-elapsed / BAR_TAU));

  if (bar)    bar.style.width    = `${pct}%`;
  if (pctNum) pctNum.textContent = `${Math.floor(pct)}%`;

  _barRaf = requestAnimationFrame(_tickBar); // runs until scan finishes
}

/**
 * Cancel the bar animation (used on scan error / abort).
 */
function _stopBarAnimation() {
  if (_barRaf) { cancelAnimationFrame(_barRaf); _barRaf = null; }
  _barDone     = false;
  _scanDone    = false;
  _donePayload = null;
}

/**
 * Reset the scan screen to the "running" state.
 * Shows the progress bar area, hides the done checkmark.
 */
function _resetScanProgress() {
  const progArea    = document.getElementById('prog-area');
  const progRunning = document.getElementById('prog-running');
  const progDone    = document.getElementById('prog-done');
  const cardsWrap   = document.getElementById('cards-wrap');

  // Restore prog-area, hide cards
  if (progArea) {
    progArea.style.display = '';
    progArea.style.opacity = '1';
    progArea.classList.remove('compact');
  }
  if (cardsWrap) cardsWrap.style.display = 'none';
  if (progRunning) progRunning.style.display = '';
  if (progDone)    progDone.style.display    = 'none';

  _stopBarAnimation();
  _updateScanProgress(0, 'Scanning…');

  // Reset checkmark
  const ring = document.getElementById('ck-ring');
  const mark = document.getElementById('ck-mark');
  if (ring) ring.classList.remove('drawn');
  if (mark) mark.classList.remove('drawn');
}

/**
 * Update the progress bar and status text.
 * @param {number} pct  0–100
 * @param {string} status  Label shown above the bar
 */
function _updateScanProgress(pct, status) {
  const bar    = document.getElementById('prog-bar');
  const pctNum = document.getElementById('prog-pct-num');
  const stat   = document.getElementById('prog-status');

  if (bar)    bar.style.width     = `${pct}%`;
  if (pctNum) pctNum.textContent  = `${Math.round(pct)}%`;
  if (stat)   stat.textContent    = status || '';
}

/**
 * Called when the real scan finishes. Cancels the rAF loop and fast-fills
 * the bar from its current position to 100%, then fires the done sequence.
 * @param {number} totalFound
 * @param {string} hostname
 * @param {number} pagesScanned  total pages scanned (1 = single page)
 */
function _notifyScanDone(totalFound, hostname, pagesScanned = 1) {
  _scanDone    = true;
  _donePayload = { totalFound, hostname, pagesScanned };
  _fillBarToDone();
}

/**
 * Cancels the creep loop and animates bar from current % → 100% in
 * BAR_FILL_DURATION ms, then sets _barDone and calls _tryShowDone().
 */
function _fillBarToDone() {
  if (_barRaf) { cancelAnimationFrame(_barRaf); _barRaf = null; }

  const bar      = document.getElementById('prog-bar');
  const pctNum   = document.getElementById('prog-pct-num');
  const startPct = parseFloat(bar?.style.width) || 0;
  const fillStart = performance.now();

  function _fillTick() {
    const t   = Math.min((performance.now() - fillStart) / BAR_FILL_DURATION, 1);
    const pct = startPct + (100 - startPct) * t;
    if (bar)    bar.style.width    = `${pct}%`;
    if (pctNum) pctNum.textContent = `${Math.round(pct)}%`;
    if (t < 1) {
      _barRaf = requestAnimationFrame(_fillTick);
    } else {
      _barRaf  = null;
      _barDone = true;
      _tryShowDone();
    }
  }
  _barRaf = requestAnimationFrame(_fillTick);
}

/** Fire the done UI only when both bar AND scan are finished — no pauses. */
function _tryShowDone() {
  if (!_barDone || !_scanDone || !_donePayload) return;
  _doShowDone(_donePayload.totalFound, _donePayload.hostname, _donePayload.pagesScanned);
}

/**
 * Transition to the "done" state: animate checkmark, then reveal cards.
 * Cards are built during scanning (opacity: 0) and only become visible here.
 * @param {number} totalFound
 * @param {string} hostname
 * @param {number} pagesScanned  total pages scanned (1 = single page)
 */
function _doShowDone(totalFound, hostname, pagesScanned = 1) {
  const progRunning = document.getElementById('prog-running');
  const progDone    = document.getElementById('prog-done');
  const doneText    = document.getElementById('done-text');
  const isAppend    = _appendMode;

  // Switch progress bar → checkmark panel
  if (progRunning) progRunning.style.display = 'none';
  if (progDone)    progDone.style.display    = '';

  // Subtitle: "hostname" or "hostname · N pages"
  if (doneText) {
    doneText.textContent = pagesScanned > 1
      ? `${hostname} · ${pagesScanned} pages`
      : hostname;
  }

  // Double-rAF: element must be visible + laid out before stroke transition fires
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const ring = document.getElementById('ck-ring');
    const mark = document.getElementById('ck-mark');
    if (ring) ring.classList.add('drawn');
    if (mark) mark.classList.add('drawn');
  }));

  // After checkmark finishes (~1.2s): fade out prog-area, show cards
  setTimeout(() => {
    const progArea  = document.getElementById('prog-area');
    const cardsWrap = document.getElementById('cards-wrap');

    // Fade out progress area
    if (progArea) {
      progArea.style.opacity = '0';
      setTimeout(() => { progArea.style.display = 'none'; }, 260);
    }

    // Reveal cards — animate only cards not yet shown (old cards keep their state)
    if (cardsWrap) {
      cardsWrap.style.display = '';
      cardsWrap.scrollTop = 0;
      const newCards = cardsWrap.querySelectorAll('.le-card:not(.card-in)');
      newCards.forEach((card, i) => {
        card.style.animationDelay = `${i * 70}ms`;
        card.classList.add('card-in');
      });
    }

    // Auto basic email check după scanare (dacă toggle-ul e activ)
    setTimeout(_basicAutoCheck, 400);
    // ZeroBounce auto-verify — paid only, OFF by default
    setTimeout(_zbAutoVerify, 600);
    // Sync verification into History after auto-checks finish
    setTimeout(_syncActiveHistoryVerification, 4000);
    _syncZbWidgetVisibility();

    // ── Item 7: Update session stats bar ─────────────────────
    const _domColl = _collectContactsFromDOM();
    _ss_sites  = document.querySelectorAll('#cards-wrap .le-card').length;
    _ss_emails = _domColl.emailContacts.length;
    _ss_phones = _domColl.phoneContacts.length;
    if (_pendingLeadScore != null) {
      // Track score per append session (replace last if same site, add if new)
      if (!isAppend) _ss_scores = [_pendingLeadScore];
      else if (!_ss_scores.includes(_pendingLeadScore)) _ss_scores.push(_pendingLeadScore);
    }
    _updateSessionStats();

    // Save this scan session to local history
    if (_lastScanResults) {
      const { results, sourceUrl, hostname: hn } = _lastScanResults;
      _saveToHistory({
        id:           crypto.randomUUID?.() || (Date.now() + '_' + Math.random().toString(36).substr(2, 9)),
        timestamp:    Date.now(),
        date:         new Date().toLocaleDateString('en-CA'),
        hostname:     hn,
        url:          sourceUrl,
        businessName: results.businessName || hn,
        emails:       (results.emails || []).map(e => ({ email: e.email })),
        phones:       (results.phones || []).map(p => (typeof p === 'string' ? p : p.phone)),
        socialLinks:  results.socialLinks || [],
      });
      _lastScanResults = null;
    }

    // Increment le_usage counter (used by Settings page + free plan limit check)
    const _month = _getCurrentMonth();
    _storageGet(['le_usage'], _ud => {
      const _prev = _ud.le_usage || {};
      const _used = _prev.month === _month ? (_prev.count || 0) : 0;
      _storageSet({ le_usage: { count: _used + 1, month: _month } });
    });
  }, 1200);
}

// ── Item 7: Session stats bar ─────────────────────────────
function _updateSessionStats() {
  const bar = document.getElementById('session-stats-bar');
  if (!bar) return;
  const sNum = document.getElementById('ss-sites-num');
  const eNum = document.getElementById('ss-emails-num');
  const pNum = document.getElementById('ss-phones-num');
  const scEl = document.getElementById('ss-score-num');
  if (sNum) sNum.textContent = _ss_sites;
  if (eNum) eNum.textContent = _ss_emails;
  if (pNum) pNum.textContent = _ss_phones;
  if (scEl) {
    const avg = _ss_scores.length
      ? Math.round(_ss_scores.reduce((a, b) => a + b, 0) / _ss_scores.length)
      : null;
    scEl.textContent = avg != null ? avg + '/100' : '—';
    scEl.className   = avg != null ? `ss-num sc-${_scoreColor(avg)}` : 'ss-num';
  }
  bar.style.display = _ss_sites > 0 ? '' : 'none';
}

/**
 * Insert a visual divider between scan sessions in #cards-wrap.
 * @param {string} label  e.g. the hostname of the new site
 */
function _addScanDivider(label) {
  const wrap = document.getElementById('cards-wrap');
  if (!wrap) return;
  const div = document.createElement('div');
  div.className = 'scan-divider';
  div.textContent = label || 'New scan';
  wrap.appendChild(div);
}


// ─── Main scan function ───────────────────────────────────

// ─── Unified Smart Scan ──────────────────────────────────
//
// Combines "Scan Page" + "Scan Full Site" into one flow:
//   1. Scans current page immediately (instant results)
//   2. Discovers all site pages in parallel:
//        - sitemap.xml → robots.txt → <a href> links (full discovery)
//        - detectRelevantPages from DOM (instant priority list)
//   3. Merges both: priority pages first, then remaining
//   4. Scans additional pages in parallel batches (CONCURRENCY = 8)
//
async function _startManualScan() {
  _scanAborted = false;

  document.getElementById('scan-empty')?.classList.remove('visible');
  document.getElementById('multipage-prompt')?.classList.remove('visible');

  _startBarAnimation();

  // ── Step 1: get active tab ────────────────────────────────
  let tab;
  try { [tab] = await chrome.tabs.query({ active: true, currentWindow: true }); } catch (_) {}
  if (!tab?.id) { _stopBarAnimation(); showToast('Cannot access current tab', true); return; }

  const hostname    = _hostnameFromUrl(tab.url || '');
  const topbarTitle = document.getElementById('scan-topbar-title');
  if (topbarTitle) topbarTitle.textContent = hostname || 'Scanning…';

  // ── Step 2: inject content script ────────────────────────
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'PING' });
  } catch (_) {
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content/content.js'] });
    } catch (err) { _stopBarAnimation(); showToast('Cannot scan this page', true); return; }
  }

  // ── Step 3: extract current page HTML ────────────────────
  let pageData;
  try { pageData = await chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_PAGE' }); }
  catch (err) { _stopBarAnimation(); showToast('Could not read page content', true); return; }
  if (!pageData?.ok || !pageData.html) { _stopBarAnimation(); showToast('Page returned no content', true); return; }

  // ── Step 4: parse + extract current page ─────────────────
  const parser = new DOMParser();
  const doc    = parser.parseFromString(pageData.html, 'text/html');

  let blacklist = window.DEFAULT_BLACKLIST_DOMAINS || [];
  try {
    const stored = await new Promise(r => chrome.storage.local.get(['le_blacklist'], r));
    if (stored.le_blacklist?.length) blacklist = stored.le_blacklist;
  } catch (_) {}

  const extractor = new window.LeadExtractor({ sourceUrl: tab.url, blacklist });

  // ── Phase A: sync scan — results appear immediately ──────
  extractor.scanPage(doc, pageData.html);
  const results = extractor.getResults();

  // ── Run website-quality detectors (score + tech stack) ──
  _pendingTechStack  = window.TechStackDetector?.detect(doc) || [];
  _pendingDetResults = window.DetectorEngine?.run(doc, { url: tab.url }) || [];
  const _scoreSum    = window.DetectorEngine?.scoreSummary(_pendingDetResults) || { score: 0 };
  _pendingLeadScore  = _pendingDetResults.length ? _scoreSum.score : null;
  _pendingAddress    = results.address || '';
  // Feed detector results to Outreach Builder for this scan
  _outreachDetectorResults = _pendingDetResults;

  if (_scanAborted) { _stopBarAnimation(); return; }

  _populateResults(results, tab.url, hostname);

  _pendingScanResults = results;
  _pendingScanTab     = tab;

  // ── Phase B: async enrichment (PDF + OCR) in background ──
  // Runs without blocking the UI. _pendingScanResults is updated
  // when done so _scanAdditionalPages picks up the extra contacts.
  // Store the promise so _scanAdditionalPages can await it before seeding.
  _asyncScanPromise = extractor.scanPageAsync(doc).then(enriched => {
    if (!_scanAborted) _pendingScanResults = enriched;
  }).catch(() => {});

  // ── Step 5: smart parallel discovery ─────────────────────
  const stat = document.getElementById('prog-status');
  if (stat) stat.textContent = 'Discovering pages…';

  const fetchFn = url => new Promise(resolve =>
    chrome.runtime.sendMessage({ type: 'FETCH_URL', url }, r => resolve(r || {}))
  );

  // Run DOM-based relevant detection instantly + full crawl discovery in parallel
  const relevantPages = window.LeadExtractor.detectRelevantPages(doc, tab.url);

  let fullSitePages = [];
  try {
    fullSitePages = await window.LeadExtractor.discoverAllPages(tab.url, fetchFn, 150);
  } catch (_) {}

  if (_scanAborted) { _stopBarAnimation(); return; }

  // Merge: DOM-detected relevant pages first (highest lead density),
  // then remaining full-site pages — no duplicates, exclude current page
  const seenUrls = new Set([tab.url, ...relevantPages]);
  const merged   = [
    ...relevantPages,
    ...fullSitePages.filter(u => !seenUrls.has(u)),
  ];

  if (stat) stat.textContent = `Found ${merged.length} page${merged.length !== 1 ? 's' : ''}…`;
  _pendingScanRelevantPages = merged;

  // ── Step 6: scan discovered pages (parallel batches) ─────
  const totalFound = results.emails.length + results.phones.length;
  if (merged.length > 0) {
    _scanAdditionalPages();
  } else if (totalFound === 0) {
    _notifyScanDone(0, hostname);
  } else {
    _notifyScanDone(totalFound, hostname);
  }

}


// ─── Populate results (live cards) ───────────────────────

/**
 * Populate #cards-wrap with real extracted contacts.
 * Called during scanning — cards appear live.
 */
function _populateResults(results, sourceUrl, hostname) {
  const wrap = document.getElementById('cards-wrap');
  if (!wrap) return;

  const isAppend = _appendMode;
  if (!isAppend) {
    _appendMode = false;
    _totalSitesScanned = 0;
    window.ExportUI.resetSelectAllLabel();
    // Clear previous cards (keep dividers)
    wrap.querySelectorAll('.le-card').forEach(c => c.remove());
  }

  const businessName = results.businessName || hostname || '';
  const now          = new Date().toISOString();

  const allEmails      = results.emails.map(e => ({
    email:       e.email,
    personName:  e.personName  || '',
    personTitle: e.personTitle || '',
  }));
  const allPhones      = results.phones.map(p => p.phone);
  const allSocialLinks = _dedupSocialLinks(results.socialLinks);

  // Persist for Outreach Builder context
  _lastScanBusinessName = businessName;
  try { _lastScanSiteUrl = new URL(sourceUrl).hostname.replace(/^www\./, ''); }
  catch (_) { _lastScanSiteUrl = hostname || ''; }

  // Store for history auto-save (latest call wins — correct for multi-page merges)
  _lastScanResults = { results, sourceUrl, hostname };

  // Compute per-card enrichment fields from current scan state
  const _scanHostname  = _hostnameFromUrl(sourceUrl);
  const _prevScanEntry = _scanHistoryHosts.get(_scanHostname);
  const _isRescan      = !!_prevScanEntry;
  const _rescanDaysAgo = _isRescan
    ? Math.max(0, Math.round((Date.now() - new Date(_prevScanEntry).getTime()) / 86400000))
    : 0;
  const _nameToCheck   = (businessName + ' ' + _scanHostname).toLowerCase();
  const _icpMatch      = _icpKeywords.length > 0 &&
    _icpKeywords.some(kw => kw && _nameToCheck.includes(kw.toLowerCase()));

  if (allEmails.length > 0 || allPhones.length > 0) {
    const card = _buildContactCard({
      emails:        allEmails,
      phones:        allPhones,
      socialLinks:   allSocialLinks,
      businessName,
      sourceUrl,
      sourceType:    'Website',
      dateExtracted: now,
      leadScore:     _pendingLeadScore,
      techStack:     _pendingTechStack,
      address:       _pendingAddress,
      isRescan:      _isRescan,
      rescanDaysAgo: _rescanDaysAgo,
      icpMatch:      _icpMatch,
    });

    const dot = card.querySelector('.le-card-status');
    if (dot) { dot.classList.replace('s-grey', 's-valid'); dot.title = 'Contacts found'; }

    if (isAppend) { wrap.prepend(card); _sessionCard = card; } else { wrap.appendChild(card); }
    bindFeedbackRow(card);
    window.ExportUI.updateSelCount();
  }

  // Update topbar title after insertion so DOM count includes the new card
  const topbarTitle = document.getElementById('scan-topbar-title');
  if (topbarTitle) {
    const cardCount = wrap.querySelectorAll('.le-card').length;
    topbarTitle.textContent = cardCount > 1
      ? `Results · ${cardCount} sites`
      : hostname || 'Results';
  }

  // Update modal export count note
  const countNote = document.getElementById('modal-count-note') || document.querySelector('.modal-count-note');
  if (countNote) {
    const { emailContacts, phoneContacts } = _collectContactsFromDOM();
    countNote.textContent = `${emailContacts.length} email${emailContacts.length !== 1 ? 's' : ''}, ${phoneContacts.length} phone${phoneContacts.length !== 1 ? 's' : ''} ready to export`;
  }
}


// ─── Score color helper ───────────────────────────────────
function _scoreColor(n) {
  if (n >= 70) return 'good';
  if (n >= 40) return 'warn';
  return 'bad';
}


// ─── Build expandable contact card ───────────────────────

/**
 * Build and return a .le-card element.
 * card = { emails, phones, businessName, sourceUrl, sourceType, dateExtracted,
 *          leadScore?, techStack?, address?, isRescan?, rescanDaysAgo?, icpMatch? }
 */
function _buildContactCard(card, context) {
  const phones     = card.phones  || [];
  const emails     = card.emails  || [];
  const firstEmail = emails[0]?.email || '';

  const el = document.createElement('div');
  el.className = 'le-card';

  // Store data for export / verification
  el.dataset.emails        = emails.map(e => e.email).join(',');
  el.dataset.phones        = phones.join(',');
  el.dataset.businessName  = card.businessName  || '';
  el.dataset.sourceUrl     = card.sourceUrl     || '';
  el.dataset.sourceType    = card.sourceType    || 'Website';
  el.dataset.dateExtracted = card.dateExtracted || new Date().toISOString();
  el.dataset.verification  = 'unverified';
  el.dataset.socialLinks   = JSON.stringify(card.socialLinks || []);

  // ── Brief label for card header ───────────────────────────
  const briefParts = [];
  if (firstEmail) briefParts.push(firstEmail);
  if (phones[0])  briefParts.push(phones[0]);
  const briefText = briefParts.join(' · ') || card.sourceUrl || '—';

  // ── Item 1: Lead score badge HTML ─────────────────────────
  const scoreBadgeHtml = (card.leadScore != null)
    ? `<span class="le-score-badge sc-${_scoreColor(card.leadScore)}" title="Website health score: ${card.leadScore}/100">${card.leadScore}</span>`
    : '';

  // ── Item 6: Already-scanned badge ────────────────────────
  const rescanHtml = card.isRescan
    ? `<span class="le-rescan-badge" title="Previously scanned">↩ ${card.rescanDaysAgo === 0 ? 'today' : card.rescanDaysAgo + 'd'}</span>`
    : '';

  // ── Item 8: ICP match badge ───────────────────────────────
  const icpBadgeHtml = _icpKeywords.length > 0
    ? (card.icpMatch
        ? '<span class="le-icp-badge icp-match" title="Matches your ICP keywords">ICP</span>'
        : '<span class="le-icp-badge icp-miss" title="Does not match ICP keywords">—</span>')
    : '';

  // ── Item 2: Build email field rows with type labels ───────
  let emailFieldsHtml = '';
  emails.forEach((e, i) => {
    const lbl = i === 0 ? '<span class="le-field-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#818cf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg></span>' : '<span class="le-field-icon"></span>';
    const personBadge = e.personName ? `<span class="le-person-badge" title="${e.personTitle ? e.personTitle : ''}">${_escHtml(e.personName)}${e.personTitle ? ' · <em>' + _escHtml(e.personTitle) + '</em>' : ''}</span>` : '';
    const verifTagHtml = i === 0 ? '<span class="le-email-verif-tag" title="Verification status"></span>' : '';
    emailFieldsHtml += `
      <div class="le-field-row">
        ${lbl}
        <span class="le-field-val v-email">${e.email}${personBadge}</span>
        ${verifTagHtml}
        <button class="le-copy-btn" data-copy="${e.email}" aria-label="Copy email">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
        </button>
      </div>`;
  });

  // ── Build phone field rows ────────────────────────────────
  let phoneFieldsHtml = '';
  phones.forEach((p, i) => {
    const lbl = i === 0 ? '<span class="le-field-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6ee7b7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg></span>' : '<span class="le-field-icon"></span>';
    phoneFieldsHtml += `
      <div class="le-field-row">
        ${lbl}
        <span class="le-field-val v-phone">${p}</span>
        <button class="le-copy-btn" data-copy="${p}" aria-label="Copy phone">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
        </button>
      </div>`;
  });

  // ── Name + URL field rows ─────────────────────────────────
  const nameHtml = card.businessName ? `
    <div class="le-field-row">
      <span class="le-field-lbl">Name</span>
      <span class="le-field-val v-name">${card.businessName}</span>
      <button class="le-copy-btn" data-copy="${card.businessName}" aria-label="Copy name">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
      </button>
    </div>` : '';

  const urlHtml = card.sourceUrl ? `
    <div class="le-field-row">
      <span class="le-field-lbl">URL</span>
      <span class="le-field-val v-url">${_hostnameFromUrl(card.sourceUrl)}</span>
      <button class="le-copy-btn" data-copy="${card.sourceUrl}" aria-label="Copy URL">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
      </button>
    </div>` : '';

  // ── Item 5: Address field (from Schema.org) ───────────────
  const addressHtml = card.address ? `
    <div class="le-field-row">
      <span class="le-field-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f472b6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg></span>
      <span class="le-field-val v-address">${_escHtml(card.address)}</span>
      <button class="le-copy-btn" data-copy="${_escHtml(card.address)}" aria-label="Copy address">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
      </button>
    </div>` : '';

  // ── Build social link field rows ──────────────────────────
  const socialLinks = _dedupSocialLinks(card.socialLinks);
  let socialLinksHtml = '';
  socialLinks.forEach((s, i) => {
    const platformIcon = (typeof getSocialPlatformIcon === 'function' && getSocialPlatformIcon(s.platform, 14)) || null;
    const iconHtml = platformIcon
      ? `<span class="le-field-icon" title="${s.platform}">${platformIcon}</span>`
      : (i === 0
          ? '<span class="le-field-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fb923c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg></span>'
          : '<span class="le-field-icon"></span>');
    socialLinksHtml += `
      <div class="le-field-row">
        ${iconHtml}
        <span class="le-field-val v-social">${_escHtml(s.url)}</span>
        <button class="le-copy-btn" data-copy="${_escHtml(s.url)}" aria-label="Copy ${s.platform} URL">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
        </button>
      </div>`;
  });

  // ── Item 4: Tech stack chips row ──────────────────────────
  const techStackHtml = (card.techStack?.length > 0) ? `
    <div class="le-techstack-row">
      ${card.techStack.map(t => `<span class="le-stack-chip" title="${t.full}">${t.full}</span>`).join('')}
    </div>` : '';

  // ── Item 3: Quick-copy full profile button ────────────────
  const profileParts = [
    card.businessName && `Company: ${card.businessName}`,
    emails.length     && `Email: ${emails.map(e => e.email).join(', ')}`,
    phones.length     && `Phone: ${phones.join(', ')}`,
    card.sourceUrl    && `Website: ${card.sourceUrl}`,
    card.address      && `Address: ${card.address}`,
    (() => {
      const li = socialLinks.find(s => s.platform === 'LinkedIn');
      return li ? `LinkedIn: ${li.url}` : '';
    })(),
  ].filter(Boolean).join('\n');

  const copyProfileHtml = (emails.length || phones.length) ? `
    <div class="le-copy-profile-row">
      <button class="le-copy-profile-btn" data-profile="${_escHtml(profileParts)}" title="Copy all contact details">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
        Copy full profile
      </button>
    </div>` : '';

  // ── Assemble full card HTML ───────────────────────────────
  el.innerHTML = `
    <div class="le-card-head">
      <div class="le-card-chk"></div>
      <div class="le-card-info">
        <div class="le-card-name">${card.businessName || _hostnameFromUrl(card.sourceUrl) || 'Contact'}</div>
        <div class="le-card-brief">${briefText}${rescanHtml}</div>
      </div>
      ${icpBadgeHtml}
      ${scoreBadgeHtml}
      <span class="le-card-status s-grey" title="Unverified"></span>
      <span class="le-card-verif-label" title="Email verification status"></span>
      <span class="le-card-chev">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
      </span>
    </div>
    <div class="le-card-body">
      <div class="le-card-inner">
        ${nameHtml}
        ${urlHtml}
        ${addressHtml}
        ${emailFieldsHtml}
        ${phoneFieldsHtml}
        ${socialLinksHtml}
        ${techStackHtml}
        ${copyProfileHtml}
        ${_FEEDBACK_ROW_HTML}
      </div>
    </div>`;

  // ── Toggle expand / collapse on card head click ───────────
  const head = el.querySelector('.le-card-head');
  head?.addEventListener('click', e => {
    if (e.target.closest('.le-card-chk')) return;
    el.classList.toggle('expanded');
  });

  // ── Checkbox toggle ───────────────────────────────────────
  const chk = el.querySelector('.le-card-chk');
  chk?.addEventListener('click', e => {
    e.stopPropagation();
    const isOn = chk.classList.toggle('on');
    el.classList.toggle('is-checked', isOn);
    if (context === 'csv') {
      window.CsvBulk.onCardCheckboxToggle(isOn);
    } else {
      if (!isOn) {
        window.ExportUI.resetSelectAllLabel();
      }
      window.ExportUI.updateSelCount();
    }
  });

  // ── Copy buttons (fields) ─────────────────────────────────
  el.querySelectorAll('.le-copy-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const text = btn.dataset.copy || '';
      if (text) navigator.clipboard?.writeText(text).then(() => showToast('Copied!'));
    });
  });

  // ── Item 3: Copy full profile button ─────────────────────
  el.querySelectorAll('.le-copy-profile-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const text = btn.dataset.profile || '';
      if (text) navigator.clipboard?.writeText(text).then(() => showToast('Profile copied!'));
    });
  });

  return el;
}


// ─── Multi-page scan engine ───────────────────────────────

/**
 * Fetches every URL in _pendingScanRelevantPages via the background service
 * worker, extracts contacts from each, merges them, then shows done state.
 */
async function _scanAdditionalPages() {
  if (!_pendingScanTab) return;

  const tab      = _pendingScanTab;
  const hostname = _hostnameFromUrl(tab.url || '');
  const pages    = _pendingScanRelevantPages;

  // Show progress bar (hide done panel if visible from a previous scan)
  const progRunning = document.getElementById('prog-running');
  const progDone    = document.getElementById('prog-done');
  if (progRunning) progRunning.style.display = '';
  if (progDone)    progDone.style.display    = 'none';

  document.getElementById('scan-empty')?.classList.remove('visible');
  document.getElementById('multipage-prompt')?.classList.remove('visible');

  // Load blacklist
  let blacklist = window.DEFAULT_BLACKLIST_DOMAINS || [];
  try {
    const stored = await new Promise(r => chrome.storage.local.get(['le_blacklist'], r));
    if (stored.le_blacklist?.length) blacklist = stored.le_blacklist;
  } catch (_) {}

  // Wait for the async OCR+PDF phase to finish before seeding the merged extractor.
  // This ensures OCR results from page 1 are included in the final merged output.
  // _asyncScanPromise resolves immediately if there was no OCR to do.
  await _asyncScanPromise;

  // Seed a merged extractor with first-page results (emails, phones, socials, businessName)
  const merged = new window.LeadExtractor({ sourceUrl: tab.url, blacklist });
  if (_pendingScanResults) {
    _pendingScanResults.emails.forEach(e => merged._addEmail(e.email, e.source));
    _pendingScanResults.phones.forEach(p => merged._addPhone(p.phone));
    if (_pendingScanResults.businessName) merged._businessName = _pendingScanResults.businessName;
    (_pendingScanResults.socialLinks || []).forEach(sl => {
      if (sl.platform) merged._socialLinks.set(sl.platform, sl);
    });
  }

  const total       = pages.length;
  // CONCURRENCY: 8 parallel fetches — aggressive but within Chrome's per-host limit.
  // Tab-based fallback (for 403/WAF-blocked pages) is handled inside background.js —
  // those open a real browser tab which is slower, so batch size stays manageable.
  const CONCURRENCY = 8;
  let doneCount     = 0;

  // Level-2 crawl: collect new high-value links found inside contact/about/team pages.
  // Cap at 20 extra pages total to avoid runaway scans.
  const seenUrls    = new Set([tab.url, ...pages]);
  const L2_CAP      = 20;
  const l2Queue     = [];

  // Score a URL for relevance (same scoring as discoverAllPages)
  const _scoreUrl = u => {
    const l = u.toLowerCase();
    if (/contact|reach|touch|get-in-touch/.test(l)) return 10;
    if (/about|team|staff|people/.test(l))           return 8;
    if (/location|office|find|direction/.test(l))    return 6;
    if (/department|service|clinic|doctor/.test(l))  return 4;
    return 0;
  };

  for (let i = 0; i < total && !_scanAborted; i += CONCURRENCY) {
    const batch = pages.slice(i, i + CONCURRENCY);

    const stat = document.getElementById('prog-status');
    if (stat) {
      const upTo = Math.min(i + CONCURRENCY, total);
      stat.textContent = `Scanning ${doneCount + 1}–${upTo} / ${total} pages…`;
    }

    await Promise.allSettled(batch.map(async pageUrl => {
      if (_scanAborted) return;
      try {
        const response = await new Promise(resolve =>
          chrome.runtime.sendMessage({ type: 'FETCH_URL', url: pageUrl }, resolve)
        );
        if (response?.html) {
          const parser  = new DOMParser();
          const pageDoc = parser.parseFromString(response.html, 'text/html');
          merged.scanAdditionalPage(pageDoc, pageUrl, response.html);

          // Level-2: collect new relevant links from high-value pages
          if (_scoreUrl(pageUrl) >= 6 && l2Queue.length < L2_CAP) {
            try {
              const origin = new URL(tab.url).origin;
              pageDoc.querySelectorAll('a[href]').forEach(a => {
                try {
                  const abs = new URL(a.getAttribute('href'), pageUrl).href.split('#')[0].replace(/\/$/, '');
                  if (abs.startsWith(origin) && !seenUrls.has(abs) && _scoreUrl(abs) >= 4 && l2Queue.length < L2_CAP) {
                    seenUrls.add(abs);
                    l2Queue.push(abs);
                  }
                } catch (_) {}
              });
            } catch (_) {}
          }
        }
      } catch (_) {}
      doneCount++;
    }));
  }

  // Scan level-2 pages discovered from contact/about/team pages
  if (l2Queue.length > 0 && !_scanAborted) {
    const stat = document.getElementById('prog-status');
    for (let i = 0; i < l2Queue.length && !_scanAborted; i += CONCURRENCY) {
      const batch = l2Queue.slice(i, i + CONCURRENCY);
      if (stat) stat.textContent = `Deep scan ${Math.min(i + CONCURRENCY, l2Queue.length)} / ${l2Queue.length} sub-pages…`;
      await Promise.allSettled(batch.map(async pageUrl => {
        try {
          const response = await new Promise(resolve =>
            chrome.runtime.sendMessage({ type: 'FETCH_URL', url: pageUrl }, resolve)
          );
          if (response?.html) {
            const parser  = new DOMParser();
            const pageDoc = parser.parseFromString(response.html, 'text/html');
            merged.scanAdditionalPage(pageDoc, pageUrl, response.html);
          }
        } catch (_) {}
      }));
    }
  }

  if (_scanAborted) return;

  const mergedResults = merged.getResults();
  // socialLinks already accumulated in merged._socialLinks via scanAdditionalPage
  const totalFound = mergedResults.emails.length + mergedResults.phones.length;

  // Re-populate cards with the full merged results
  if (_appendMode) {
    if (_sessionCard) { _sessionCard.remove(); _sessionCard = null; }
  } else {
    _appendMode = false;
    document.querySelectorAll('#cards-wrap .le-card').forEach(c => c.remove());
  }
  // Sync address from merged results (multi-page may have found schema.org data)
  if (mergedResults.address && !_pendingAddress) _pendingAddress = mergedResults.address;
  _populateResults(mergedResults, tab.url, hostname);

  // pages.length = additional pages; +1 for the first page
  _notifyScanDone(totalFound, hostname, pages.length + 1);
}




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


// ─── Outreach Builder Screen ──────────────────────────────

/**
 * Last scan context — persisted so the Outreach Builder can pick it up
 * even after the user navigates back to the main screen.
 * Updated by _populateResults() on every successful scan.
 */
let _lastScanBusinessName    = '';
let _lastScanSiteUrl         = '';

/**
 * Current outreach context — rebuilt on each generate/regenerate.
 * Populated from the scan's detector results when the screen opens.
 */
let _outreachDetectorResults  = [];
let _outreachSiteUrl          = '';
let _outreachBusinessName     = '';
let _outreachLastResult       = null;
let _outreachHasGenerated     = false;   // #4 tracks first generation
let _outreachPreviousMessage  = '';      // #9 undo state
let _outreachPreviousSubject  = '';
let _outreachIsModified       = false;   // #2 manual-edit tracking

/**
 * Open the outreach screen, optionally pre-seeding it with detector data
 * from the most recent scan.
 *
 * @param {{ detectorResults?: object[], siteUrl?: string, businessName?: string }} [opts]
 */
function openOutreachScreen(opts = {}) {
  _outreachDetectorResults = opts.detectorResults || [];
  _outreachSiteUrl         = opts.siteUrl || _currentPageHostname || '';
  _outreachBusinessName    = opts.businessName || '';

  // Reset session state when opening fresh
  _outreachHasGenerated    = false;
  _outreachPreviousMessage = '';
  _outreachPreviousSubject = '';
  _outreachIsModified      = false;

  // Reset Generate / Regenerate button visibility
  const genBtn   = document.getElementById('btn-outreach-generate');
  const regenBtn = document.getElementById('btn-outreach-regen-bottom');
  if (genBtn)   genBtn.style.display   = '';
  if (regenBtn) regenBtn.style.display = 'none';
  const undoBtn = document.getElementById('btn-outreach-undo');
  if (undoBtn) undoBtn.style.display = 'none';
  document.getElementById('btn-outreach-regenerate')?.classList.remove('has-modified-dot');

  // Reset subject wrap
  const subjectWrap = document.getElementById('outreach-subject-wrap');
  if (subjectWrap) subjectWrap.style.display = 'none';
  const subjectInput = document.getElementById('outreach-subject');
  if (subjectInput) subjectInput.value = '';

  showScreen('screen-outreach');

  // Refresh quota UI when entering the screen
  _storageGet(window.Subscription.STORAGE_KEYS.concat(['le_outreach_count', 'le_outreach_month']), data => {
    const { hasAccess: unlimited } = window.Subscription.computeAccess(data);
    const month = _getCurrentMonth();
    const used  = data.le_outreach_month === month
      ? parseInt(data.le_outreach_count || 0, 10)
      : 0;
    _updateOutreachQuotaBar(used, unlimited);
    applyOutreachLimitLockout(!unlimited && used >= FREE_OUTREACH_MONTH_LIMIT);
  });

  // #5 Auto-generate when context is already known from a scan
  if (_outreachDetectorResults.length > 0 || _outreachSiteUrl) {
    setTimeout(_outreachGenerate, 80);
  }
}

/**
 * Read current persona selection from the persona grid.
 * @returns {string}
 */
function _outreachPersona() {
  return document.querySelector('#persona-grid .persona-chip.active')?.dataset.persona || 'founder';
}

/**
 * Alias — generator pipeline uses _outreachTone(); routes through persona.
 * @returns {string}
 */
function _outreachTone() {
  return _outreachPersona();
}

/**
 * Read current length selection.
 * @returns {string}
 */
function _outreachLength() {
  return document.querySelector('#outreach-length-chips .outreach-chip.active')?.dataset.length || 'medium';
}

/**
 * Generate a new outreach message and render it.
 */

// Cached DOM refs for outreach screen — set once in _initOutreachBuilder.
let _outreachElOutput    = null;
let _outreachElBadge     = null;
let _outreachElCopyBtn   = null;
let _outreachElRecipient = null;
let _outreachElSender    = null;
let _outreachElSubject   = null;

function _outreachGenerate() {
  _checkAndConsumeOutreachQuota(allowed => {
    if (!allowed) return;
    _outreachGenerateCore();
  });
}

function _outreachGenerateCore() {
  if (!window.OutreachBuilder) {
    console.warn('[Outreach] OutreachBuilder not loaded');
    return;
  }

  // #9 Save current message for undo before overwriting
  const prevMsg     = _outreachElOutput?.value || '';
  const prevSubject = _outreachElSubject?.value || '';
  if (prevMsg && _outreachHasGenerated) {
    _outreachPreviousMessage = prevMsg;
    _outreachPreviousSubject = prevSubject;
  }

  const recipientName = _outreachElRecipient?.value.trim() || '';
  const senderName    = _outreachElSender?.value.trim()    || '';

  // #1 Use buildWithSubject to get subject + body together
  const builder = window.OutreachBuilder.buildWithSubject || window.OutreachBuilder.build;
  const result  = builder({
    detectorResults: _outreachDetectorResults,
    tone:            _outreachTone(),
    length:          _outreachLength(),
    siteUrl:         _outreachSiteUrl,
    businessName:    _outreachBusinessName,
    recipientName,
    senderName,
    manualIssues:    _getSelectedIssueIds(),
  });

  _outreachLastResult = result;
  _outreachIsModified = false;

  // #1 Populate subject line
  const subjectWrap = document.getElementById('outreach-subject-wrap');
  if (_outreachElSubject && result.subject) {
    _outreachElSubject.value = result.subject;
    if (subjectWrap) subjectWrap.style.display = '';
  } else if (subjectWrap) {
    subjectWrap.style.display = 'none';
  }

  // #2 Populate editable body, clear modified state
  if (_outreachElOutput) {
    _outreachElOutput.value = result.message;
    _outreachElOutput.classList.remove('is-modified');
  }
  document.getElementById('btn-outreach-regenerate')?.classList.remove('has-modified-dot');

  // Problem badge
  if (_outreachElBadge) {
    if (result.problemType && result.problemType !== 'generic') {
      _outreachElBadge.textContent   = result.problemType.replace(/-/g, ' ');
      _outreachElBadge.style.display = 'inline-flex';
    } else {
      _outreachElBadge.style.display = 'none';
    }
  }

  // #3 Personalization score + isContextualized
  _outreachUpdateScore(result);

  // #8 Word count + platform hint
  _outreachUpdateWordCount(result.message);

  // Enable copy buttons
  if (_outreachElCopyBtn) _outreachElCopyBtn.disabled = false;
  const copyChevron = document.getElementById('btn-outreach-copy-more');
  if (copyChevron) copyChevron.disabled = false;

  // #4 Swap Generate → Regenerate button after first generation
  if (!_outreachHasGenerated) {
    _outreachHasGenerated = true;
    const genBtn   = document.getElementById('btn-outreach-generate');
    const regenBtn = document.getElementById('btn-outreach-regen-bottom');
    if (genBtn)   genBtn.style.display   = 'none';
    if (regenBtn) regenBtn.style.display = '';
  }

  // #9 Show Undo button now that we have a previous state saved
  if (_outreachPreviousMessage) {
    const undoBtn = document.getElementById('btn-outreach-undo');
    if (undoBtn) undoBtn.style.display = '';
  }
}

/** #3 Update the personalization score pill */
function _outreachUpdateScore(result) {
  const el = document.getElementById('outreach-persona-score');
  if (!el || !result) return;

  const p = result.personalization;
  if (!p) { el.style.display = 'none'; return; }

  const isCtx = result.isContextualized;
  const label = isCtx ? (p.label || 'Low') : 'Generic';
  const cls   = isCtx ? `score-${label.toLowerCase()}` : 'score-generic';

  el.className     = `outreach-persona-score ${cls}`;
  el.textContent   = isCtx ? `${label} personalization` : 'Generic message';
  el.style.display = 'inline-flex';
}

/** #8 Update word count + platform hint */
function _outreachUpdateWordCount(text) {
  const el = document.getElementById('outreach-word-count');
  if (!el) return;
  if (!text || !text.trim()) { el.style.display = 'none'; return; }

  const words = text.trim().split(/\s+/).filter(Boolean).length;
  let hint = '';
  let cls  = '';

  if      (words <= 60)  { hint = 'Good for LinkedIn DM';       cls = ''; }
  else if (words <= 120) { hint = 'Good for cold email';         cls = ''; }
  else if (words <= 200) { hint = 'Long — consider trimming';    cls = 'wc-warning'; }
  else                   { hint = 'Too long for cold outreach';  cls = 'wc-danger'; }

  el.textContent   = `~${words} words · ${hint}`;
  el.className     = `outreach-word-count ${cls}`.trim();
  el.style.display = 'block';
}

/**
 * Wire all outreach screen events.
 */
function _initOutreachBuilder() {

  // ── Cache static DOM refs once ────────────────────────────
  _outreachElOutput    = document.getElementById('outreach-output');
  _outreachElBadge     = document.getElementById('outreach-problem-badge');
  _outreachElCopyBtn   = document.getElementById('btn-outreach-copy');
  _outreachElRecipient = document.getElementById('outreach-recipient');
  _outreachElSender    = document.getElementById('outreach-sender');
  _outreachElSubject   = document.getElementById('outreach-subject');

  // ── Hero button: Outreach Builder on main screen ─────────
  document.getElementById('btn-outreach')?.addEventListener('click', () => {
    openOutreachScreen({
      siteUrl:      _lastScanSiteUrl      || _currentPageHostname || '',
      businessName: _lastScanBusinessName || '',
    });
  });

  // ── Persona chip selection ────────────────────────────────
  const _personaChips  = document.querySelectorAll('#persona-grid .persona-chip');
  const _personaDescEl = document.getElementById('persona-desc');
  const _personaDescMap = window.Outreach?.ToneConfig?.PERSONAS || {};

  _personaChips.forEach(chip => {
    chip.addEventListener('click', () => {
      _personaChips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      if (_personaDescEl) {
        const pid = chip.dataset.persona;
        _personaDescEl.textContent = _personaDescMap[pid]?.description || '';
      }
      if (_outreachHasGenerated) _outreachGenerate();
    });
  });

  // ── Length chip selection ─────────────────────────────────
  const _lengthChips = document.querySelectorAll('#outreach-length-chips .outreach-chip');
  _lengthChips.forEach(chip => {
    chip.addEventListener('click', () => {
      _lengthChips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      if (_outreachHasGenerated) _outreachGenerate();
    });
  });

  // ── Generate button ───────────────────────────────────────
  document.getElementById('btn-outreach-generate')?.addEventListener('click', _outreachGenerate);

  // ── Regenerate bottom button ──────────────────────────────
  document.getElementById('btn-outreach-regen-bottom')?.addEventListener('click', _outreachGenerate);

  // ── Regenerate (topbar icon) ──────────────────────────────
  document.getElementById('btn-outreach-regenerate')?.addEventListener('click', _outreachGenerate);

  // ── #2 Track manual edits → show modified dot on regenerate ──
  _outreachElOutput?.addEventListener('input', () => {
    if (!_outreachHasGenerated) return;
    if (!_outreachIsModified) {
      _outreachIsModified = true;
      document.getElementById('btn-outreach-regenerate')?.classList.add('has-modified-dot');
    }
    // Live word count update while editing
    _outreachUpdateWordCount(_outreachElOutput.value);
  });

  // ── #10 Copy main button (copies body only) ───────────────
  _outreachElCopyBtn?.addEventListener('click', () => {
    const text = _outreachElOutput?.value;
    if (!text) return;
    // Close dropdown if open
    document.getElementById('outreach-copy-menu')?.classList.remove('is-open');
    document.getElementById('btn-outreach-copy-more')?.classList.remove('is-open');
    navigator.clipboard.writeText(text).then(() => {
      showToast('Message copied!');
    }).catch(() => {
      _outreachElOutput.select();
      document.execCommand('copy');
      showToast('Message copied!');
    });
  });

  // ── #10 Copy chevron — toggle dropdown ───────────────────
  document.getElementById('btn-outreach-copy-more')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const menu    = document.getElementById('outreach-copy-menu');
    const chevron = document.getElementById('btn-outreach-copy-more');
    const isOpen  = menu?.classList.contains('is-open');
    menu?.classList.toggle('is-open', !isOpen);
    chevron?.classList.toggle('is-open', !isOpen);
  });

  // Close copy dropdown on outside click
  document.addEventListener('click', () => {
    document.getElementById('outreach-copy-menu')?.classList.remove('is-open');
    document.getElementById('btn-outreach-copy-more')?.classList.remove('is-open');
  });

  // ── #10 Copy body only ────────────────────────────────────
  document.getElementById('btn-copy-body-only')?.addEventListener('click', () => {
    const text = _outreachElOutput?.value;
    if (!text) return;
    document.getElementById('outreach-copy-menu')?.classList.remove('is-open');
    navigator.clipboard.writeText(text).then(() => showToast('Body copied!'));
  });

  // ── #10 Copy subject + body ───────────────────────────────
  document.getElementById('btn-copy-full-email')?.addEventListener('click', () => {
    const subject = _outreachElSubject?.value || '';
    const body    = _outreachElOutput?.value  || '';
    if (!body) return;
    document.getElementById('outreach-copy-menu')?.classList.remove('is-open');
    const full = subject ? `Subject: ${subject}\n\n${body}` : body;
    navigator.clipboard.writeText(full).then(() => showToast('Subject + body copied!'));
  });

  // ── #1 Copy subject button ────────────────────────────────
  document.getElementById('btn-copy-subject')?.addEventListener('click', () => {
    const subject = _outreachElSubject?.value;
    if (!subject) return;
    navigator.clipboard.writeText(subject).then(() => showToast('Subject copied!'));
  });

  // ── #9 Undo last regeneration ─────────────────────────────
  document.getElementById('btn-outreach-undo')?.addEventListener('click', () => {
    if (!_outreachPreviousMessage) return;
    if (_outreachElOutput)  _outreachElOutput.value  = _outreachPreviousMessage;
    if (_outreachElSubject) _outreachElSubject.value = _outreachPreviousSubject;
    _outreachPreviousMessage = '';
    _outreachPreviousSubject = '';
    _outreachIsModified = false;
    document.getElementById('btn-outreach-regenerate')?.classList.remove('has-modified-dot');
    document.getElementById('btn-outreach-undo').style.display = 'none';
    // Update word count to reflect restored message
    _outreachUpdateWordCount(_outreachElOutput?.value || '');
    showToast('Message restored');
  });

  // ── #7 Suggest persona based on detected niche ───────────
  document.getElementById('btn-suggest-persona')?.addEventListener('click', () => {
    const TC     = window.Outreach?.ToneConfig;
    const config = window.Outreach?.Config;
    if (!TC || !TC.suggestPersona) return;

    const niche     = config?.inferNiche(_outreachSiteUrl || '') || '';
    const suggested = TC.suggestPersona(niche);

    const target = document.querySelector(`#persona-grid .persona-chip[data-persona="${suggested}"]`);
    if (!target) return;

    document.querySelectorAll('#persona-grid .persona-chip').forEach(c => c.classList.remove('active'));
    target.classList.add('active');

    const descEl   = document.getElementById('persona-desc');
    const personas = TC.PERSONAS || {};
    if (descEl) descEl.textContent = personas[suggested]?.description || '';

    if (_outreachHasGenerated) _outreachGenerate();

    const nicheLabel = niche ? ` for ${niche}` : '';
    showToast(`Suggested: ${personas[suggested]?.label || suggested}${nicheLabel}`);
  });

  // ── Issue selectors ───────────────────────────────────────
  _initIssueSelectors();
}

// ─── Issue / Opportunity Selector ─────────────────────────
/**
 * State: { [categoryId]: Set<string> }
 * Each Set contains selected option ids. Custom entries use
 * a special key prefix 'custom:' followed by the user's text.
 */
const _issueSelections = {};

/**
 * Returns a flat array of human-readable label strings for all
 * currently selected issues across all categories.
 * Used by _outreachGenerate() to pass into the builder.
 *
 * @returns {string[]}
 */
function _getSelectedIssueLabels() {
  const cats = window.Outreach?.IssueCategories;
  if (!cats) return [];
  const labels = [];
  cats.forEach(cat => {
    const sel = _issueSelections[cat.id];
    if (!sel || sel.size === 0) return;
    sel.forEach(val => {
      if (val.startsWith('custom:')) {
        const txt = val.slice(7).trim();
        if (txt) labels.push(txt);
      } else {
        const opt = cat.options.find(o => o.id === val);
        if (opt) labels.push(opt.label);
      }
    });
  });
  return labels;
}

/**
 * Returns a flat array of issue ID strings for all currently selected issues.
 * Custom issues (not in the catalogue) are omitted — they have no intelligence
 * template and are handled as a graceful fallback inside ContextualBuilder.
 *
 * @returns {string[]}
 */
function _getSelectedIssueIds() {
  const cats = window.Outreach?.IssueCategories;
  if (!cats) return [];
  const ids = [];
  cats.forEach(cat => {
    const sel = _issueSelections[cat.id];
    if (!sel || sel.size === 0) return;
    sel.forEach(val => {
      // Skip custom entries — they have no intelligence template
      if (!val.startsWith('custom:')) {
        ids.push(val);
      }
    });
  });
  return ids;
}

/**
 * Build and inject the issue selector UI into #outreach-issues.
 * Called once from _initOutreachBuilder.
 */
function _initIssueSelectors() {
  const cats = window.Outreach?.IssueCategories;
  if (!cats) return;

  const container = document.getElementById('outreach-issues');
  if (!container) return;

  // Init state
  cats.forEach(cat => { _issueSelections[cat.id] = new Set(); });

  container.innerHTML = '';

  cats.forEach(cat => {
    const block = document.createElement('div');
    block.className = 'issue-category';
    block.dataset.catId = cat.id;

    // ── Header ──
    block.innerHTML = `
      <div class="issue-cat-header">
        <div class="issue-cat-left">
          <span class="issue-cat-label">${cat.label}</span>
          <span class="issue-cat-count">0</span>
        </div>
        <svg class="issue-cat-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="6 9 12 15 18 9"/>
        </svg>
      </div>
      <div class="issue-cat-chips-preview"></div>
      <div class="issue-cat-panel">
        <div class="issue-option-list"></div>
        <div class="issue-custom-wrap">
          <input class="issue-custom-input" type="text" placeholder="Describe the issue…" maxlength="80" autocomplete="off" spellcheck="false">
          <button class="issue-custom-add">Add</button>
        </div>
      </div>
    `;

    const header        = block.querySelector('.issue-cat-header');
    const panel         = block.querySelector('.issue-cat-panel');
    const optionList    = block.querySelector('.issue-option-list');
    const customWrap    = block.querySelector('.issue-custom-wrap');
    const customInput   = block.querySelector('.issue-custom-input');
    const customAddBtn  = block.querySelector('.issue-custom-add');
    const preview       = block.querySelector('.issue-cat-chips-preview');

    // ── Toggle open/close ──
    header.addEventListener('click', () => {
      block.classList.toggle('is-open');
    });

    // ── Render option chips (non-custom) ──
    cat.options.filter(o => !o.isCustom).forEach(opt => {
      const btn = document.createElement('button');
      btn.className = 'issue-option';
      btn.textContent = opt.label;
      btn.dataset.optId = opt.id;

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const sel = _issueSelections[cat.id];
        if (sel.has(opt.id)) {
          sel.delete(opt.id);
          btn.classList.remove('is-selected');
        } else {
          sel.add(opt.id);
          btn.classList.add('is-selected');
        }
        _updateCategoryState(block, cat, preview);
      });

      optionList.appendChild(btn);
    });

    // ── Custom option trigger ──
    const customTrigger = document.createElement('button');
    customTrigger.className = 'issue-option is-custom';
    customTrigger.textContent = 'Custom issue…';
    customTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      customWrap.classList.toggle('is-visible');
      if (customWrap.classList.contains('is-visible')) {
        customInput.focus();
      }
    });
    optionList.appendChild(customTrigger);

    // ── Add custom value ──
    function _addCustomValue() {
      const txt = customInput.value.trim();
      if (!txt) return;
      const key = 'custom:' + txt;
      if (!_issueSelections[cat.id].has(key)) {
        _issueSelections[cat.id].add(key);
        _updateCategoryState(block, cat, preview);
      }
      customInput.value = '';
      customWrap.classList.remove('is-visible');
    }

    customAddBtn.addEventListener('click', (e) => { e.stopPropagation(); _addCustomValue(); });
    customInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); _addCustomValue(); }
      if (e.key === 'Escape') { customWrap.classList.remove('is-visible'); }
    });

    container.appendChild(block);
  });
}

/**
 * Update category visual state after a selection change:
 * - has-selections class
 * - count badge
 * - preview chips
 *
 * @param {HTMLElement} block
 * @param {object}      cat     — category config object
 * @param {HTMLElement} preview — .issue-cat-chips-preview element
 */
function _updateCategoryState(block, cat, preview) {
  const sel   = _issueSelections[cat.id];
  const count = sel.size;
  const badge = block.querySelector('.issue-cat-count');

  if (count > 0) {
    block.classList.add('has-selections');
    if (badge) badge.textContent = count;
  } else {
    block.classList.remove('has-selections');
  }

  // Rebuild preview chips
  preview.innerHTML = '';
  sel.forEach(val => {
    let label;
    if (val.startsWith('custom:')) {
      label = val.slice(7).trim();
    } else {
      const opt = cat.options.find(o => o.id === val);
      label = opt ? opt.label : val;
    }
    const tag = document.createElement('span');
    tag.className = 'issue-active-tag';
    tag.innerHTML = `${label}<i class="issue-active-tag-remove" data-val="${val}" title="Remove">✕</i>`;
    tag.querySelector('.issue-active-tag-remove').addEventListener('click', (e) => {
      e.stopPropagation();
      sel.delete(val);
      // Also deselect the option chip if it's a regular option
      const optBtn = block.querySelector(`.issue-option[data-opt-id="${val}"]`);
      if (optBtn) optBtn.classList.remove('is-selected');
      _updateCategoryState(block, cat, preview);
    });
    preview.appendChild(tag);
  });
}
