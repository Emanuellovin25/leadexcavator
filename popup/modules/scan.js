/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — popup/modules/scan.js
   Scan Page, cards, basic verification, scan quota
═══════════════════════════════════════════════════════════ */

'use strict';

window.Scan = (() => {
  const FREE_SCAN_MONTH_LIMIT = window.Config?.FREE_SCAN_MONTH_LIMIT ?? 25;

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
  const maxAdditional = _activeScanSettings?.maxAdditional;
  _scanAdditionalPages(maxAdditional != null ? { maxAdditional } : undefined);
});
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
    refreshScanModeUI();
  });
}

/** Render / refresh the scan quota ring on the main screen. */
function _updateScanQuotaBar(used, unlimited) {
  _setMainQuotaRingsVisible(unlimited);

  if (unlimited) {
    _updateScanActionDesc(window.Config.resolveActiveScanMode(true), true);
    window.QuotaUX?.applyLimitUX('scan', false, true);
    return;
  }

  const capped  = Math.min(used, FREE_SCAN_MONTH_LIMIT);
  const limitEl = document.getElementById('scan-limit-total');

  _updateQuotaRing('scan-quota-ring', 'scan-quota-used', 'scan-quota-total', used, FREE_SCAN_MONTH_LIMIT);
  if (limitEl) limitEl.textContent = FREE_SCAN_MONTH_LIMIT;

  window.QuotaUX?.applyLimitUX('scan', capped >= FREE_SCAN_MONTH_LIMIT, false);
  _updateScanActionDesc(window.Config.resolveActiveScanMode(false), false);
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
  window.QuotaUX?.onBlockedAction('scan');
}

/**
 * Lock / unlock Scan Page entry points when monthly quota is exhausted.
 */
function applyScanLimitLockout(lock) {
  _storageGet(window.Subscription.STORAGE_KEYS, data => {
    const unlimited = window.Subscription.computeAccess(data).hasAccess;
    window.QuotaUX?.applyLimitUX('scan', lock, unlimited);
  });
}

// ─── Scan depth mode (current / smart / full) ────────────

function initScanModeSelector() {
  /* Scan depth is automatic per plan — no manual selector. */
}

function refreshScanModeUI() {
  _storageGet(window.Subscription.STORAGE_KEYS, data => {
    const unlimited = window.Subscription.computeAccess(data).hasAccess;
    _updateScanActionDesc(window.Config.resolveActiveScanMode(unlimited), unlimited);
  });
}

function _applyScanModeUI(_mode, _unlimited) {
  /* Hidden — kept for bundle compat. */
}

function _updateScanActionDesc(mode, unlimited) {
  const desc = document.getElementById('scan-action-desc');
  if (!desc) return;
  if (unlimited) {
    desc.textContent = 'Scans every page found on site';
    return;
  }
  const cap = window.Config.SCAN_PAGE_CAPS.smart.free;
  desc.textContent = mode === 'full'
    ? `Full site crawl — up to ${window.Config.SCAN_PAGE_CAPS.full.free} pages on Free`
    : `Smart crawl — up to ${cap} pages on Free`;
}

function initDeepScanToggle() {
  const toggle = document.getElementById('scan-deep-toggle');
  if (!toggle || toggle.dataset.bound) return;
  toggle.dataset.bound = '1';

  const storageKey = window.Config?.DEEP_SCAN_STORAGE_KEY || 'le_deep_scan';

  _storageGet([storageKey], data => {
    toggle.checked = data[storageKey] === true;
  });

  toggle.addEventListener('change', () => {
    _storageSet({ [storageKey]: toggle.checked });
  });
}

function _getDeepScanEnabled() {
  const storageKey = window.Config?.DEEP_SCAN_STORAGE_KEY || 'le_deep_scan';
  return new Promise(resolve => {
    _storageGet([storageKey], data => resolve(data[storageKey] === true));
  });
}

/**
 * Resolve scan mode + page cap for the active user.
 * @returns {Promise<{ mode: string, maxPages: number, maxAdditional: number, skipMultiPage: boolean, unlimited: boolean }>}
 */
function _resolveScanSettings() {
  return new Promise(resolve => {
    _storageGet(window.Subscription.STORAGE_KEYS, data => {
      const unlimited = window.Subscription.computeAccess(data).hasAccess;
      const mode = window.Config.resolveActiveScanMode(unlimited);
      const maxPages = window.Config.getScanPageCap(mode, unlimited);
      const maxAdditional = window.Config.getScanMaxAdditional(mode, unlimited);
      resolve({
        mode,
        maxPages,
        maxAdditional,
        skipMultiPage: mode === 'current' || maxPages <= 1,
        unlimited,
      });
    });
  });
}

/** Current-page mode: merge OCR/PDF enrichment, then finish without multi-page. */
async function _finishCurrentPageScan(tab, hostname) {
  if (_scanAborted) {
    _stopBarAnimation();
    if (_pendingScanResults) {
      _populateResults(_pendingScanResults, tab.url, hostname);
      const totalFound = (_pendingScanResults.emails?.length || 0)
        + (_pendingScanResults.phones?.length || 0);
      _scanTimingLog({
        hostname,
        mode: _activeScanSettings?.mode || 'current',
        pagesScanned: 1,
        contacts: totalFound,
        stopped: true,
      });
      _notifyScanStopped(totalFound, hostname, 1);
    } else {
      _scanTiming = null;
      _scanInProgress = false;
      _setScanStopVisible(false);
    }
    return;
  }

  if (_deepScanEnabled) {
    _syncScanPageProgressUI('Deep scan: images & PDFs…');
    _scanTimingStart('ocr');
    await _asyncScanPromise;
    _scanTimingEnd('ocr');
    if (!_scanAborted) _setScanPageProgressScanned(2);
  }

  if (_scanAborted) {
    _stopBarAnimation();
    if (_pendingScanResults) {
      _populateResults(_pendingScanResults, tab.url, hostname);
      const totalFound = (_pendingScanResults.emails?.length || 0)
        + (_pendingScanResults.phones?.length || 0);
      _scanTimingLog({
        hostname,
        mode: _activeScanSettings?.mode || 'current',
        pagesScanned: 1,
        contacts: totalFound,
        stopped: true,
      });
      _notifyScanStopped(totalFound, hostname, 1);
    } else {
      _scanTiming = null;
      _scanInProgress = false;
      _setScanStopVisible(false);
    }
    return;
  }

  if (_pendingScanResults) {
    _populateResults(_pendingScanResults, tab.url, hostname);
    const totalFound = (_pendingScanResults.emails?.length || 0)
      + (_pendingScanResults.phones?.length || 0);
    _scanTimingLog({
      hostname,
      mode: _activeScanSettings?.mode || 'current',
      pagesScanned: 1,
      contacts: totalFound,
    });
    _notifyScanDone(totalFound, hostname, 1);
  } else {
    _stopBarAnimation();
  }
}

// Rescan button on main screen — triggers manual scan flow
function triggerRescan() {
  const manualBtn = document.getElementById('btn-manual');
  if (manualBtn) manualBtn.click();
}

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

let verificationRunning   = false;

function _verifTagClass(status) {
  const map = {
    valid: 'vt-valid', invalid: 'vt-invalid', bounce: 'vt-bounce',
    basic_valid: 'vt-basic-valid', basic_invalid: 'vt-basic-invalid',
    unknown: 'vt-unknown', unverified: 'vt-unknown',
  };
  return map[(status || '').toLowerCase()] || 'vt-unknown';
}

function _isZeroBounceStatus(status) {
  return window.BasicEmailCheck?.isZeroBounceStatus(status) ||
    ['valid', 'invalid', 'bounce'].includes((status || '').toLowerCase());
}

function _verifIconHtml(status) {
  const s = (status || '').toLowerCase();
  if (s === 'basic_valid' || s === 'valid') {
    return '<svg class="le-email-verif-icon verif-ok" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
  }
  if (s === 'basic_invalid' || s === 'invalid' || s === 'bounce') {
    return '<svg class="le-email-verif-icon verif-bad" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  }
  if (s === 'unknown') {
    return '<svg class="le-email-verif-icon verif-unk" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
  }
  return '';
}

function _verifPendingHtml() {
  return '<span class="spinner-sm le-email-verif-icon verif-pending" aria-hidden="true"></span>';
}

function _findEmailVerifTag(card, email) {
  if (!card) return null;
  if (email) {
    const needle = email.toLowerCase().trim();
    const tags = card.querySelectorAll('.le-email-verif-tag[data-email]');
    for (const tag of tags) {
      if ((tag.dataset.email || '').toLowerCase().trim() === needle) return tag;
    }
  }
  return card.querySelector('.le-email-verif-tag');
}

function _markScanEmailsVerifPending() {
  document.querySelectorAll('#cards-wrap .le-card').forEach(card => {
    const current = (card.dataset.verification || 'unverified').toLowerCase();
    if (_isZeroBounceStatus(current)) return;
    card.querySelectorAll('.le-email-verif-tag').forEach(tag => {
      tag.innerHTML = _verifPendingHtml();
      tag.className = 'le-email-verif-tag';
      tag.title = 'Checking…';
    });
  });
}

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

/** Basic check after scan (free, no credits) — separate from ZeroBounce auto. */
async function _basicAutoCheck() {
  if (!window.BasicEmailCheck) return;

  const emails = collectEmails();
  if (!emails.length) return;
  if (verificationRunning) return;

  _markScanEmailsVerifPending();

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
      applyVerifyResult(card, status, email);
    },
    onComplete(summary) {
      verificationRunning = false;
      document.getElementById('verify-progress-row')?.classList.remove('visible');
      updateSummaryBar(summary);
      _syncActiveHistoryVerification();
    },
  });
}

/**
 * Apply a verification result to a single .le-card.
 * status: basic_valid | basic_invalid | unknown | valid | invalid | bounce
 * ZeroBounce results are never overwritten by basic check.
 */
function applyVerifyResult(card, status, email) {
  if (!card) return;

  const current = (card.dataset.verification || 'unverified').toLowerCase();
  const isBasic = ['basic_valid', 'basic_invalid', 'unknown'].includes(status);
  if (isBasic && window.BasicEmailCheck?.isZeroBounceStatus(current)) return;

  const labelFn = window.BasicEmailCheck?.statusLabel || (s => s);
  const isZb = _isZeroBounceStatus(status);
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
    if (status === 'unverified' || !isZb) {
      headLbl.textContent = '';
      headLbl.className = 'le-card-verif-label';
    } else {
      headLbl.textContent = labelFn(status);
      headLbl.className = 'le-card-verif-label visible ' + _verifTagClass(status);
    }
  }

  const emailTag = _findEmailVerifTag(card, email);
  if (emailTag) {
    if (status === 'unverified') {
      emailTag.innerHTML = '';
      emailTag.className = 'le-email-verif-tag';
      emailTag.title = '';
    } else {
      emailTag.innerHTML = _verifIconHtml(status);
      emailTag.className = 'le-email-verif-tag';
      emailTag.title = labelFn(status);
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

// ═══════════════════════════════════════════════════════════
//  MANUAL SCAN — real extraction via content script
// ═══════════════════════════════════════════════════════════

let _scanAborted = false;
let _scanInProgress = false;

function _setScanStopVisible(visible) {
  const btn = document.getElementById('btn-scan-stop');
  if (btn) btn.style.display = visible ? '' : 'none';
}

/** User clicked Stop — crawl loops observe _scanAborted and finalize with partial results. */
function _stopManualScan() {
  if (!_scanInProgress || _scanAborted) return;
  _scanAborted = true;
  _setScanStopVisible(false);
  _syncScanPageProgressUI('Stopping…');
}

// ── Multi-page scan state ─────────────────────────────────
let _pendingScanResults       = null;
let _pendingScanTab           = null;
let _pendingScanRelevantPages = [];
// Promise for the async OCR+PDF phase on the first page.
// Multi-page fetch starts immediately; OCR merges at end of _scanAdditionalPages.
let _asyncScanPromise         = Promise.resolve();
/** Set at scan start from le_deep_scan — OCR/PDF only when true. */
let _deepScanEnabled          = false;
let _appendMode               = false;
let _totalSitesScanned        = 0;
/** Per-scan session fetch dedup — one network fetch per normalized URL. */
let _scanSessionFetch         = null;
/** Fetch outcome counters for granular scan toasts (6.46). */
let _scanFetchStats           = null;
/** True when content.js snapshot hit SPA hydration cap. */
let _spaHydrating             = false;

function _createScanSessionFetch() {
  const rawFetchFn = (url, opts = {}) => new Promise(resolve =>
    chrome.runtime.sendMessage({
      type: 'FETCH_URL',
      url,
      fetchKind: opts.kind === 'probe' ? 'probe' : 'page',
    }, r => resolve(r || {}))
  );
  _scanSessionFetch = window.LeadExtractor.createDedupFetchFn(rawFetchFn);
  return _scanSessionFetch;
}

async function _scanFetchPage(url, opts) {
  const fetchFn = _scanSessionFetch || _createScanSessionFetch();
  const response = await fetchFn(url, opts);
  if (window.ScanFeedback?.recordScanFetchResult) {
    _scanFetchStats = window.ScanFeedback.recordScanFetchResult(_scanFetchStats, response);
  }
  return response;
}

/** Show chained outcome toasts after scan completes (403, zero contacts, SPA). */
function _displayScanOutcomeToasts(totalFound, pagesScanned, opts = {}) {
  const SF = window.ScanFeedback;
  if (!SF?.buildScanOutcomeToasts) return;
  const toasts = SF.buildScanOutcomeToasts({
    totalFound,
    pagesScanned,
    blockedPages: _scanFetchStats?.blockedPages || 0,
    tabFallbackFailed: _scanFetchStats?.tabFallbackFailed || 0,
    spaHydrating: _spaHydrating,
    stopped: !!opts.stopped,
  });
  toasts.forEach((t, i) => {
    setTimeout(() => {
      if (t.isError) showErrorToast(t.msg);
      else showToast(t.msg);
    }, i * 2800);
  });
}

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
    _scanInProgress = false;
    _setScanStopVisible(false);
    showScreen('screen-main');
  });

  document.getElementById('btn-scan-stop')?.addEventListener('click', _stopManualScan);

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

let _barRaf         = null;
let _sessionCard    = null; // card prepended in current append-mode scan session
let _activeScanCard = null; // live card for current scan (updated after each multi-page batch)
let _activeScanSettings = null; // plan + mode page cap for the in-flight scan session
let _phaseARevealed = false; // cards visible before multi-page crawl finishes

/** Real progress: pages scanned / estimated total (page 1 counts as 1). */
let _scanPageProg = { scanned: 0, total: 1 };

// ── Dev scan timing (Config.DEBUG_SCAN_TIMING) ───────────
const _SCAN_TIMING_PHASES = ['extract', 'sync', 'discovery', 'multipage', 'ocr'];
let _scanTiming = null;

function _scanTimingEnabled() {
  return window.Config?.DEBUG_SCAN_TIMING === true;
}

function _scanTimingReset() {
  if (!_scanTimingEnabled()) {
    _scanTiming = null;
    return;
  }
  _scanTiming = {
    t0: performance.now(),
    active: {},
    phases: Object.fromEntries(_SCAN_TIMING_PHASES.map(p => [p, 0])),
  };
}

function _scanTimingStart(phase) {
  if (!_scanTiming) return;
  _scanTiming.active[phase] = performance.now();
}

function _scanTimingEnd(phase) {
  if (!_scanTiming || _scanTiming.active[phase] == null) return;
  _scanTiming.phases[phase] += performance.now() - _scanTiming.active[phase];
  delete _scanTiming.active[phase];
}

function _scanTimingLog(meta = {}) {
  if (!_scanTiming) return;
  const phases = {};
  for (const p of _SCAN_TIMING_PHASES) {
    phases[p] = Math.round(_scanTiming.phases[p]);
  }
  console.log('[LE Scan timing]', { ...phases, totalMs: Math.round(performance.now() - _scanTiming.t0), ...meta });
  _scanTiming = null;
}

const BAR_FILL_DURATION = 300; // ms: animate bar to 100% on completion

/** Pure pct helper — exported for tests via window.ScanPage.computeProgressPct. */
function _computeScanProgressPct(scanned, total, capAt99 = true) {
  if (!total || total <= 0) return 0;
  const pct = (scanned / total) * 100;
  if (capAt99 && pct >= 100) return 99;
  return Math.min(100, Math.round(pct));
}

function _cancelProgressFill() {
  if (_barRaf) { cancelAnimationFrame(_barRaf); _barRaf = null; }
}

/** Cancel progress animation (scan error / abort). */
function _stopBarAnimation() {
  _cancelProgressFill();
}

function _initScanPageProgress(estimatedTotal = 1) {
  _cancelProgressFill();
  _sessionCard    = null;
  _activeScanCard = null;
  _activeScanSettings = null;
  _scanPageProg = { scanned: 0, total: Math.max(1, estimatedTotal) };
  _syncScanPageProgressUI('Scanning…');
}

function _setScanPageProgressTotal(total) {
  const next = Math.max(1, Math.floor(total));
  if (next > _scanPageProg.total) _scanPageProg.total = next;
}

function _setScanPageProgressScanned(scanned, status) {
  _scanPageProg.scanned = Math.max(0, Math.min(Math.floor(scanned), _scanPageProg.total));
  _syncScanPageProgressUI(status);
}

function _advanceScanPageProgress(delta, status) {
  _setScanPageProgressScanned(_scanPageProg.scanned + delta, status);
}

function _syncScanPageProgressUI(status) {
  const { scanned, total } = _scanPageProg;
  const pct = _computeScanProgressPct(scanned, total, true);
  const label = status
    || (total > 1
      ? `Scanning page ${Math.min(scanned + 1, total)} / ${total}…`
      : 'Scanning…');
  _updateScanProgress(pct, label);
}

/**
 * Reset the scan screen to the "running" state.
 * Shows the progress bar area, hides the done checkmark.
 */
/**
 * Show Phase A sync results immediately; keep compact progress bar for multi-page.
 */
function _revealPhaseACards() {
  const progArea  = document.getElementById('prog-area');
  const cardsWrap = document.getElementById('cards-wrap');
  if (!cardsWrap?.querySelector('.le-card')) return;

  if (progArea) progArea.classList.add('compact');
  cardsWrap.style.display = 'flex';

  cardsWrap.querySelectorAll('.le-card:not(.card-in)').forEach((card, i) => {
    card.style.animationDelay = `${i * 70}ms`;
    card.classList.add('card-in');
  });

  _phaseARevealed = true;
}

function _resetScanProgress() {
  const progArea    = document.getElementById('prog-area');
  const progRunning = document.getElementById('prog-running');
  const progDone    = document.getElementById('prog-done');
  const cardsWrap   = document.getElementById('cards-wrap');

  _phaseARevealed = false;
  _activeScanCard   = null;
  _activeScanSettings = null;

  // Restore full-height prog-area; hide cards unless append keeps prior results
  if (progArea) {
    progArea.style.display = '';
    progArea.style.opacity = '1';
    progArea.classList.remove('compact');
  }
  if (cardsWrap && !_appendMode) cardsWrap.style.display = 'none';
  if (progRunning) progRunning.style.display = '';
  if (progDone)    progDone.style.display    = 'none';

  _setScanStopVisible(false);
  const doneTitle = document.getElementById('prog-done-title');
  if (doneTitle) doneTitle.textContent = 'Scan complete';

  _initScanPageProgress(1);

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
 * Scan finished — snap totals, animate bar to 100%, then show checkmark.
 * @param {number} totalFound
 * @param {string} hostname
 * @param {number} pagesScanned  total pages scanned (1 = single page)
 */
function _notifyScanDone(totalFound, hostname, pagesScanned = 1, opts = {}) {
  _scanInProgress = false;
  _setScanStopVisible(false);
  _setScanPageProgressTotal(pagesScanned);
  _setScanPageProgressScanned(pagesScanned);
  _fillProgressToComplete(() => _doShowDone(totalFound, hostname, pagesScanned, opts));
}

function _notifyScanStopped(totalFound, hostname, pagesScanned = 1) {
  _notifyScanDone(totalFound, hostname, pagesScanned, { stopped: true });
}

/** Animate bar from current % → 100%, then invoke callback. */
function _fillProgressToComplete(onComplete) {
  _cancelProgressFill();

  const bar      = document.getElementById('prog-bar');
  const pctNum   = document.getElementById('prog-pct-num');
  const startPct = parseFloat(bar?.style.width) || 0;
  if (startPct >= 100) {
    _updateScanProgress(100, 'Done');
    onComplete();
    return;
  }

  const fillStart = performance.now();
  function _fillTick() {
    const t   = Math.min((performance.now() - fillStart) / BAR_FILL_DURATION, 1);
    const pct = startPct + (100 - startPct) * t;
    if (bar)    bar.style.width    = `${pct}%`;
    if (pctNum) pctNum.textContent = `${Math.round(pct)}%`;
    if (t < 1) {
      _barRaf = requestAnimationFrame(_fillTick);
    } else {
      _barRaf = null;
      _updateScanProgress(100, 'Done');
      onComplete();
    }
  }
  _barRaf = requestAnimationFrame(_fillTick);
}

/**
 * Transition to the "done" state: animate checkmark, then hide progress strip.
 * Phase A may have already revealed cards via _revealPhaseACards().
 * @param {number} totalFound
 * @param {string} hostname
 * @param {number} pagesScanned  total pages scanned (1 = single page)
 */
function _doShowDone(totalFound, hostname, pagesScanned = 1, opts = {}) {
  const progRunning = document.getElementById('prog-running');
  const progDone    = document.getElementById('prog-done');
  const doneText    = document.getElementById('done-text');
  const doneTitle   = document.getElementById('prog-done-title');
  const isAppend    = _appendMode;
  const stopped     = !!opts.stopped;

  // Switch progress bar → checkmark panel
  if (progRunning) progRunning.style.display = 'none';
  if (progDone)    progDone.style.display    = '';

  if (doneTitle) doneTitle.textContent = stopped ? 'Scan stopped' : 'Scan complete';

  // Subtitle: "hostname" or "hostname · N pages"
  if (doneText) {
    if (stopped) {
      doneText.textContent = pagesScanned > 1
        ? `${hostname} · ${pagesScanned} pages (partial)`
        : `${hostname} (partial)`;
    } else {
      doneText.textContent = pagesScanned > 1
        ? `${hostname} · ${pagesScanned} pages`
        : hostname;
    }
  }

  // Double-rAF: element must be visible + laid out before stroke transition fires
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const ring = document.getElementById('ck-ring');
    const mark = document.getElementById('ck-mark');
    if (ring) ring.classList.add('drawn');
    if (mark) mark.classList.add('drawn');
  }));

  // After checkmark finishes (~1.2s): fade out prog-area; cards may already be visible
  setTimeout(() => {
    const progArea  = document.getElementById('prog-area');
    const cardsWrap = document.getElementById('cards-wrap');

    // Fade out progress area
    if (progArea) {
      progArea.style.opacity = '0';
      setTimeout(() => { progArea.style.display = 'none'; }, 260);
    }

    // Reveal or refresh cards — animate only cards not yet shown
    if (cardsWrap) {
      if (!_phaseARevealed) {
        cardsWrap.style.display = 'flex';
        cardsWrap.scrollTop = 0;
      }
      const newCards = cardsWrap.querySelectorAll('.le-card:not(.card-in)');
      newCards.forEach((card, i) => {
        card.style.animationDelay = `${i * 70}ms`;
        card.classList.add('card-in');
      });
    }
    _phaseARevealed = false;

    // Auto basic email check după scanare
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

    _displayScanOutcomeToasts(totalFound, pagesScanned, { stopped });

    // Save this scan session to local history (including zero-contact scans)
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


// ─── Content-script inline extract (Faza 6.50) ─────────────

const _CONTENT_EXTRACTOR_FILES = ['utils/lpn.js', 'utils/extractor.js'];

async function _loadScanBlacklist() {
  let blacklist = window.DEFAULT_BLACKLIST_DOMAINS || [];
  try {
    const stored = await new Promise(r => chrome.storage.local.get(['le_blacklist'], r));
    if (stored.le_blacklist?.length) blacklist = stored.le_blacklist;
  } catch (_) {}
  return blacklist;
}

async function _ensureExtractorInTab(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: _CONTENT_EXTRACTOR_FILES,
    });
    return true;
  } catch (_) {
    return false;
  }
}

function _inlinePayloadToResults(inlineData) {
  return {
    emails: inlineData.emails || [],
    phones: inlineData.phones || [],
    faxes: inlineData.faxes || [],
    socialLinks: inlineData.socialLinks || [],
    businessName: inlineData.businessName || '',
    address: inlineData.address || '',
    counts: inlineData.counts || {},
  };
}

function _seedExtractorFromResults(extractor, results) {
  if (!extractor || !results) return;
  (results.emails || []).forEach(e => extractor._addEmail(e.email, e.source));
  (results.phones || []).forEach(p => extractor._addPhone(p.phone));
  if (results.businessName) extractor._businessName = results.businessName;
  if (results.address) extractor._address = results.address;
  (results.socialLinks || []).forEach(sl => {
    const key = window.LeadExtractor?.socialLinkStorageKey(sl) || sl.platform;
    if (key) extractor._socialLinks.set(key, sl);
  });
}

async function _fetchTabPageHtml(tabId) {
  try {
    return await chrome.tabs.sendMessage(tabId, { type: 'EXTRACT_PAGE' });
  } catch (_) {
    return null;
  }
}

function _scheduleDeferredHtmlDetectors(tab, htmlPromise) {
  void htmlPromise.then(pageData => {
    if (_scanAborted || !pageData?.ok || !pageData.html) return;
    const doc = new DOMParser().parseFromString(pageData.html, 'text/html');
    void _runScanQualityDetectorsAsync(doc, tab.url).then(() => {
      if (_scanAborted) return;
      window._outreachDetectorResults = _pendingDetResults;
      _patchActiveScanCardQuality();
      _syncSessionStatsFromPendingScore();
    });
  });
}

// ─── Main scan function ───────────────────────────────────

// ─── Unified Smart Scan ──────────────────────────────────
//
// Combines "Scan Page" + "Scan Full Site" into one flow:
//   1. Scans current page immediately (instant results)
//   2. detectRelevantPages from DOM → multi-page fetch starts at once
//   3. discoverAllPages runs in parallel; new URLs append to the live queue
//   4. Scans additional pages in parallel batches (CONCURRENCY = 8)
//
async function _startManualScan() {
  _scanAborted = false;
  _scanInProgress = true;
  _scanTimingReset();
  _setScanStopVisible(true);
  _scanSessionFetch = null;
  _createScanSessionFetch();
  _scanFetchStats = window.ScanFeedback?.createEmptyScanFetchStats?.()
    || { fetchedOk: 0, blockedPages: 0, tabFallbackFailed: 0, failedOther: 0 };
  _spaHydrating = false;

  document.getElementById('scan-empty')?.classList.remove('visible');
  document.getElementById('multipage-prompt')?.classList.remove('visible');

  _initScanPageProgress(1);

  // ── Step 1: get active tab ────────────────────────────────
  let tab;
  try { [tab] = await chrome.tabs.query({ active: true, currentWindow: true }); } catch (_) {}
  if (!tab?.id) {
    _stopBarAnimation();
    _scanInProgress = false;
    _setScanStopVisible(false);
    showErrorToast('Cannot access current tab');
    return;
  }

  const hostname    = _hostnameFromUrl(tab.url || '');
  const topbarTitle = document.getElementById('scan-topbar-title');
  if (topbarTitle) topbarTitle.textContent = hostname || 'Scanning…';

  // ── Step 2: inject content script ────────────────────────
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'PING' });
  } catch (_) {
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content/content.js'] });
    } catch (err) {
      _stopBarAnimation();
      _scanInProgress = false;
      _setScanStopVisible(false);
      showErrorToast('Cannot scan this page (Chrome blocked injection on this URL)');
      return;
    }
  }

  const blacklist = await _loadScanBlacklist();
  const useInline = window.Config?.SCAN_INLINE_EXTRACT !== false;

  // ── Step 3: Phase A — inline fast path or full HTML extract ──
  let pageData = null;
  let usedInline = false;
  let results;
  let deferredHtmlPromise = null;
  let pageDoc = null;
  let phaseAExtractor = null;

  if (useInline && await _ensureExtractorInTab(tab.id)) {
    _scanTimingStart('extract');
    let inlineData;
    try {
      inlineData = await chrome.tabs.sendMessage(tab.id, {
        type: 'EXTRACT_INLINE',
        sourceUrl: tab.url,
        blacklist,
      });
    } catch (_) {}
    _scanTimingEnd('extract');

    if (inlineData?.ok && inlineData.inline) {
      usedInline = true;
      pageData = { spaHydrating: inlineData.spaHydrating };
      _spaHydrating = !!inlineData.spaHydrating;
      _scanTimingStart('sync');
      results = _inlinePayloadToResults(inlineData);
      _scanTimingEnd('sync');
      _pendingScanRelevantPages = (inlineData.relevantPages || [])
        .slice(0, (await _resolveScanSettings()).maxAdditional);
      deferredHtmlPromise = _fetchTabPageHtml(tab.id);
    }
  }

  if (!usedInline) {
    _scanTimingStart('extract');
    try { pageData = await chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_PAGE' }); }
    catch (err) {
      _scanTimingEnd('extract');
      _stopBarAnimation();
      _scanInProgress = false;
      _setScanStopVisible(false);
      showErrorToast('Could not read page content — reload the tab and try again');
      return;
    }
    _scanTimingEnd('extract');
    if (!pageData?.ok || !pageData.html) {
      _stopBarAnimation();
      _scanInProgress = false;
      _setScanStopVisible(false);
      showErrorToast('Page returned no content — try reloading the tab');
      return;
    }

    _spaHydrating = !!pageData.spaHydrating;

    pageDoc = new DOMParser().parseFromString(pageData.html, 'text/html');
    phaseAExtractor = new window.LeadExtractor({ sourceUrl: tab.url, blacklist });

    _scanTimingStart('sync');
    phaseAExtractor.scanPage(pageDoc, pageData.html);
    results = phaseAExtractor.getResults();
    _scanTimingEnd('sync');
  }

  _pendingTechStack  = [];
  _pendingDetResults = [];
  _pendingLeadScore  = null;
  _pendingAddress    = results.address || '';
  window._outreachDetectorResults = [];
  window._outreachDetectorsReady = false;

  if (_scanAborted) {
    _stopBarAnimation();
    _scanInProgress = false;
    _setScanStopVisible(false);
    return;
  }

  _populateResults(results, tab.url, hostname);
  _revealPhaseACards();

  // ── Tech stack + lead score (deferred — card visible first, 6.16) ──
  if (usedInline) {
    _scheduleDeferredHtmlDetectors(tab, deferredHtmlPromise);
  } else {
    void _runScanQualityDetectorsAsync(pageDoc, tab.url).then(() => {
      if (_scanAborted) return;
      window._outreachDetectorResults = _pendingDetResults;
      _patchActiveScanCardQuality();
      _syncSessionStatsFromPendingScore();
    });
  }

  _pendingScanResults = results;
  _pendingScanTab     = tab;

  // ── Phase B: async enrichment (PDF + OCR) — only when deep scan ON ──
  _deepScanEnabled = await _getDeepScanEnabled();
  if (_deepScanEnabled) {
    if (usedInline) {
      _asyncScanPromise = (deferredHtmlPromise || _fetchTabPageHtml(tab.id))
        .then(async (pd) => {
          if (!pd?.ok || !pd.html || _scanAborted) return;
          const doc = new DOMParser().parseFromString(pd.html, 'text/html');
          const extractor = new window.LeadExtractor({ sourceUrl: tab.url, blacklist });
          _seedExtractorFromResults(extractor, results);
          const enriched = await extractor.scanPageAsync(doc);
          if (!_scanAborted) _pendingScanResults = enriched;
        })
        .catch(() => {});
    } else if (phaseAExtractor && pageDoc) {
      _asyncScanPromise = phaseAExtractor.scanPageAsync(pageDoc).then(enriched => {
        if (!_scanAborted) _pendingScanResults = enriched;
      }).catch(() => {});
    } else {
      _asyncScanPromise = Promise.resolve();
    }
  } else {
    _asyncScanPromise = Promise.resolve();
  }

  const scanSettings = await _resolveScanSettings();
  _activeScanSettings = scanSettings;

  _setScanPageProgressScanned(1);

  if (scanSettings.skipMultiPage) {
    _setScanPageProgressTotal(_deepScanEnabled ? 2 : 1);
    _finishCurrentPageScan(tab, hostname);
    return;
  }

  // ── Step 5: instant DOM pages + full discovery in parallel ──
  const normalizeUrl = window.LeadExtractor.normalizeFetchUrl;
  const fetchFn      = _scanSessionFetch;

  let relevantPages;
  if (usedInline) {
    relevantPages = [..._pendingScanRelevantPages];
  } else {
    relevantPages = window.LeadExtractor
      .detectRelevantPages(pageDoc, tab.url)
      .slice(0, scanSettings.maxAdditional);
    _pendingScanRelevantPages = [...relevantPages];
  }

  const seenUrls = new Set([
    normalizeUrl(tab.url),
    ...relevantPages.map(normalizeUrl),
  ]);

  const initialAdditional = Math.min(relevantPages.length, scanSettings.maxAdditional);
  _setScanPageProgressTotal(1 + Math.max(initialAdditional, 1));
  _syncScanPageProgressUI(relevantPages.length
    ? `Scanning ${relevantPages.length} contact page${relevantPages.length !== 1 ? 's' : ''}…`
    : 'Discovering pages…');

  const discoveryMax = Math.max(0, scanSettings.maxAdditional - relevantPages.length);
  let discoveryPromise;
  if (discoveryMax > 0) {
    _scanTimingStart('discovery');
    const startDiscovery = (homeHtml) => window.LeadExtractor.discoverAllPages(
      tab.url,
      fetchFn,
      discoveryMax,
      { homeHtml: homeHtml || undefined, relevantPages },
    )
      .then(fullSitePages => {
        _scanTimingEnd('discovery');
        return fullSitePages.filter(u => !seenUrls.has(u));
      })
      .catch(() => {
        _scanTimingEnd('discovery');
        return [];
      });

    if (usedInline) {
      discoveryPromise = (deferredHtmlPromise || Promise.resolve(null))
        .then(pd => startDiscovery(pd?.html));
    } else {
      discoveryPromise = startDiscovery(pageData.html);
    }
  } else {
    discoveryPromise = Promise.resolve([]);
  }

  // ── Step 6: multi-page fetch starts immediately (6.3) ────
  void _scanAdditionalPages({ discoveryPromise, seenUrls, maxAdditional: scanSettings.maxAdditional })
    .catch(() => {
      if (_scanAborted || !_pendingScanResults || !_pendingScanTab) return;
      const h = _hostnameFromUrl(_pendingScanTab.url || '');
      const total = (_pendingScanResults.emails?.length || 0) + (_pendingScanResults.phones?.length || 0);
      _notifyScanDone(total, h, 1);
    });

}


// ─── Populate results (live cards) ───────────────────────

/** Build card payload from extractor results + current scan enrichment state. */
function _scanResultsToCardData(results, sourceUrl, hostname, contactPagesOverride) {
  const businessName = results.businessName || hostname || '';
  const scanHostname   = _hostnameFromUrl(sourceUrl);
  const prevScanEntry  = _scanHistoryHosts.get(scanHostname);
  const isRescan       = !!prevScanEntry;
  const rescanDaysAgo  = isRescan
    ? Math.max(0, Math.round((Date.now() - new Date(prevScanEntry).getTime()) / 86400000))
    : 0;
  const nameToCheck    = (businessName + ' ' + scanHostname).toLowerCase();
  const icpMatch       = _icpKeywords.length > 0 &&
    _icpKeywords.some(kw => kw && nameToCheck.includes(kw.toLowerCase()));

  let contactPages = contactPagesOverride;
  if (contactPages == null) {
    const tabHost = _pendingScanTab ? _hostnameFromUrl(_pendingScanTab.url || '') : '';
    contactPages = (tabHost === scanHostname && _pendingScanRelevantPages.length)
      ? [..._pendingScanRelevantPages]
      : [];
  }

  return {
    emails: results.emails.map(e => ({
      email:       e.email,
      personName:  e.personName  || '',
      personTitle: e.personTitle || '',
    })),
    phones:        results.phones.map(p => p.phone),
    socialLinks:   _dedupSocialLinks(results.socialLinks),
    businessName,
    sourceUrl,
    sourceType:    'Website',
    dateExtracted: new Date().toISOString(),
    leadScore:     _pendingLeadScore,
    techStack:     _pendingTechStack,
    address:       _pendingAddress || results.address || '',
    isRescan,
    rescanDaysAgo,
    icpMatch,
    contactPages,
  };
}

/** Preserve expand / selection / feedback / verification while replacing card DOM. */
function _captureScanCardUiState(card) {
  if (!card) return null;
  const fbRow = card.querySelector('.le-feedback-row');
  const indicator = fbRow?.querySelector('.fb-indicator');
  return {
    expanded:        card.classList.contains('expanded'),
    checked:         card.classList.contains('is-checked'),
    feedback:        card.dataset.feedback || '',
    feedbackColor:   indicator?.style.background || '',
    feedbackTitle:   indicator?.title || '',
    verification:    card.dataset.verification || 'unverified',
  };
}

function _restoreScanCardUiState(card, state) {
  if (!state || !card) return;
  if (state.expanded) card.classList.add('expanded');
  if (state.checked) {
    card.classList.add('is-checked');
    card.querySelector('.le-card-chk')?.classList.add('on');
  }
  if (state.feedback) {
    card.dataset.feedback = state.feedback;
    const btn = card.querySelector('.row-feedback');
    const wrap = btn?.closest('.le-feedback-row');
    if (wrap && btn) {
      let indicator = wrap.querySelector('.fb-indicator');
      if (!indicator) {
        indicator = document.createElement('span');
        indicator.className = 'fb-indicator';
        wrap.insertBefore(indicator, btn);
      }
      if (state.feedbackColor) indicator.style.background = state.feedbackColor;
      if (state.feedbackTitle) indicator.title = state.feedbackTitle;
      btn.classList.add('has-feedback');
    }
  }
  if (state.verification && state.verification !== 'unverified') {
    applyVerifyResult(card, state.verification);
  }
}

function _syncScanResultsMeta(results, sourceUrl, hostname) {
  const businessName = results.businessName || hostname || '';
  window._lastScanBusinessName = businessName;
  try { window._lastScanSiteUrl = new URL(sourceUrl).hostname.replace(/^www\./, ''); }
  catch (_) { window._lastScanSiteUrl = hostname || ''; }
  _lastScanResults = { results, sourceUrl, hostname };
  if (results.address && !_pendingAddress) _pendingAddress = results.address;
}

function _updateScanTopbarAndExportNote(hostname) {
  const wrap = document.getElementById('cards-wrap');
  const topbarTitle = document.getElementById('scan-topbar-title');
  if (topbarTitle && wrap) {
    const cardCount = wrap.querySelectorAll('.le-card').length;
    topbarTitle.textContent = cardCount > 1
      ? `Results · ${cardCount} sites`
      : hostname || 'Results';
  }
  const countNote = document.getElementById('modal-count-note') || document.querySelector('.modal-count-note');
  if (countNote) {
    const { emailContacts, phoneContacts } = _collectContactsFromDOM();
    countNote.textContent = `${emailContacts.length} email${emailContacts.length !== 1 ? 's' : ''}, ${phoneContacts.length} phone${phoneContacts.length !== 1 ? 's' : ''} ready to export`;
  }
  window.ExportUI.updateSelCount();
}

/**
 * Refresh the active scan card with merged results (live multi-page updates).
 * Replaces card in place when possible; preserves UI state like bulk CSV cards.
 */
function _updateScanCardIncremental(results, sourceUrl, hostname, contactPagesOverride) {
  const wrap = document.getElementById('cards-wrap');
  if (!wrap) return;

  const emails = results.emails || [];
  const phones = results.phones || [];
  if (emails.length === 0 && phones.length === 0) return;

  _syncScanResultsMeta(results, sourceUrl, hostname);

  const cardData = _scanResultsToCardData(results, sourceUrl, hostname, contactPagesOverride);
  let existing   = _activeScanCard;
  if (existing && !wrap.contains(existing)) existing = null;
  if (!existing && _appendMode && _sessionCard && wrap.contains(_sessionCard)) {
    existing = _sessionCard;
  } else if (!existing && !_appendMode) {
    const cards = wrap.querySelectorAll('.le-card');
    existing = cards.length ? cards[cards.length - 1] : null;
  }

  const uiState = _captureScanCardUiState(existing);
  const newCard = _buildContactCard(cardData);
  const dot = newCard.querySelector('.le-card-status');
  if (dot) { dot.classList.replace('s-grey', 's-valid'); dot.title = 'Contacts found'; }

  if (existing) {
    if (existing.classList.contains('card-in')) newCard.classList.add('card-in');
    _restoreScanCardUiState(newCard, uiState);
    existing.replaceWith(newCard);
  } else if (_appendMode) {
    wrap.prepend(newCard);
    if (_phaseARevealed) newCard.classList.add('card-in');
  } else {
    wrap.appendChild(newCard);
    if (_phaseARevealed) newCard.classList.add('card-in');
  }

  bindFeedbackRow(newCard);
  _activeScanCard = newCard;
  _sessionCard    = _appendMode ? newCard : _sessionCard;

  if (_phaseARevealed) wrap.style.display = 'flex';
  _updateScanTopbarAndExportNote(hostname);
}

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
    wrap.querySelectorAll('.le-card').forEach(c => c.remove());
    _activeScanCard = null;
  }

  _syncScanResultsMeta(results, sourceUrl, hostname);

  const emails = results.emails || [];
  const phones = results.phones || [];
  if (emails.length === 0 && phones.length === 0) return;

  _updateScanCardIncremental(results, sourceUrl, hostname);
}


// ─── Score color helper ───────────────────────────────────
function _scoreColor(n) {
  if (n >= 70) return 'good';
  if (n >= 40) return 'warn';
  return 'bad';
}

/**
 * Collect normalized page signals for Outreach ComplimentBuilder.
 * @param {Document} doc
 * @returns {object|null}
 */
function _collectOutreachPageData(doc) {
  if (!doc?.body) return null;
  try {
    const bodyText = (doc.body.textContent || '').toLowerCase();
    const textKeywords = bodyText.split(/\W+/).filter(w => w.length > 2).slice(0, 2000);
    const viewport = doc.querySelector('meta[name="viewport"]');
    const hero = doc.querySelector('header, [class*="hero" i], main > div:first-child, section:first-of-type');
    const heroHasHeadingAndCta = !!(hero && hero.querySelector('h1, h2') && hero.querySelector('a[href], button'));
    const navLinks = doc.querySelectorAll('nav a, header nav a, header a');
    const ctaButtons = doc.querySelectorAll('a.btn, button, a[class*="cta" i], a[href*="contact" i]');
    const sections = doc.querySelectorAll('section, [class*="section" i]');
    const heroImgs = hero ? hero.querySelectorAll('img') : [];
    const styles = [...doc.querySelectorAll('link[rel="stylesheet"], style')];
    const hasCustomFont = styles.some(s => (s.href || s.textContent || '').match(/fonts\.(google|googleapis)|typekit|font-face/i));
    const headings = doc.querySelectorAll('h1, h2, h3, h4');
    const headingLevels = new Set([...headings].map(h => h.tagName)).size;
    const socialLinks = doc.querySelectorAll('a[href*="facebook"], a[href*="instagram"], a[href*="linkedin"], a[href*="twitter"], a[href*="x.com"]');
    const hasLogo = !!(doc.querySelector('img[alt*="logo" i], .logo, [class*="logo" i] img, header img'));
    const ldJson = doc.querySelector('script[type="application/ld+json"]');
    const hasSchemaReview = !!(ldJson?.textContent?.includes('Review'));
    const headerEl = doc.querySelector('header');
    const phoneInHeader = !!(headerEl?.textContent?.match(/\(\d{3}\)|\d{3}[-.\s]\d{3}/));
    const emailInHeader = !!doc.querySelector('header a[href^="mailto:"]');

    return {
      hasViewportMeta: !!viewport,
      hasCustomFont,
      headingLevels,
      navLinkCount: navLinks.length,
      sectionCount: sections.length,
      heroHasHeadingAndCta,
      ctaButtonCount: ctaButtons.length,
      heroImageCount: heroImgs.length,
      distinctAccentColors: 0,
      hasLogo,
      textKeywords,
      hasSchemaReview,
      socialLinkCount: socialLinks.length,
      bookingProvider: bodyText.includes('calendly') ? 'calendly' : (bodyText.includes('acuity') ? 'acuity' : null),
      phoneVisibleInHeader: phoneInHeader,
      emailVisibleInHeader: emailInHeader,
      hasPricing: bodyText.includes('pricing') || !!doc.querySelector('[class*="pricing" i]'),
      hasServicesSection: bodyText.includes('services') || !!doc.querySelector('[class*="service" i]'),
    };
  } catch (_) {
    return null;
  }
}

function _syncOutreachScanContext(doc) {
  window._outreachPageData = _collectOutreachPageData(doc);
  const CB = window.Outreach?.ComplimentBuilder;
  window._outreachPageSignals = CB?.detectSignals
    ? CB.detectSignals(window._outreachPageData)
    : [];
  window._outreachDetectorsReady = true;
}

/**
 * Run TechStack + DetectorEngine after Phase A paint (non-blocking).
 * @param {Document} doc  Parsed page document
 * @param {string} url  Page URL for detector context
 */
function _runScanQualityDetectorsAsync(doc, url) {
  return new Promise(resolve => {
    const run = () => {
      try {
        _pendingTechStack  = window.TechStackDetector?.detect(doc) || [];
        _pendingDetResults = window.DetectorEngine?.run(doc, { url }) || [];
        const scoreSum     = window.DetectorEngine?.scoreSummary(_pendingDetResults) || { score: 0 };
        _pendingLeadScore  = _pendingDetResults.length ? scoreSum.score : null;
        _syncOutreachScanContext(doc);
      } catch (_) {
        _pendingTechStack  = [];
        _pendingDetResults = [];
        _pendingLeadScore  = null;
        window._outreachPageData = null;
        window._outreachPageSignals = [];
        window._outreachDetectorsReady = true;
      }
      resolve();
    };
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(run, { timeout: 2000 });
    } else {
      setTimeout(run, 0);
    }
  });
}

/** Patch lead score badge + tech stack row on the active scan card. */
function _patchActiveScanCardQuality() {
  const card = _activeScanCard;
  if (!card?.isConnected) return;

  const head = card.querySelector('.le-card-head');
  if (head && _pendingLeadScore != null) {
    let badge = head.querySelector('.le-score-badge');
    const cls = `le-score-badge sc-${_scoreColor(_pendingLeadScore)}`;
    const title = `Website health score: ${_pendingLeadScore}/100`;
    if (!badge) {
      badge = document.createElement('span');
      badge.className = cls;
      badge.title = title;
      badge.textContent = String(_pendingLeadScore);
      const status = head.querySelector('.le-card-status');
      if (status) head.insertBefore(badge, status);
      else head.appendChild(badge);
    } else {
      badge.className = cls;
      badge.title = title;
      badge.textContent = String(_pendingLeadScore);
    }
  }

  if (_pendingTechStack?.length > 0) {
    const inner = card.querySelector('.le-card-inner');
    if (inner) {
      const chips = _pendingTechStack
        .map(t => `<span class="le-stack-chip" title="${t.full}">${t.full}</span>`)
        .join('');
      let row = inner.querySelector('.le-techstack-row');
      if (!row) {
        row = document.createElement('div');
        row.className = 'le-techstack-row';
        const anchor = inner.querySelector('.le-copy-profile-row')
          || inner.querySelector('.le-feedback-row');
        if (anchor) inner.insertBefore(row, anchor);
        else inner.appendChild(row);
      }
      row.innerHTML = chips;
    }
  }
}

function _syncSessionStatsFromPendingScore() {
  if (_pendingLeadScore == null) return;
  if (!_appendMode) _ss_scores = [_pendingLeadScore];
  else if (!_ss_scores.includes(_pendingLeadScore)) _ss_scores.push(_pendingLeadScore);
  _updateSessionStats();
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
  if (card.contactPages?.length) {
    el.dataset.contactPages = JSON.stringify(card.contactPages);
  }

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
    const verifTagHtml = `<span class="le-email-verif-tag" data-email="${_escHtml(e.email)}" title="Verification status"></span>`;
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

  const contactRescanHtml = card.sourceUrl ? `
    <div class="le-contact-rescan-row">
      <button type="button" class="le-contact-rescan-btn" title="Re-fetch contact/about pages only — no full site crawl">
        Scan contact page only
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
        ${contactRescanHtml}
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

  el.querySelector('.le-contact-rescan-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    if (context === 'csv' && window.CsvBulk?.scanContactPagesOnly) {
      void window.CsvBulk.scanContactPagesOnly(el);
    } else {
      void _scanContactPagesOnly(el);
    }
  });

  return el;
}

function _parseCardContactPages(card) {
  try {
    const raw = card?.dataset?.contactPages;
    return raw ? JSON.parse(raw) : [];
  } catch (_) {
    return [];
  }
}

function _seedExtractorFromCard(merged, card) {
  (card.dataset.emails || '').split(',').forEach(raw => {
    const e = raw.trim();
    if (e) merged._addEmail(e, 'card');
  });
  (card.dataset.phones || '').split(',').forEach(raw => {
    const p = raw.trim();
    if (p) merged._addPhone(p);
  });
  if (card.dataset.businessName) merged._businessName = card.dataset.businessName;
  try {
    const social = JSON.parse(card.dataset.socialLinks || '[]');
    (social || []).forEach(sl => {
      const key = window.LeadExtractor?.socialLinkStorageKey(sl) || sl.platform;
      if (key) merged._socialLinks.set(key, sl);
    });
  } catch (_) {}
}

/** Probe fallback /contact paths; skip URLs that 404 or time out. */
async function _fetchReachableContactUrls(urls, sourceUrl) {
  const SCU = window.ScanContactUrls;
  if (!SCU) return urls;
  const fallbackSet = new Set(
    SCU.contactFallbackUrls(sourceUrl).map(u => window.LeadExtractor.normalizeFetchUrl(u)),
  );
  const out = [];
  for (const pageUrl of urls) {
    const key = window.LeadExtractor.normalizeFetchUrl(pageUrl);
    const isFallback = fallbackSet.has(key);
    const response = await _scanFetchPage(pageUrl, isFallback ? { kind: 'probe' } : {});
    if (response?.ok && response.html) out.push(pageUrl);
  }
  return out;
}

/**
 * Re-scan nav-detected contact pages only (no discoverAllPages / L2 / quota).
 */
async function _scanContactPagesOnly(card) {
  if (_scanInProgress) {
    showToast('Wait for the current scan to finish');
    return;
  }
  const sourceUrl = card.dataset.sourceUrl;
  if (!sourceUrl) {
    showErrorToast('No site URL on this card');
    return;
  }

  const SCU = window.ScanContactUrls;
  if (!SCU) {
    showErrorToast('Contact rescan unavailable');
    return;
  }

  let contactUrls = SCU.resolveContactPageUrls(
    sourceUrl,
    _parseCardContactPages(card),
    _pendingScanRelevantPages,
  );
  if (!contactUrls.length) {
    showErrorToast('No contact page found — run a full scan first');
    return;
  }

  _scanAborted = false;
  _scanInProgress = true;
  _setScanStopVisible(true);
  _createScanSessionFetch();
  _scanFetchStats = window.ScanFeedback?.createEmptyScanFetchStats?.()
    || { fetchedOk: 0, blockedPages: 0, tabFallbackFailed: 0, failedOther: 0 };
  _activeScanCard = card;

  const hostname = _hostnameFromUrl(sourceUrl);
  const progArea = document.getElementById('prog-area');
  const progRunning = document.getElementById('prog-running');
  const progDone = document.getElementById('prog-done');
  if (progArea) {
    progArea.style.display = '';
    progArea.style.opacity = '1';
    progArea.classList.add('compact');
  }
  if (progRunning) progRunning.style.display = '';
  if (progDone) progDone.style.display = 'none';
  card.classList.add('le-card-scanning');

  contactUrls = await _fetchReachableContactUrls(contactUrls, sourceUrl);
  if (!contactUrls.length) {
    card.classList.remove('le-card-scanning');
    _scanInProgress = false;
    _setScanStopVisible(false);
    showErrorToast('Contact page not reachable — try a full scan');
    return;
  }

  card.dataset.contactPages = JSON.stringify(contactUrls);
  _initScanPageProgress(contactUrls.length);
  _syncScanPageProgressUI('Contact pages…');

  let blacklist = window.DEFAULT_BLACKLIST_DOMAINS || [];
  try {
    const stored = await new Promise(r => chrome.storage.local.get(['le_blacklist'], r));
    if (stored.le_blacklist?.length) blacklist = stored.le_blacklist;
  } catch (_) {}

  const merged = new window.LeadExtractor({ sourceUrl, blacklist });
  _seedExtractorFromCard(merged, card);

  let done = 0;
  for (const pageUrl of contactUrls) {
    if (_scanAborted) break;
    try {
      const response = await _scanFetchPage(pageUrl);
      if (response?.html) {
        const parser = new DOMParser();
        const pageDoc = parser.parseFromString(response.html, 'text/html');
        merged.scanAdditionalPage(pageDoc, pageUrl, response.html);
      }
    } catch (_) {}
    done++;
    _setScanPageProgressScanned(done, `Contact pages ${done}/${contactUrls.length}…`);
    if (!_scanAborted) {
      _updateScanCardIncremental(merged.getResults(), sourceUrl, hostname, contactUrls);
    }
  }

  card.classList.remove('le-card-scanning');
  const mergedResults = merged.getResults();
  const totalFound = mergedResults.emails.length + mergedResults.phones.length;

  if (!_scanAborted && totalFound > 0) {
    _updateScanCardIncremental(mergedResults, sourceUrl, hostname, contactUrls);
  }

  _scanInProgress = false;
  _setScanStopVisible(false);
  _setScanPageProgressTotal(done);
  _setScanPageProgressScanned(done);

  const finish = () => {
    if (progArea) {
      progArea.style.opacity = '0';
      setTimeout(() => {
        progArea.style.display = 'none';
        progArea.style.opacity = '1';
      }, 260);
    }
    if (_scanAborted) {
      showToast('Contact scan stopped');
    } else {
      showToast(`Contact pages updated — ${totalFound} contact${totalFound !== 1 ? 's' : ''}`);
    }
  };

  if (done > 0) {
    _fillProgressToComplete(finish);
  } else {
    finish();
  }
}


// ─── Multi-page scan engine ───────────────────────────────

/**
 * Fetches URLs via the background service worker, extracts contacts, merges, done.
 * @param {{ discoveryPromise?: Promise<string[]>, seenUrls?: Set<string>, maxAdditional?: number }} [opts]
 *   discoveryPromise — full-site discovery; new URLs append to the live queue.
 *   maxAdditional — cap on extra pages beyond the active tab (plan + scan mode).
 */
async function _scanAdditionalPages(opts) {
  if (!_pendingScanTab) return;

  _scanTimingStart('multipage');

  const tab      = _pendingScanTab;
  const hostname = _hostnameFromUrl(tab.url || '');
  let maxAdditional = opts?.maxAdditional;
  if (maxAdditional == null) {
    const settings = _activeScanSettings || await _resolveScanSettings();
    maxAdditional = settings.maxAdditional;
    _activeScanSettings = settings;
  }

  // Show progress bar (hide done panel if visible from a previous scan)
  const progRunning = document.getElementById('prog-running');
  const progDone    = document.getElementById('prog-done');
  const progArea    = document.getElementById('prog-area');
  if (progRunning) progRunning.style.display = '';
  if (progDone)    progDone.style.display    = 'none';
  if (progArea && _phaseARevealed) progArea.classList.add('compact');

  document.getElementById('scan-empty')?.classList.remove('visible');
  document.getElementById('multipage-prompt')?.classList.remove('visible');

  // Load blacklist
  let blacklist = window.DEFAULT_BLACKLIST_DOMAINS || [];
  try {
    const stored = await new Promise(r => chrome.storage.local.get(['le_blacklist'], r));
    if (stored.le_blacklist?.length) blacklist = stored.le_blacklist;
  } catch (_) {}

  // Seed a merged extractor with first-page sync results (Phase A)
  const merged = new window.LeadExtractor({ sourceUrl: tab.url, blacklist });
  _seedExtractorFromResults(merged, _pendingScanResults);

  // Live queue: detectRelevantPages first; discoverAllPages appends in parallel.
  const normalizeUrl    = window.LeadExtractor.normalizeFetchUrl;
  const queuedKeys      = new Set();
  const queue           = [];
  const seenUrls        = opts?.seenUrls || new Set([normalizeUrl(tab.url)]);

  for (const u of _pendingScanRelevantPages) {
    if (queue.length >= maxAdditional) break;
    const key = normalizeUrl(u);
    if (queuedKeys.has(key)) continue;
    queuedKeys.add(key);
    seenUrls.add(key);
    queue.push(u);
  }
  let discoveryPending  = !!opts?.discoveryPromise;
  const CONCURRENCY     = 8;
  let doneCount         = 0;
  let queueIndex        = 0;

  const initialQueueLen = queue.length;
  _setScanPageProgressTotal(1 + Math.min(Math.max(initialQueueLen, 1), maxAdditional));

  if (opts?.discoveryPromise) {
    opts.discoveryPromise.then(extras => {
      if (_scanAborted) return;
      for (const u of extras) {
        if (queue.length >= maxAdditional) break;
        const key = normalizeUrl(u);
        if (!seenUrls.has(key)) {
          seenUrls.add(key);
          queue.push(u);
        }
      }
      discoveryPending = false;
      _setScanPageProgressTotal(1 + Math.min(queue.length, maxAdditional));
      if (extras.length) {
        _syncScanPageProgressUI(`Found ${queue.length} page${queue.length !== 1 ? 's' : ''}…`);
      }
    }).catch(() => { discoveryPending = false; });
  }

  // Level-2 crawl: collect new high-value links found inside contact/about/team pages.
  const l2CollectCap = window.Config.SCAN_L2_PAGE_CAP;
  const l2Queue = [];

  const scorePageUrl = window.LeadExtractor.scorePageUrl;

  let earlyExitState   = window.LeadExtractor.seedEarlyExitState(tab.url, _pendingScanResults);
  const skipEarlyExit  = _activeScanSettings?.unlimited === true;
  let earlyExitReached = skipEarlyExit
    ? false
    : window.LeadExtractor.shouldEarlyExitCrawl(earlyExitState);
  if (earlyExitReached) discoveryPending = false;

  while ((queueIndex < queue.length || discoveryPending) && !_scanAborted && !earlyExitReached) {
    if (queueIndex >= queue.length) {
      _syncScanPageProgressUI('Discovering pages…');
      await new Promise(r => setTimeout(r, 80));
      continue;
    }

    if (queueIndex >= maxAdditional) {
      discoveryPending = false;
      break;
    }

    const batchEnd = Math.min(queueIndex + CONCURRENCY, queue.length, maxAdditional);
    const batch    = queue.slice(queueIndex, batchEnd);
    const totalPages = 1 + Math.min(queue.length, maxAdditional);
    _setScanPageProgressTotal(totalPages);

    const suffix = discoveryPending && batchEnd >= queue.length ? '+' : '';
    const batchStatus = `Scanning ${doneCount + 1}–${batchEnd} / ${queue.length}${suffix} pages…`;

    await Promise.allSettled(batch.map(async pageUrl => {
      if (_scanAborted || earlyExitReached) return;
      try {
        const response = await _scanFetchPage(pageUrl);
        if (response?.html) {
          const parser  = new DOMParser();
          const pageDoc = parser.parseFromString(response.html, 'text/html');
          const before  = merged.getResults();
          merged.scanAdditionalPage(pageDoc, pageUrl, response.html);
          earlyExitState = window.LeadExtractor.updateEarlyExitState(
            pageUrl, earlyExitState, before, merged.getResults(),
          );
          if (!skipEarlyExit && window.LeadExtractor.shouldEarlyExitCrawl(earlyExitState)) {
            earlyExitReached = true;
            discoveryPending = false;
          }

          if (!earlyExitReached && scorePageUrl(pageUrl) >= 6 && l2Queue.length < l2CollectCap) {
            try {
              const origin = new URL(tab.url).origin;
              pageDoc.querySelectorAll('a[href]').forEach(a => {
                try {
                  const abs = normalizeUrl(new URL(a.getAttribute('href'), pageUrl).href);
                  if (abs.startsWith(origin) && !seenUrls.has(abs) && scorePageUrl(abs) >= 4 && l2Queue.length < l2CollectCap) {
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

    queueIndex = batchEnd;

    _setScanPageProgressScanned(1 + doneCount, batchStatus);

    if (!_scanAborted) {
      _updateScanCardIncremental(merged.getResults(), tab.url, hostname);
    }
  }

  const pagesScanned = queueIndex;

  // Scan level-2 pages discovered from contact/about/team pages (within plan cap)
  const l2Cap = window.Config.getScanL2Cap(maxAdditional, pagesScanned);
  const l2ToScan = l2Queue.slice(0, l2Cap);
  let l2Done = 0;
  if (l2ToScan.length > 0 && !_scanAborted && !earlyExitReached) {
    const baseScanned = 1 + pagesScanned;
    _setScanPageProgressTotal(baseScanned + l2ToScan.length);
    for (let i = 0; i < l2ToScan.length && !_scanAborted; i += CONCURRENCY) {
      const batch = l2ToScan.slice(i, i + CONCURRENCY);
      const l2Status = `Deep scan ${Math.min(i + CONCURRENCY, l2ToScan.length)} / ${l2ToScan.length} sub-pages…`;
      await Promise.allSettled(batch.map(async pageUrl => {
        try {
          const response = await _scanFetchPage(pageUrl);
          if (response?.html) {
            const parser  = new DOMParser();
            const pageDoc = parser.parseFromString(response.html, 'text/html');
            merged.scanAdditionalPage(pageDoc, pageUrl, response.html);
          }
        } catch (_) {}
      }));
      l2Done += batch.length;
      _setScanPageProgressScanned(baseScanned + l2Done, l2Status);
      if (!_scanAborted) {
        _updateScanCardIncremental(merged.getResults(), tab.url, hostname);
      }
    }
  }

  if (_scanAborted) {
    _scanTimingEnd('multipage');
    _stopBarAnimation();
    const mergedResults = merged.getResults();
    _pendingScanResults = mergedResults;
    _updateScanCardIncremental(mergedResults, tab.url, hostname);
    const totalFound = mergedResults.emails.length + mergedResults.phones.length;
    const pagesDone = Math.max(1, 1 + pagesScanned + l2Done);
    _scanTimingLog({
      hostname,
      mode: _activeScanSettings?.mode,
      pagesScanned: pagesDone,
      contacts: totalFound,
      stopped: true,
    });
    _notifyScanStopped(totalFound, hostname, pagesDone);
    return;
  }

  _scanTimingEnd('multipage');

  // Merge Phase B (PDF + OCR on page 1) — only when deep scan was enabled
  if (_deepScanEnabled) {
    const afterPages = pagesScanned + l2ToScan.length + 1;
    _setScanPageProgressTotal(afterPages + 1);
    _syncScanPageProgressUI('Deep scan: images & PDFs…');
    _scanTimingStart('ocr');
    await _asyncScanPromise;
    _scanTimingEnd('ocr');
    if (!_scanAborted) _setScanPageProgressScanned(afterPages + 1);
  }
  if (_deepScanEnabled && _pendingScanResults) {
    _pendingScanResults.emails.forEach(e => merged._addEmail(e.email, e.source));
    _pendingScanResults.phones.forEach(p => merged._addPhone(p.phone));
    if (_pendingScanResults.businessName && !merged._businessName) {
      merged._businessName = _pendingScanResults.businessName;
    }
    (_pendingScanResults.socialLinks || []).forEach(sl => {
      const key = window.LeadExtractor?.socialLinkStorageKey(sl) || sl.platform;
      if (key) merged._socialLinks.set(key, sl);
    });
  }

  const mergedResults = merged.getResults();
  const totalFound = mergedResults.emails.length + mergedResults.phones.length;

  // Final merge (OCR/PDF) — refresh card in place (no full DOM wipe)
  if (!_appendMode) _appendMode = false;
  _updateScanCardIncremental(mergedResults, tab.url, hostname);

  // pagesScanned = additional pages; +1 for the first page
  const pagesDone = pagesScanned + l2ToScan.length + 1;
  _scanTimingLog({
    hostname,
    mode: _activeScanSettings?.mode,
    pagesScanned: pagesDone,
    contacts: totalFound,
  });
  _notifyScanDone(totalFound, hostname, pagesDone);
}

  function setIcpKeywords(keywords) {
    _icpKeywords = Array.isArray(keywords) ? keywords : [];
  }

  function indexHistoryHosts(sessions) {
    (sessions || []).forEach(s => {
      const url  = (s.contacts && s.contacts[0]?.sourceUrl) || '';
      const host = _hostnameFromUrl(url) || (s.name || '').replace(/^www\./, '');
      if (!host) return;
      const dateKey = s.createdAt
        ? new Date(s.createdAt).toLocaleDateString('en-CA')
        : '';
      if (!_scanHistoryHosts.has(host)) {
        _scanHistoryHosts.set(host, dateKey);
      }
    });
  }

  function init() {
    initManualScan();
    initScanModeSelector();
    initDeepScanToggle();
    document.getElementById('btn-rescan')?.addEventListener('click', triggerRescan);
    document.getElementById('btn-scan-empty-yes')?.addEventListener('click', () => {
      document.getElementById('scan-empty')?.classList.remove('visible');
      if (_pendingScanRelevantPages.length > 0) {
        const maxAdditional = _activeScanSettings?.maxAdditional;
        _scanAdditionalPages(maxAdditional != null ? { maxAdditional } : undefined);
      } else {
        showScreen('screen-main');
      }
    });
    document.getElementById('btn-scan-empty-no')?.addEventListener('click', () => {
      document.getElementById('scan-empty')?.classList.remove('visible');
      showScreen('screen-main');
    });
  }

  window._FEEDBACK_ROW_HTML = _FEEDBACK_ROW_HTML;
  window._buildContactCard = _buildContactCard;
  window.bindFeedbackRow = bindFeedbackRow;

  return {
    initQuota: initScanQuota,
    init,
    buildContactCard: _buildContactCard,
    bindFeedbackRow,
    applyVerifyResult,
    findRowByEmail,
    collectEmails,
    updateSummaryBar,
    basicAutoCheck: _basicAutoCheck,
    isVerifying: () => verificationRunning,
    setIcpKeywords,
    indexHistoryHosts,
    computeProgressPct: _computeScanProgressPct,
  };
})();
