/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — popup/modules/gmaps.js
   Google Maps extraction, quota, cards, export
═══════════════════════════════════════════════════════════ */

'use strict';

window.Gmaps = (() => {
  const FREE_GMAPS_MONTH_LIMIT = window.Config?.FREE_GMAPS_MONTH_LIMIT ?? 25;

  function initQuota() {
  _storageGet(window.Subscription.STORAGE_KEYS.concat(['le_gmaps_count', 'le_gmaps_month']), data => {
    const status    = window.Subscription.computeAccess(data);
    const unlimited = status.hasAccess;
    const month     = _getCurrentMonth();
    let   used      = parseInt(data.le_gmaps_count || 0, 10);

    if (data.le_gmaps_month !== month) {
      used = 0;
      _storageSet({ le_gmaps_count: 0, le_gmaps_month: month });
    }

    _updateGmapsQuotaBar(used, unlimited);
    applyGmapsLimitLockout(!unlimited && used >= FREE_GMAPS_MONTH_LIMIT);
  });
}

/** Render / refresh Google Maps quota rings (main screen + Maps screen). */
function _updateGmapsQuotaBar(used, unlimited) {
  const capped = Math.min(used, FREE_GMAPS_MONTH_LIMIT);
  const atLimit = capped >= FREE_GMAPS_MONTH_LIMIT;

  _setMainQuotaRingsVisible(unlimited);
  _updateQuotaRing('gmaps-quota-ring', 'gmaps-quota-used', 'gmaps-quota-total', used, FREE_GMAPS_MONTH_LIMIT);

  const mainDesc = document.getElementById('maps-action-desc');
  if (mainDesc && unlimited) {
    mainDesc.textContent = 'Scrape all results + emails from Maps search — scale your pipeline';
  }

  const limitTotalEls = document.querySelectorAll('#gmaps-limit-total');
  limitTotalEls.forEach(el => { el.textContent = FREE_GMAPS_MONTH_LIMIT; });

  window.QuotaUX?.applyLimitUX('gmaps', !unlimited && atLimit, unlimited);
}

/**
 * Check Maps quota before starting a new extraction.
 *
 * @param {function(boolean): void} cb  Called with true if extraction may proceed
 */
function _checkGmapsQuotaForStart(cb) {
  _storageGet(window.Subscription.STORAGE_KEYS.concat(['le_gmaps_count', 'le_gmaps_month']), data => {
    const { hasAccess: unlimited } = window.Subscription.computeAccess(data);
    if (unlimited) { if (cb) cb(true); return; }

    const month = _getCurrentMonth();
    const used  = data.le_gmaps_month === month
      ? parseInt(data.le_gmaps_count || 0, 10)
      : 0;

    if (used >= FREE_GMAPS_MONTH_LIMIT) {
      _showGmapsLimitPrompt(used);
      applyGmapsLimitLockout(true);
      if (cb) cb(false);
      return;
    }

    if (cb) cb(true);
  });
}

/** Serialized chain — one business quota slot at a time (parallel GMAPS_RESULT safe). */
let _gmapsQuotaChain = Promise.resolve();

/**
 * Consume one Maps business slot if allowed (Free plan only).
 *
 * @param {function(boolean, boolean): void} cb  (allowed, atLimit)
 */
function _consumeGmapsBusinessQuota(cb) {
  _gmapsQuotaChain = _gmapsQuotaChain.then(() => new Promise(resolve => {
    _storageGet(window.Subscription.STORAGE_KEYS.concat(['le_gmaps_count', 'le_gmaps_month']), data => {
      const { hasAccess: unlimited } = window.Subscription.computeAccess(data);
      if (unlimited) {
        if (cb) cb(true, false);
        resolve();
        return;
      }

      const month = _getCurrentMonth();
      let used    = data.le_gmaps_month === month
        ? parseInt(data.le_gmaps_count || 0, 10)
        : 0;

      if (used >= FREE_GMAPS_MONTH_LIMIT) {
        if (cb) cb(false, true);
        resolve();
        return;
      }

      used += 1;
      const atLimit = used >= FREE_GMAPS_MONTH_LIMIT;
      _storageSet({ le_gmaps_count: used, le_gmaps_month: month }, () => {
        _updateGmapsQuotaBar(used, false);
        applyGmapsLimitLockout(atLimit);
        if (cb) cb(true, atLimit);
        resolve();
      });
    });
  }));
}

/** Upgrade prompt when Free Maps quota is exhausted. */
function _showGmapsLimitPrompt(used) {
  const capped = Math.min(used, FREE_GMAPS_MONTH_LIMIT);
  showErrorToast(`Free Maps limit reached (${capped}/${FREE_GMAPS_MONTH_LIMIT}) — PRO builds your lead pipeline`);
  window.QuotaUX?.onBlockedAction('gmaps');
}

/**
 * Lock / unlock Google Maps entry points when monthly quota is exhausted.
 */
function applyGmapsLimitLockout(lock) {
  _storageGet(window.Subscription.STORAGE_KEYS, data => {
    const unlimited = window.Subscription.computeAccess(data).hasAccess;
    window.QuotaUX?.applyLimitUX('gmaps', lock, unlimited);
  });
}

  // ── State ─────────────────────────────────────────────────
  let _gmapsTabId        = null;
  let _gmapsResults      = [];   // raw data from content script
  let _gmapsAllSelected  = false;
  let _gmapsContacts     = [];   // final contacts for export
  let _gmapsAbortPending = false;
  let _gmapsQuotaStopped = false;
  let _gmapsPostExtractStarted = false;
  let _gmapsSeenEmails   = new Set();
  let _gmapsSeenPhones   = new Set();
  let _gmapsWatchdog     = null; // timer to detect silent content-script death
  let _gmapsUnlimited    = false;
  let _gmapsDeepScanUsed = 0;
  /** Logged-in Chrome / Google account email — never show as a lead. */
  let _gmapsUserEmail    = '';

  const _GMAPS_NOISE_EMAIL_DOMAINS = [
    'google.com', 'googlemail.com', 'googleusercontent.com',
    'gstatic.com', 'googleapis.com', 'accounts.google.com',
  ];

  function _isGmapsNoiseEmail(email) {
    const e = (email || '').toLowerCase().trim();
    if (!e || !e.includes('@')) return true;
    if (_gmapsUserEmail && e === _gmapsUserEmail) return true;
    const domain = e.split('@')[1];
    if (!domain) return true;
    return _GMAPS_NOISE_EMAIL_DOMAINS.some(d => domain === d || domain.endsWith('.' + d));
  }

  function _filterGmapsEmails(list) {
    return (list || []).filter(item => {
      const addr = typeof item === 'string' ? item : item?.email;
      return addr && !_isGmapsNoiseEmail(addr);
    }).map(item => (typeof item === 'string' ? { email: item } : item));
  }

  function _setGmapsCardDot(card, enriched, title) {
    if (!card) return;
    const dot = card.querySelector('.le-card-status');
    if (!dot) return;
    if (enriched) {
      dot.className = 'le-card-status s-valid';
      dot.title = title || 'Website contact found';
    } else {
      dot.className = 'le-card-status s-grey';
      dot.title = 'No website data yet';
    }
  }

  /** Green dot when website crawl returned ≥1 email OR ≥1 phone OR ≥1 social (any one is enough). */
  function _markGmapsWebsiteEnriched(biz, { hasEmail, hasPhone, hasSocial }) {
    if (!hasEmail && !hasPhone && !hasSocial) return;
    if (biz) biz._websiteEnriched = true;
    const card = document.getElementById(
      (biz && typeof biz === 'object') ? _gmapsCardIdFor(biz) : _gmapsCardId(biz)
    );
    if (!card) return;
    const title = hasEmail ? 'Email found on website'
      : hasPhone ? 'Phone found on website'
        : 'Social link found on website';
    _setGmapsCardDot(card, true, title);
  }

  function _normalizeWebsiteUrl(url) {
    try {
      const u = new URL(url);
      return `${u.protocol}//${u.hostname}${u.pathname}`.replace(/\/$/, '').toLowerCase();
    } catch (_) {
      return String(url || '').split('#')[0].replace(/\/$/, '').toLowerCase();
    }
  }

  function _resetGmapsWatchdog() {
    if (_gmapsWatchdog) clearTimeout(_gmapsWatchdog);
    const ms = window.Config?.GMAPS_WATCHDOG_MS ?? 45_000;
    _gmapsWatchdog = setTimeout(() => {
      if (_gmapsPostExtractStarted) return;
      if (_gmapsResults.length > 0) {
        _runGmapsPostExtract();
      } else {
        _clearGmapsWatchdog();
        if (btnMapsAbort) btnMapsAbort.style.display = 'none';
        if (progressWrap) progressWrap.style.display = 'none';
        _showGmapsError(
          'Extraction timed out',
          'Reload the Google Maps tab, search for businesses, then try again.'
        );
      }
    }, ms);
  }

  function _clearGmapsWatchdog() {
    if (_gmapsWatchdog) { clearTimeout(_gmapsWatchdog); _gmapsWatchdog = null; }
  }

  // ── Elements ─────────────────────────────────────────────
  const btnMaps       = document.getElementById('btn-maps');
  const btnMapsBack   = document.getElementById('btn-gmaps-back');
  const btnMapsAbort  = document.getElementById('btn-gmaps-abort');
  const progressWrap  = document.getElementById('gmaps-progress-wrap');
  const counterEl     = document.getElementById('gmaps-counter');
  const phaseEl       = document.getElementById('gmaps-phase');
  const barFill       = document.getElementById('gmaps-bar-fill');
  const urlListEl     = document.getElementById('gmaps-url-list');
  const cardsWrap     = document.getElementById('gmaps-cards-wrap');
  const emptyEl       = document.getElementById('gmaps-empty');
  const emptyTitle    = document.getElementById('gmaps-empty-title');
  const emptySub      = document.getElementById('gmaps-empty-sub');
  const emailRow      = document.getElementById('gmaps-email-row');
  const emailText     = document.getElementById('gmaps-email-text');
  const scanBottom    = document.getElementById('gmaps-scan-bottom');
  const searchWrap    = document.getElementById('gmaps-search-wrap');
  const searchInput   = document.getElementById('gmaps-search-input');
  const crawlWrap     = document.getElementById('gmaps-crawl-wrap');
  const crawlLabel    = document.getElementById('gmaps-crawl-label');
  const crawlPct      = document.getElementById('gmaps-crawl-pct');
  const crawlFill     = document.getElementById('gmaps-crawl-fill');

  // ── Helpers ───────────────────────────────────────────────
  function _setGmapsPhase(text)  { if (phaseEl) phaseEl.textContent = text; }
  function _setGmapsCounter(c, t) {
    if (counterEl) counterEl.textContent = t > 0 ? `${c} / ${t} extracted` : `${c} found`;
  }
  function _setGmapsBar(pct) { if (barFill) barFill.style.width = Math.min(pct, 100) + '%'; }

  function _updateGmapsSelCount() {
    const sel   = document.querySelectorAll('#gmaps-cards-wrap .le-card.is-checked').length;
    const label = document.getElementById('gmaps-sel-count-label');
    if (label) label.textContent = sel > 0 ? `${sel} selected` : '';
    const delBtn = document.getElementById('btn-gmaps-delete-selected');
    if (delBtn) delBtn.classList.toggle('vis', sel > 0);
  }

  // ── Back button ───────────────────────────────────────────
  btnMapsBack?.addEventListener('click', () => {
    if (_gmapsTabId) {
      // Abort if still running
      chrome.tabs.sendMessage(_gmapsTabId, { type: 'GMAPS_ABORT' }, () => {});
    }
    showScreen('screen-main');
    _resetGmapsScreen();
  });

  function _resetGmapsScreen() {
    _clearGmapsWatchdog();
    _gmapsTabId        = null;
    _gmapsResults      = [];
    _gmapsContacts     = [];
    _gmapsAllSelected  = false;
    _gmapsQuotaStopped = false;
    _gmapsPostExtractStarted = false;
    _gmapsSeenEmails   = new Set();
    _gmapsSeenPhones   = new Set();
    _gmapsUnlimited    = false;
    _gmapsDeepScanUsed = 0;
    _gmapsUserEmail    = '';
    if (progressWrap) progressWrap.style.display = 'none';
    if (urlListEl) urlListEl.innerHTML = '';
    if (cardsWrap) { cardsWrap.innerHTML = ''; cardsWrap.style.display = 'none'; }
    if (emptyEl)    emptyEl.style.display = 'none';
    if (emailRow)   emailRow.style.display = 'none';
    if (crawlWrap)  crawlWrap.style.display = 'none';
    if (scanBottom) scanBottom.style.display = 'none';
    if (btnMapsAbort) btnMapsAbort.style.display = 'none';
    if (searchWrap) searchWrap.style.display = 'none';
  }

  // ── Abort button ──────────────────────────────────────────
  btnMapsAbort?.addEventListener('click', () => {
    if (_gmapsTabId) {
      chrome.tabs.sendMessage(_gmapsTabId, { type: 'GMAPS_ABORT' }, () => {});
    }
    _gmapsAbortPending = true;
    _setGmapsPhase('Stopping…');
    if (btnMapsAbort) btnMapsAbort.style.display = 'none';
    setTimeout(() => {
      if (_gmapsAbortPending && !_gmapsPostExtractStarted && _gmapsResults.length > 0) {
        _runGmapsPostExtract();
      }
    }, 2000);
  });

  // ── Main Maps button ──────────────────────────────────────
  btnMaps?.addEventListener('click', async () => {
    showScreen('screen-gmaps');
    _resetGmapsScreen();
    _gmapsAbortPending = false;

    const canStart = await new Promise(resolve => _checkGmapsQuotaForStart(resolve));
    if (!canStart) {
      if (emptyEl)    emptyEl.style.display = '';
      if (emptyTitle) emptyTitle.textContent = 'Free Maps limit reached';
      if (emptySub)   emptySub.textContent   = `You've saved ${FREE_GMAPS_MONTH_LIMIT} businesses this month — a solid start finding your first leads. PRO unlocks unlimited Maps extraction to build your pipeline.`;
      return;
    }

    // Get active tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) {
      _showGmapsError('Could not get active tab.', 'Please try again.');
      return;
    }

    const url = tab.url || '';
    if (!url.includes('google.com/maps') && !url.includes('maps.google.')) {
      // Not on Google Maps — show search input instead
      _showGmapsSearch();
      return;
    }

    await _startGmapsExtraction(tab.id);
  });

  // ── Open & Extract button (when user is not on Google Maps) ──
  document.getElementById('btn-gmaps-open-extract')?.addEventListener('click', async () => {
    const raw = (searchInput?.value || '').trim();
    if (!raw) return;

    const canStart = await new Promise(resolve => _checkGmapsQuotaForStart(resolve));
    if (!canStart) {
      _showGmapsLimitPrompt(FREE_GMAPS_MONTH_LIMIT);
      return;
    }

    let mapsUrl;
    if (/^https?:\/\//i.test(raw)) {
      mapsUrl = raw;
    } else {
      mapsUrl = 'https://www.google.com/maps/search/' + encodeURIComponent(raw);
    }

    if (searchWrap) searchWrap.style.display = 'none';
    if (progressWrap) progressWrap.style.display = '';
    if (btnMapsAbort) btnMapsAbort.style.display = '';
    _setGmapsPhase('Opening Google Maps…');
    _setGmapsCounter(0, 0);
    _setGmapsBar(0);

    // Open a new tab and wait for it to finish loading
    const newTab = await new Promise(resolve => {
      chrome.tabs.create({ url: mapsUrl, active: true }, resolve);
    });

    const tabId = newTab.id;
    _gmapsTabId = tabId;

    await new Promise((resolve) => {
      function onUpdated(id, info) {
        if (id === tabId && info.status === 'complete') {
          chrome.tabs.onUpdated.removeListener(onUpdated);
          resolve();
        }
      }
      chrome.tabs.onUpdated.addListener(onUpdated);
    });

    // Extra wait for dynamic content to render
    await new Promise(r => setTimeout(r, 1500));
    await _startGmapsExtraction(tabId);
  });

  // Also trigger on Enter key in search input
  searchInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      document.getElementById('btn-gmaps-open-extract')?.click();
    }
  });

  // ── Core extraction logic (shared between both flows) ────────
  async function _startGmapsExtraction(tabId) {
    _gmapsTabId = tabId;

    if (progressWrap) progressWrap.style.display = '';
    if (btnMapsAbort) btnMapsAbort.style.display = '';
    _setGmapsPhase('Initialising…');
    _setGmapsCounter(0, 0);
    _setGmapsBar(0);
    _resetGmapsWatchdog();

    const planData = await new Promise(resolve => {
      _storageGet(window.Subscription.STORAGE_KEYS.concat(['le_google_email']), data => resolve(data));
    });
    _gmapsUnlimited = window.Subscription.computeAccess(planData).hasAccess;
    _gmapsUserEmail = (planData.le_google_email || '').toLowerCase().trim();
    const clickCap = window.Config?.getGmapsClickCap?.(_gmapsUnlimited)
      ?? (_gmapsUnlimited ? 150 : 50);

    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: [
          'utils/config.js',
          'utils/social-patterns.js',
          'utils/gmaps-parse.js',
          'content/gmaps-content.js',
        ],
      });
    } catch (err) {
      _clearGmapsWatchdog();
      _showGmapsError('Could not inject script', 'Make sure the extension has permission for Google Maps.');
      return;
    }

    await new Promise(r => setTimeout(r, 200));

    chrome.tabs.sendMessage(tabId, { type: 'GMAPS_EXTRACT', clickCap }, () => {
      if (chrome.runtime.lastError) {
        _clearGmapsWatchdog();
        _showGmapsError('Could not start extraction', chrome.runtime.lastError.message || 'Unknown error.');
      }
    });
  }

  // ── Show search input state ───────────────────────────────────
  function _showGmapsSearch() {
    if (progressWrap) progressWrap.style.display = 'none';
    if (btnMapsAbort) btnMapsAbort.style.display = 'none';
    if (emptyEl)    emptyEl.style.display = 'none';
    if (searchWrap) searchWrap.style.display = '';
    if (searchInput) { searchInput.value = ''; searchInput.focus(); }
  }

  // ── Show error state ──────────────────────────────────────────
  function _showGmapsError(title, sub) {
    if (progressWrap) progressWrap.style.display = 'none';
    if (btnMapsAbort) btnMapsAbort.style.display = 'none';
    if (searchWrap)  searchWrap.style.display = 'none';
    if (emptyEl)    emptyEl.style.display = '';
    if (emptyTitle) emptyTitle.textContent = title || 'Error';
    if (emptySub)   emptySub.textContent   = sub   || '';
  }

  // ── Add a row to the real-time list ───────────────────────
  function _gmapsUpsertRow(business, state) {
    // state: 'processing' | 'done'
    // Always use name-based ID so 'processing' and 'done' rows match up correctly
    const idName = business._listName || business.name || '';
    const safeId = 'gmr-' + idName.replace(/[^a-z0-9]/gi, '_').slice(0, 50);
    let row = document.getElementById(safeId);
    if (!row) {
      row = document.createElement('div');
      row.className = 'url-row';
      row.id = safeId;
      if (urlListEl) urlListEl.appendChild(row);
    }
    const name = business.name || '—';
    const sub  = [business.category, business.address].filter(Boolean).join(' · ').slice(0, 60) || '—';

    if (state === 'processing') {
      row.innerHTML =
        '<div class="url-row-left">' +
          '<span class="url-row-spinner"></span>' +
          '<span class="url-row-domain">' + name + '</span>' +
        '</div>' +
        '<span class="url-row-status url-row-scanning">' + (business.category || 'Loading…') + '</span>';
    } else {
      const hasPhone   = !!business.phone;
      const hasWebsite = !!business.website;
      const iconOk  = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>';
      const iconPin = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';
      const parts = [];
      if (hasPhone)   parts.push(business.phone);
      if (hasWebsite) parts.push(_hostnameFromUrl(business.website));
      row.innerHTML =
        '<div class="url-row-left">' +
          '<span class="url-row-icon ' + (hasPhone || hasWebsite ? 'icon-ok' : 'icon-none') + '">' + (hasPhone || hasWebsite ? iconOk : iconPin) + '</span>' +
          '<span class="url-row-domain">' + name + '</span>' +
        '</div>' +
        '<span class="url-row-status ' + (hasPhone || hasWebsite ? 'url-row-ok' : 'url-row-none') + '">' + (parts.length ? parts.join(' · ') : 'No data') + '</span>';
    }
  }

  // ── Build a Maps result card ──────────────────────────────
  function _buildMapsCard(business, emails, socialLinks, opts = {}) {
    // emails: [{email, type}]  socialLinks: [{platform, url}]
    const websiteEnriched = !!opts.websiteEnriched;
    const phones      = business.phone ? [business.phone] : [];
    const emailList   = _filterGmapsEmails(emails);
    const socialList  = socialLinks || [];
    const el = document.createElement('div');
    el.className = 'le-card';

    el.dataset.emails        = emailList.map(e => e.email).join(',');
    el.dataset.phones        = phones.join(',');
    el.dataset.businessName  = business.name || '';
    el.dataset.sourceUrl     = business.website || '';
    el.dataset.sourceType    = 'Google Maps';
    el.dataset.dateExtracted = new Date().toISOString();
    el.dataset.socialLinks   = JSON.stringify(socialList);
    el.dataset.address       = business.address || '';

    const briefParts = [];
    if (emailList[0]?.email) briefParts.push(emailList[0].email);
    if (phones[0])           briefParts.push(phones[0]);
    const briefText = briefParts.join(' · ') || '—';

    // Email rows
    let emailHtml = '';
    emailList.forEach((e, i) => {
      const lbl = i === 0 ? '<span class="le-field-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#818cf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg></span>' : '';
      emailHtml += `<div class="le-field-row">${lbl}<span class="le-field-val v-email">${e.email}</span><button class="le-copy-btn" data-copy="${e.email}" aria-label="Copy email"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button></div>`;
    });

    // Phone row
    let phoneHtml = '';
    phones.forEach((p, i) => {
      const lbl = i === 0 ? '<span class="le-field-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6ee7b7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg></span>' : '';
      phoneHtml += `<div class="le-field-row">${lbl}<span class="le-field-val v-phone">${p}</span><button class="le-copy-btn" data-copy="${p}" aria-label="Copy phone"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button></div>`;
    });

    // Website row
    const websiteHtml = business.website ? `<div class="le-field-row"><span class="le-field-lbl">URL</span><span class="le-field-val v-url">${_hostnameFromUrl(business.website)}</span><button class="le-copy-btn" data-copy="${business.website}" aria-label="Copy website"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button></div>` : '';

    // Address row
    const addressHtml = business.address ? `<div class="le-field-row"><span class="le-field-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f472b6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg></span><span class="le-field-val v-address">${_escHtml(business.address)}</span><button class="le-copy-btn" data-copy="${_escHtml(business.address)}" aria-label="Copy address"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button></div>` : '';

    // Social links rows
    let socialHtml = '';
    socialList.forEach((s, i) => {
      const platformIcon = (typeof getSocialPlatformIcon === 'function' && getSocialPlatformIcon(s.platform, 14)) || null;
      const iconHtml = platformIcon
        ? `<span class="le-field-icon" title="${s.platform}">${platformIcon}</span>`
        : (i === 0
            ? '<span class="le-field-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fb923c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg></span>'
            : '<span class="le-field-icon"></span>');
      socialHtml += `<div class="le-field-row">${iconHtml}<span class="le-field-val v-social">${_escHtml(s.url)}</span><button class="le-copy-btn" data-copy="${_escHtml(s.url)}" aria-label="Copy ${s.platform} URL"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button></div>`;
    });

    el.innerHTML = `
      <div class="le-card-head">
        <div class="le-card-chk"></div>
        <div class="le-card-info">
          <div class="le-card-name">${business.name || 'Unknown'}</div>
          <div class="le-card-brief">${briefText}</div>
        </div>
        <span class="le-card-status ${websiteEnriched ? 's-valid' : 's-grey'}" title="${websiteEnriched ? 'Website contact found' : 'Maps listing only — website scan pending or no site'}"></span>
        <span class="le-card-chev">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
        </span>
      </div>
      <div class="le-card-body">
        <div class="le-card-inner">
          ${emailHtml}
          ${phoneHtml}
          ${websiteHtml}
          ${addressHtml}
          ${socialHtml}
          ${_FEEDBACK_ROW_HTML}
        </div>
      </div>`;

    // Toggle expand
    el.querySelector('.le-card-head')?.addEventListener('click', e => {
      if (e.target.closest('.le-card-chk')) return;
      el.classList.toggle('expanded');
    });

    // Checkbox
    el.querySelector('.le-card-chk')?.addEventListener('click', e => {
      e.stopPropagation();
      const isOn = el.querySelector('.le-card-chk').classList.toggle('on');
      el.classList.toggle('is-checked', isOn);
      if (!isOn) {
        _gmapsAllSelected = false;
        const btn = document.getElementById('btn-gmaps-select-all');
        if (btn) btn.textContent = 'Select all';
      }
      _updateGmapsSelCount();
    });

    // Copy buttons
    el.querySelectorAll('.le-copy-btn').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const text = btn.dataset.copy || '';
        if (text) navigator.clipboard?.writeText(text).then(() => showToast('Copied!'));
      });
    });

    return el;
  }

  // ── Unique card id for a Maps result ─────────────────────
  function _gmapsCardId(name) {
    return 'gmc-' + (name || '').replace(/[^a-z0-9]/gi, '_').slice(0, 50);
  }
  function _gmapsCardIdFor(b) {
    return b._idx !== undefined ? 'gmc-idx-' + b._idx : _gmapsCardId(b.name);
  }

  // ── Update a card's email data in-place ───────────────────
  function _gmapsUpdateCardEmails(bizOrName, emails) {
    const id   = (bizOrName && typeof bizOrName === 'object') ? _gmapsCardIdFor(bizOrName) : _gmapsCardId(bizOrName);
    const card = document.getElementById(id);
    if (!card) return;

    const filtered = _filterGmapsEmails(emails);
    // Filter out emails already shown on other cards
    const uniqueEmails = filtered.filter(e => {
      const key = (e.email || '').toLowerCase();
      if (!key || _gmapsSeenEmails.has(key)) return false;
      _gmapsSeenEmails.add(key);
      return true;
    });
    if (!uniqueEmails.length) return;

    // Update dataset
    card.dataset.emails = uniqueEmails.map(e => e.email).join(',');

    // Update brief
    const brief = card.querySelector('.le-card-brief');
    const phone = card.dataset.phones || '';
    const briefParts = [];
    if (uniqueEmails[0]?.email) briefParts.push(uniqueEmails[0].email);
    if (phone) briefParts.push(phone);
    if (brief && briefParts.length) {
      brief.textContent = briefParts.join(' · ');
    }

    // Add email rows to inner (before feedback row)
    const inner = card.querySelector('.le-card-inner');
    const feedbackRow = inner?.querySelector('.le-feedback-row');
    if (inner && feedbackRow) {
      uniqueEmails.forEach(e => {
        const row = document.createElement('div');
        row.className = 'le-field-row';
        row.innerHTML = `<span class="le-field-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#818cf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg></span><span class="le-field-val v-email">${e.email}</span><button class="le-copy-btn" data-copy="${e.email}" aria-label="Copy email"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>`;
        row.querySelector('.le-copy-btn')?.addEventListener('click', ev => {
          ev.stopPropagation();
          navigator.clipboard?.writeText(e.email).then(() => showToast('Copied!'));
        });
        inner.insertBefore(row, feedbackRow);
      });
    }

    // Status dot — green only when website crawl found emails
    _setGmapsCardDot(card, true, 'Email found on website');
  }

  // ── Update a card's phones in-place (from website Phase 3 scan) ──
  function _gmapsUpdateCardPhones(bizOrName, phones, opts = {}) {
    const fromWebsite = opts.fromWebsite !== false;
    const id   = (bizOrName && typeof bizOrName === 'object') ? _gmapsCardIdFor(bizOrName) : _gmapsCardId(bizOrName);
    const card = document.getElementById(id);
    if (!card || !phones || !phones.length) return;

    // Normalise digits for dedup against existing phones
    const existingRaw  = (card.dataset.phones || '').split(',').map(p => p.trim()).filter(Boolean);
    const existingNorm = new Set(existingRaw.map(p => p.replace(/\D/g, '')));
    const newPhones    = phones.filter(p => {
      const digits = p.replace(/\D/g, '');
      return digits.length >= 7 && !existingNorm.has(digits);
    });

    // Green dot even when the only phone matches Maps listing (site was crawled successfully)
    if (fromWebsite && phones.length) {
      _setGmapsCardDot(card, true, 'Phone found on website');
    }
    if (!newPhones.length) return;

    card.dataset.phones = [...existingRaw, ...newPhones].join(',');

    const inner       = card.querySelector('.le-card-inner');
    const feedbackRow = inner?.querySelector('.le-feedback-row');
    if (!inner || !feedbackRow) return;

    const PHONE_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6ee7b7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>';
    const COPY_ICON  = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';

    newPhones.forEach(phone => {
      const row = document.createElement('div');
      row.className = 'le-field-row';
      row.innerHTML = `<span class="le-field-icon">${PHONE_ICON}</span><span class="le-field-val v-phone">${phone}</span><button class="le-copy-btn" data-copy="${phone}" aria-label="Copy phone">${COPY_ICON}</button>`;
      row.querySelector('.le-copy-btn')?.addEventListener('click', ev => {
        ev.stopPropagation();
        navigator.clipboard?.writeText(phone).then(() => showToast('Copied!'));
      });
      inner.insertBefore(row, feedbackRow);
    });
  }

  // ── Update a card's social links in-place ─────────────────
  function _gmapsUpdateCardSocials(bizOrName, socialLinks, opts = {}) {
    const fromWebsite = opts.fromWebsite !== false;
    const id   = (bizOrName && typeof bizOrName === 'object') ? _gmapsCardIdFor(bizOrName) : _gmapsCardId(bizOrName);
    const card = document.getElementById(id);
    if (!card || !socialLinks || !socialLinks.length) return;

    // Merge with existing stored social links (avoid dupes by platform)
    let existing = [];
    try { existing = JSON.parse(card.dataset.socialLinks || '[]'); } catch (_) {}
    const seenPlatforms = new Set(existing.map(s => s.platform));
    const newLinks = socialLinks.filter(s => s.platform && !seenPlatforms.has(s.platform));
    if (!newLinks.length) return;

    card.dataset.socialLinks = JSON.stringify([...existing, ...newLinks]);

    const inner = card.querySelector('.le-card-inner');
    const feedbackRow = inner?.querySelector('.le-feedback-row');
    if (!inner || !feedbackRow) return;

    newLinks.forEach((s, i) => {
      const platformIcon = (typeof getSocialPlatformIcon === 'function' && getSocialPlatformIcon(s.platform, 14)) || null;
      const iconHtml = platformIcon
        ? `<span class="le-field-icon" title="${s.platform}">${platformIcon}</span>`
        : '<span class="le-field-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fb923c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg></span>';
      const row = document.createElement('div');
      row.className = 'le-field-row';
      row.innerHTML = `${iconHtml}<span class="le-field-val v-social">${_escHtml(s.url)}</span><button class="le-copy-btn" data-copy="${_escHtml(s.url)}" aria-label="Copy ${s.platform} URL"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>`;
      row.querySelector('.le-copy-btn')?.addEventListener('click', ev => {
        ev.stopPropagation();
        navigator.clipboard?.writeText(s.url).then(() => showToast('Copied!'));
      });
      inner.insertBefore(row, feedbackRow);
    });
  }

  /** Merge incoming Maps fields into stored result + refresh card if already rendered. */
  function _gmapsMergeIntoExisting(existing, b) {
    let changed = false;
    if (b.phone && !existing.phone) {
      existing.phone = b.phone;
      changed = true;
      // Maps listing phone only — do not mark website-enriched dot
    }
    if (b.website && !existing.website) { existing.website = b.website; changed = true; }
    if (b.email && !existing.email && !_isGmapsNoiseEmail(b.email)) {
      existing.email = b.email;
      changed = true;
    } else if (b.email && _isGmapsNoiseEmail(b.email)) {
      delete b.email;
    }
    if (b.address && !existing.address) { existing.address = b.address; changed = true; }
    if (b.socialLinks?.length && !existing.socialLinks?.length) {
      existing.socialLinks = b.socialLinks;
      changed = true;
    }
    if (changed) _gmapsUpsertRow(existing, 'done');
  }

  // ── Deduplicate results by name/phone/website ─────────────
  function _dedupeGmapsResults(results) {
    // Dedupe only by _idx — each Maps place is a unique business even if they share a website.
    const seenIdx = new Set();
    return results.filter(b => {
      if (b._idx === undefined) return true;
      if (seenIdx.has(b._idx)) return false;
      seenIdx.add(b._idx);
      return true;
    });
  }

  // ── Build all cards after Maps extraction completes ───────
  function _buildAllMapsCards(emailsMap, socialsMap) {
    socialsMap = socialsMap || new Map();
    if (!cardsWrap) return;
    cardsWrap.innerHTML = '';
    _gmapsAllSelected = false;
    _gmapsSeenEmails  = new Set();
    _gmapsSeenPhones  = new Set();
    cardsWrap.style.display = 'flex';

    const unique = _dedupeGmapsResults(_gmapsResults);
    unique.forEach(business => {
      // Filter duplicate emails — look up by _idx first, fall back to name
      const rawEmails = (business._idx !== undefined ? emailsMap.get(business._idx) : null) || emailsMap.get(business.name || '') || [];
      const fromMapsEmail = business.email && !_isGmapsNoiseEmail(business.email)
        ? [{ email: business.email }] : [];
      const baseEmails = rawEmails.length ? rawEmails : fromMapsEmail;
      const emails = _filterGmapsEmails(baseEmails).filter(e => {
        const key = (e.email || '').toLowerCase();
        if (!key || _gmapsSeenEmails.has(key)) return false;
        _gmapsSeenEmails.add(key);
        return true;
      });

      const websiteEnriched = !!business._websiteEnriched
        || emails.length > 0
        || ((business._idx !== undefined ? socialsMap.get(business._idx) : null) || socialsMap.get(business.name || '') || []).length > 0;

      // Merge social links: Maps-sourced (from gmaps-content.js) + website-sourced
      const mapsSocials    = business.socialLinks || [];
      const websiteSocials = (business._idx !== undefined ? socialsMap.get(business._idx) : null) || socialsMap.get(business.name || '') || [];
      const _seenPlat      = new Set(mapsSocials.map(s => s.platform));
      const socials        = [...mapsSocials, ...websiteSocials.filter(s => !_seenPlat.has(s.platform))];
      const card = _buildMapsCard(business, emails, socials, { websiteEnriched });
      card.id = _gmapsCardIdFor(business);
      card.classList.add('card-in');
      cardsWrap.appendChild(card);
      bindFeedbackRow(card);
    });

    _updateGmapsSelCount();
  }

  // ── Select all ────────────────────────────────────────────
  document.getElementById('btn-gmaps-select-all')?.addEventListener('click', () => {
    _gmapsAllSelected = !_gmapsAllSelected;
    document.querySelectorAll('#gmaps-cards-wrap .le-card').forEach(card => {
      card.querySelector('.le-card-chk')?.classList.toggle('on', _gmapsAllSelected);
      card.classList.toggle('is-checked', _gmapsAllSelected);
    });
    const btn = document.getElementById('btn-gmaps-select-all');
    if (btn) btn.textContent = _gmapsAllSelected ? 'Deselect all' : 'Select all';
    _updateGmapsSelCount();
  });

  // ── Delete selected ───────────────────────────────────────
  document.getElementById('btn-gmaps-delete-selected')?.addEventListener('click', () => {
    const sel = document.querySelectorAll('#gmaps-cards-wrap .le-card.is-checked');
    if (!sel.length) { showToast('No cards selected'); return; }
    sel.forEach(c => c.remove());
    _gmapsAllSelected = false;
    const btn = document.getElementById('btn-gmaps-select-all');
    if (btn) btn.textContent = 'Select all';
    _updateGmapsSelCount();
    showToast(sel.length + ' removed');
  });

  // ── Download ──────────────────────────────────────────────
  document.getElementById('btn-gmaps-download')?.addEventListener('click', () => {
    const selectedCards = document.querySelectorAll('#gmaps-cards-wrap .le-card.is-checked');
    const targetCards   = selectedCards.length > 0 ? selectedCards : document.querySelectorAll('#gmaps-cards-wrap .le-card');
    if (!targetCards.length) { showToast('No data to export'); return; }

    // Build contacts from maps cards (include address, hours, category in custom export)
    const emailContacts = [];
    const phoneContacts = [];

    // Deduplicate by email across all cards before export
    const seenExportEmails = new Set();
    targetCards.forEach(card => {
      const emails  = (card.dataset.emails || '').split(',').filter(Boolean);
      const phones  = (card.dataset.phones || '').split(',').filter(Boolean);
      const name    = card.dataset.businessName || '';
      const url     = card.dataset.sourceUrl || '';
      const date    = card.dataset.dateExtracted || new Date().toISOString();
      const address = card.dataset.address || '';
      let cardSocialLinks = [];
      try { cardSocialLinks = JSON.parse(card.dataset.socialLinks || '[]'); } catch (_) {}

      emails.forEach(email => {
        if (seenExportEmails.has(email.toLowerCase())) return;
        seenExportEmails.add(email.toLowerCase());
        emailContacts.push({
          email, businessName: name,
          sourceUrl: url, sourceType: 'Google Maps',
          verificationStatus: 'unverified', feedbackStatus: null,
          dateExtracted: date, socialLinks: cardSocialLinks,
          address,
        });
      });
      phones.forEach(phone => {
        phoneContacts.push({ phone, sourceUrl: url, dateExtracted: date, socialLinks: cardSocialLinks, address });
      });

      // Phone-only row (no email found)
      if (!emails.length && phones.length) {
        emailContacts.push({
          email: '', businessName: name,
          sourceUrl: url, sourceType: 'Google Maps',
          verificationStatus: '', feedbackStatus: null,
          dateExtracted: date, socialLinks: cardSocialLinks,
          address,
        });
      }

      // Address-only / social-only row (no email, no phone)
      if (!emails.length && !phones.length && (address || cardSocialLinks.length)) {
        emailContacts.push({
          email: '', businessName: name,
          sourceUrl: url, sourceType: 'Google Maps',
          verificationStatus: '', feedbackStatus: null,
          dateExtracted: date, socialLinks: cardSocialLinks,
          address,
        });
      }
    });

    if (!emailContacts.length && !phoneContacts.length) { showToast('No contacts to export'); return; }

    const ec = emailContacts.filter(c => c.email).length;
    const pc = phoneContacts.length;
    window.ExportUI.openDownloadWithContacts(
      emailContacts,
      phoneContacts,
      `${ec} email${ec !== 1 ? 's' : ''}, ${pc} phone${pc !== 1 ? 's' : ''} ready to export`
    );
  });

  // ── Stop extraction when Free monthly business quota is hit ──
  function _stopGmapsForQuota() {
    if (_gmapsQuotaStopped || _gmapsPostExtractStarted) return;
    _gmapsQuotaStopped = true;
    if (_gmapsTabId) {
      chrome.tabs.sendMessage(_gmapsTabId, { type: 'GMAPS_ABORT' }, () => {});
    }
    if (btnMapsAbort) btnMapsAbort.style.display = 'none';

    const saved = _gmapsResults.length;
    showErrorToast(
      saved > 0
        ? `Saved ${saved} business${saved !== 1 ? 'es' : ''} — Free limit (${FREE_GMAPS_MONTH_LIMIT}) reached. PRO builds your lead pipeline.`
        : `Free Maps limit (${FREE_GMAPS_MONTH_LIMIT} businesses) reached — PRO builds your lead pipeline`
    );

    _runGmapsPostExtract();
  }

  // ── Phase 3 pipeline (website crawl) after Maps listing extract ──
  function _runGmapsPostExtract() {
    if (_gmapsPostExtractStarted) return;
    _gmapsPostExtractStarted = true;
    _clearGmapsWatchdog();
    if (btnMapsAbort) btnMapsAbort.style.display = 'none';

    // Safety cleanup: any row still showing "Loading…" never got a result
    if (urlListEl) {
      urlListEl.querySelectorAll('.url-row-scanning').forEach(el => {
        el.textContent = 'No data';
        el.className = 'url-row-status url-row-none';
        const spinner = el.closest('.url-row')?.querySelector('.url-row-spinner');
        if (spinner) {
          spinner.outerHTML = '<span class="url-row-icon icon-none"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg></span>';
        }
      });
    }

    _setGmapsBar(90);
    _setGmapsPhase('Extracting emails from websites…');

    const websiteJobs = _gmapsResults
      .filter(b => b.website && b.website.startsWith('http'))
      .map(b => ({ biz: b, url: b.website, norm: _normalizeWebsiteUrl(b.website) }));

    if (!websiteJobs.length) {
      if (urlListEl) urlListEl.style.display = 'none';
      _buildAllMapsCards(new Map());
      _finaliseGmapsDone(_gmapsQuotaStopped);
      _saveGmapsToHistory(new Map(), new Map());
      return;
    }

    if (!window.BulkExtractor || !window.LeadExtractor) {
      if (urlListEl) urlListEl.style.display = 'none';
      _buildAllMapsCards(new Map());
      _finaliseGmapsDone(_gmapsQuotaStopped);
      _saveGmapsToHistory(new Map(), new Map());
      return;
    }

    if (emailRow) emailRow.style.display = '';
    if (emailText) emailText.textContent = `Scanning ${websiteJobs.length} website${websiteJobs.length !== 1 ? 's' : ''} for emails…`;

    const emailsMap  = new Map();
    const socialsMap = new Map();

    if (urlListEl) urlListEl.style.display = 'none';
    _buildAllMapsCards(emailsMap, socialsMap);
    if (scanBottom) scanBottom.style.display = '';
    _updateGmapsSelCount();

    const cfg = window.Config || {};
    const CONCURRENCY = cfg.GMAPS_SITE_CONCURRENCY ?? 4;
    const PAGE_CONCURRENCY = cfg.GMAPS_PAGE_CONCURRENCY ?? 5;
    const scanSettings = cfg.resolveGmapsScanSettings?.(_gmapsUnlimited) || {
      maxAdditional: 14, skipMultiPage: false, unlimited: _gmapsUnlimited,
    };
    const deepScanCap = cfg.getGmapsDeepScanCap?.(_gmapsUnlimited) ?? 0;

    let sitesDone       = 0;
    let totalPagesDone  = 0;
    let totalPagesEst   = websiteJobs.length;
    const crawlCache    = new Map();

    if (crawlWrap) crawlWrap.style.display = 'block';

    function _applyCrawlResult(biz, result) {
      if (!result || !biz) return;
      const emails      = _filterGmapsEmails((result.emails || []).map(e => ({ email: e.email || e })));
      const phones      = (result.phones      || []).map(p => typeof p === 'object' ? (p.phone || '') : p).filter(Boolean);
      const socialLinks = (result.socialLinks || []);
      const bizKey = biz._idx !== undefined ? biz._idx : biz.name;

      const hasEmail  = emails.length > 0;
      const hasPhone  = phones.length > 0;
      const hasSocial = socialLinks.length > 0;

      if (hasEmail) {
        emailsMap.set(bizKey, emails);
        _gmapsUpdateCardEmails(biz, emails);
      }
      if (hasPhone) {
        _gmapsUpdateCardPhones(biz, phones, { fromWebsite: true });
      }
      if (hasSocial) {
        const _existS = socialsMap.get(bizKey) || [];
        const _seenS  = new Set(_existS.map(s => s.platform));
        socialsMap.set(bizKey, [..._existS, ...socialLinks.filter(s => !_seenS.has(s.platform))]);
        _gmapsUpdateCardSocials(biz, socialLinks, { fromWebsite: true });
      }

      _markGmapsWebsiteEnriched(biz, { hasEmail, hasPhone, hasSocial });
    }

    function _updateCrawlBar() {
      const pct = totalPagesEst > 0 ? Math.min(100, Math.round((totalPagesDone / totalPagesEst) * 100)) : 0;
      if (crawlFill)  crawlFill.style.width  = pct + '%';
      if (crawlPct)   crawlPct.textContent   = pct + '%';
      if (crawlLabel) crawlLabel.textContent  =
        `Crawling websites · ${sitesDone} / ${websiteJobs.length} sites · ${totalPagesDone} pages · ${_gmapsSeenEmails.size} emails`;
    }

    async function _isDeepScanEnabled() {
      if (deepScanCap <= 0) return false;
      return new Promise(resolve => {
        chrome.storage.local.get([cfg.DEEP_SCAN_STORAGE_KEY || 'le_deep_scan'], data => {
          resolve(!!data[cfg.DEEP_SCAN_STORAGE_KEY || 'le_deep_scan']);
        });
      });
    }

    async function _fetchOneSite(url) {
      const normKey = _normalizeWebsiteUrl(url);
      if (crawlCache.has(normKey)) return crawlCache.get(normKey);

      const deepScanOn = await _isDeepScanEnabled();
      const useDeep = deepScanOn && _gmapsDeepScanUsed < deepScanCap;

      const bulk = new BulkExtractor({
        scanSettings,
        deepScanEnabled: useDeep,
        conditionalDeepScan: true,
        blacklist: [
          ...(window.DEFAULT_BLACKLIST_DOMAINS || []),
          ...(_gmapsUserEmail ? [_gmapsUserEmail] : []),
        ],
        onUrlProgress: (info) => {
          if (info.pagesScanned != null) {
            totalPagesDone = Math.max(totalPagesDone, info.pagesScanned);
            _updateCrawlBar();
          }
        },
      });

      const result = await bulk._fetchAndExtract(url, {
        pageConcurrency: PAGE_CONCURRENCY,
        abortCheck: () => _gmapsAbortPending,
      });

      if (useDeep) _gmapsDeepScanUsed += 1;

      crawlCache.set(normKey, result);
      return result;
    }

    async function _runParallelPhase3() {
      const uniqueUrls = [...new Set(websiteJobs.map(j => j.url))];
      const chunks = [];
      for (let i = 0; i < uniqueUrls.length; i += CONCURRENCY) {
        chunks.push(uniqueUrls.slice(i, i + CONCURRENCY));
      }

      for (const chunk of chunks) {
        if (_gmapsAbortPending) break;
        await Promise.all(chunk.map(async url => {
          const result = await _fetchOneSite(url);
          if (result?.pagesScanned) {
            totalPagesEst += Math.max(0, (result.pagesScanned || 1) - 1);
          }
          sitesDone++;
          _setGmapsBar(Math.round(88 + (sitesDone / uniqueUrls.length) * 12));
          if (emailText) emailText.textContent =
            `${sitesDone} / ${uniqueUrls.length} sites crawled · ${_gmapsSeenEmails.size} emails found`;
          websiteJobs.filter(j => j.url === url || j.norm === _normalizeWebsiteUrl(url))
            .forEach(j => _applyCrawlResult(j.biz, result));
        }));
      }
    }

    _runParallelPhase3().then(() => {
      _finaliseGmapsDone(_gmapsQuotaStopped);
      _saveGmapsToHistory(emailsMap, socialsMap);
    }).catch(() => {
      _finaliseGmapsDone(_gmapsQuotaStopped);
      _saveGmapsToHistory(emailsMap, socialsMap);
    });
  }

  // ── Message listener for Maps progress ───────────────────
  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg.type?.startsWith('GMAPS_')) return;
    if (_gmapsQuotaStopped && msg.type !== 'GMAPS_DONE') return;
    _resetGmapsWatchdog(); // reset on every message so watchdog only fires on true silence

    if (msg.type === 'GMAPS_PROGRESS') {
      const phase = msg.phase;
      if (phase === 'scrolling') {
        _setGmapsPhase('Loading results…');
        _setGmapsCounter(msg.count || 0, 0);
        _setGmapsBar(10);
      } else if (phase === 'scroll_retry') {
        _setGmapsPhase(`Google is slow — retrying scroll (${msg.attempt || 1})…`);
        _setGmapsCounter(msg.count || 0, 0);
      } else if (phase === 'extracting') {
        const pct = msg.total > 0 ? Math.round((msg.current / msg.total) * 80) + 10 : 10;
        _setGmapsPhase(`Extracting ${msg.current || 0} / ${msg.total || 0}…`);
        _setGmapsCounter(msg.current || 0, msg.total || 0);
        _setGmapsBar(pct);
        if (msg.name) {
          _gmapsUpsertRow({ name: msg.name, category: '' }, 'processing');
        }
      } else if (phase === 'cap_warning') {
        const cap = window.Config?.getGmapsClickCap?.(_gmapsUnlimited) ?? 50;
        showToast(`${msg.skipped} businesses skipped (detail fallback capped at ${cap}) — data from main listing only`);
      }
      return;
    }

    if (msg.type === 'GMAPS_RESULT') {
      if (_gmapsQuotaStopped) return;
      const b = msg.business;
      if (b) {
        b._idx = msg.index;
        if (b.email && _isGmapsNoiseEmail(b.email)) delete b.email;
        const existing = _gmapsResults.find(r => r._idx === msg.index);
        if (existing) {
          _gmapsMergeIntoExisting(existing, b);
        } else {
          _consumeGmapsBusinessQuota((allowed, atLimit) => {
            if (!allowed) {
              _stopGmapsForQuota();
              return;
            }
            _gmapsResults.push(b);
            _gmapsUpsertRow(b, 'done');
            if (atLimit) _stopGmapsForQuota();
          });
        }
      }
      return;
    }

    // GMAPS_SUPPLEMENT — click-fallback supplement: merge into existing result
    if (msg.type === 'GMAPS_SUPPLEMENT') {
      if (_gmapsQuotaStopped) return;
      const b = msg.business;
      if (b) {
        const existing = _gmapsResults.find(r => r._idx === msg.index);
        if (existing) _gmapsMergeIntoExisting(existing, b);
      }
      return;
    }

    if (msg.type === 'GMAPS_ERROR') {
      _clearGmapsWatchdog();
      if (btnMapsAbort) btnMapsAbort.style.display = 'none';
      if (progressWrap) progressWrap.style.display = 'none';
      _showGmapsError(msg.error || 'Error', '');
      return;
    }

    if (msg.type === 'GMAPS_DONE') {
      if (_gmapsPostExtractStarted) return;
      _gmapsResults = (msg.results && msg.results.length) ? msg.results : _gmapsResults;
      _runGmapsPostExtract();
    }
  });

  // ── Finalise done state ───────────────────────────────────
  function _finaliseGmapsDone(quotaLimited) {
    if (progressWrap) progressWrap.style.display = 'none';
    if (emailRow)     emailRow.style.display = 'none';
    if (crawlWrap)    crawlWrap.style.display = 'none';
    _setGmapsBar(100);
    if (scanBottom) scanBottom.style.display = '';
    if (cardsWrap)  cardsWrap.style.display  = 'flex';
    _updateGmapsSelCount();
    _syncZbWidgetVisibility();

    const total = cardsWrap ? cardsWrap.querySelectorAll('.le-card').length : _gmapsResults.length;
    if (quotaLimited) {
      showToast(`Done — ${total} business${total !== 1 ? 'es' : ''} saved (monthly limit reached)`);
    } else {
      showToast(`Done — ${total} business${total !== 1 ? 'es' : ''} extracted`);
    }
  }

  // ── Save to history ───────────────────────────────────────
  function _saveGmapsToHistory(emailsMap, socialsMap) {
    if (!_gmapsResults.length) return;
    socialsMap = socialsMap || new Map();
    const now = new Date().toISOString();
    const contacts = [];

    _gmapsResults.forEach(b => {
      const _bizKey        = b._idx !== undefined ? b._idx : b.name;
      let emails = _filterGmapsEmails(emailsMap.get(_bizKey) || emailsMap.get(b.name) || []);
      if (!emails.length && b.email && !_isGmapsNoiseEmail(b.email)) {
        emails = [{ email: b.email }];
      }
      const _mapsSocials   = b.socialLinks || [];
      const _webSocials    = socialsMap.get(_bizKey) || socialsMap.get(b.name) || [];
      const _seenSocPlat   = new Set(_mapsSocials.map(s => s.platform));
      const socials        = [..._mapsSocials, ..._webSocials.filter(s => !_seenSocPlat.has(s.platform))];
      emails.forEach(e => {
        contacts.push({
          email: e.email, phone: b.phone || '',
          sourceUrl: b.website || '',
          sourceType: 'Google Maps',
          verificationStatus: 'unverified', feedbackStatus: '',
          dateExtracted: now, socialLinks: socials,
          address: b.address || '',
          businessName: b.name || '',
          gmapsData: { name: b.name },
        });
      });
      if (!emails.length && (b.phone || b.name)) {
        contacts.push({
          email: '', phone: b.phone || '',
          sourceUrl: b.website || '',
          sourceType: 'Google Maps',
          verificationStatus: '', feedbackStatus: '',
          dateExtracted: now, socialLinks: socials,
          address: b.address || '',
          businessName: b.name || '',
          gmapsData: { name: b.name },
        });
      }
    });

    if (!contacts.length) return;

    const gmapsSessionId = 'gmaps_' + (crypto.randomUUID?.() || (Date.now() + '_' + Math.random().toString(36).substr(2, 9)));
    _lastHistorySessionId = gmapsSessionId;
    const session = {
      id:        gmapsSessionId,
      createdAt: now,
      name:      'Google Maps — ' + _gmapsResults.length + ' businesses',
      type:      'gmaps',
      contacts,
      stats: _computeContactStats(contacts),
    };

    _appendSession(session);
  }

  return { initQuota };
})();
