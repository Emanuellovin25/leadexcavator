/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — popup/modules/csv-bulk.js
   CSV upload, BulkExtractor UI, quota, resume banner
═══════════════════════════════════════════════════════════ */

'use strict';

window.CsvBulk = (() => {
  const FREE_BULK_MONTH_LIMIT = window.Config?.FREE_BULK_MONTH_LIMIT ?? 10;

  const dropzone = document.getElementById('dropzone');
  const csvInput = document.getElementById('csv-file-input');

  let _csvAllSelected = false;

/** Update CSV results selection count label and delete button visibility */
function _updateCsvSelCount() {
  const selected = document.querySelectorAll('#csv-cards-wrap .le-card.is-checked').length;
  const label = document.getElementById('csv-sel-count-label');
  if (label) label.textContent = selected > 0 ? `${selected} selected` : '';
  const delBtn = document.getElementById('btn-csv-delete-selected');
  if (delBtn) delBtn.classList.toggle('vis', selected > 0);
}

// ─── CSV Results Select / Delete / Download ───────────────

document.getElementById('btn-csv-select-all')?.addEventListener('click', () => {
  const csvCards   = document.querySelectorAll('#csv-cards-wrap .le-card');
  const allChecked = Array.from(csvCards).every(c => c.classList.contains('is-checked'));
  _csvAllSelected  = !allChecked;
  csvCards.forEach(card => {
    const chk = card.querySelector('.le-card-chk');
    if (chk) chk.classList.toggle('on', _csvAllSelected);
    card.classList.toggle('is-checked', _csvAllSelected);
  });
  const btn = document.getElementById('btn-csv-select-all');
  if (btn) btn.textContent = _csvAllSelected ? 'Deselect all' : 'Select all';
  _updateCsvSelCount();
});

document.getElementById('btn-csv-delete-selected')?.addEventListener('click', () => {
  const selected = document.querySelectorAll('#csv-cards-wrap .le-card.is-checked');
  if (!selected.length) { showToast('No cards selected'); return; }
  const count = selected.length;
  selected.forEach(card => card.remove());
  _csvAllSelected = false;
  const btn = document.getElementById('btn-csv-select-all');
  if (btn) btn.textContent = 'Select all';
  _updateCsvSelCount();
  const remaining = document.querySelectorAll('#csv-cards-wrap .le-card').length;
  if (remaining === 0) {
    document.getElementById('csv-scan-bottom').style.display = 'none';
    document.getElementById('csv-cards-wrap').style.display = 'none';
  }
  showToast(`${count} contact${count !== 1 ? 's' : ''} deleted`);
});

document.getElementById('btn-csv-download')?.addEventListener('click', () => {
  // Respect selection: if any cards are checked, export only those.
  // Otherwise export every card remaining in the wrap (deleted cards are
  // already gone from the DOM, so deletions are automatically reflected).
  const selectedCards = document.querySelectorAll('#csv-cards-wrap .le-card.is-checked');
  const { emailContacts, phoneContacts } = selectedCards.length > 0
    ? _collectContactsFromDOM(selectedCards)       // selection export
    : _collectContactsFromDOM('#csv-cards-wrap');  // all-results export

  if (!emailContacts.length && !phoneContacts.length) { showToast('No contacts to export'); return; }

  window.ExportUI.openDownloadWithContacts(emailContacts, phoneContacts);
});
// ─── Bulk CSV state ───────────────────────────────────────
let _bulkExtractor     = null;   // active BulkExtractor instance
let _bulkFilename      = '';     // current CSV filename
let _bulkUrls          = [];     // all URLs loaded from CSV
let _bulkContacts      = [];     // accumulated contacts across all processed URLs
let _bulkQuotaStopped  = false;  // true when Free monthly URL cap hit mid-run
let _bulkQuotaChain    = Promise.resolve(); // serializes quota consumption (parallel batches)
let _bulkPendingForResume = null; // remaining URLs saved when quota stops mid-run
let _bulkScanSettings  = null;   // shared scan mode caps (Faza 7)
let _bulkDeepScan      = false;
let _bulkTotalUrls     = 0;
let _bulkUrlsCompleted = 0;

/** Shared scan depth — same as Scan Page (le_scan_mode via Config.resolveActiveScanMode). */
function _resolveBulkScanSettings() {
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

function _getBulkDeepScanEnabled() {
  const storageKey = window.Config?.DEEP_SCAN_STORAGE_KEY || 'le_deep_scan';
  return new Promise(resolve => {
    _storageGet([storageKey], data => resolve(data[storageKey] === true));
  });
}

/** Incremental card refresh while a single URL is still crawling (Faza 7.10). */
function _csvUpdateCardIncremental(url, partialResult) {
  const safeId = _csvCardId(url);
  const oldEl  = document.getElementById(safeId);
  if (!oldEl || oldEl.dataset.csvState === 'locked') return;

  const emails = partialResult.emails || [];
  const phones = partialResult.phones || [];
  if (!emails.length && !phones.length) return;

  const newCard = _buildContactCard({
    emails:        emails.map(e => ({ email: e.email || e })),
    phones:        phones.map(p => typeof p === 'object' ? (p.phone || '') : p),
    socialLinks:   partialResult.socialLinks || [],
    businessName:  _hostnameFromUrl(url),
    sourceUrl:     url,
    sourceType:    'Website',
    dateExtracted: new Date().toISOString(),
    leadScore:     partialResult.leadScore ?? null,
    techStack:     partialResult.techStack || [],
    contactPages:  partialResult.contactPages || [],
  }, 'csv');
  newCard.id = safeId;
  newCard.dataset.csvState = 'scanning';
  if (oldEl.classList.contains('is-checked')) {
    newCard.classList.add('is-checked');
    const chk = newCard.querySelector('.le-card-chk');
    if (chk) chk.classList.add('on');
  }
  const brief = newCard.querySelector('.le-card-brief');
  if (brief) {
    brief.innerHTML = '<span class="url-row-spinner" style="display:inline-block;vertical-align:middle;margin-right:6px"></span>Scanning…';
  }
  oldEl.replaceWith(newCard);
  bindFeedbackRow(newCard);
}

/**
 * Central CSV handler — called from both click-to-browse and drag-drop.
 * Enforces Free Plan monthly upload quota and per-file row limit.
 * After loading, automatically starts BulkExtractor processing.
 */
function _handleCsvFile(file) {
  if (!file || !file.name.toLowerCase().endsWith('.csv')) {
    showErrorToast('Please select a valid .csv file');
    return;
  }

  const _subKeys = window.Subscription.STORAGE_KEYS.concat(['le_bulk_urls', 'le_bulk_month', 'le_blacklist']);
  _storageGet(_subKeys, data => {
    const { hasAccess: unlimited } = window.Subscription.computeAccess(data);
    const month     = _getCurrentMonth();
    const count     = data.le_bulk_month === month
      ? parseInt(data.le_bulk_urls || 0, 10)
      : 0;

    // Block free users who have hit the monthly bulk URL cap
    if (!unlimited && count >= FREE_BULK_MONTH_LIMIT) {
      _showBulkLimitPrompt(count);
      applyBulkLimitLockout(true);
      return;
    }

    const blacklist = data.le_blacklist || window.DEFAULT_BLACKLIST_DOMAINS || [];

    const reader = new FileReader();
    reader.onload = evt => {
      // Strip UTF-8 BOM (common in Excel CSV exports on Windows)
      let text = evt.target ? evt.target.result || '' : '';
      if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);

      // Auto-detect delimiter: TSV (tab) or CSV (comma)
      const _firstLine = text.split('\n')[0] || '';
      const _delim = _firstLine.includes('\t') ? '\t' : ',';

      // Parse URLs: take only the first column, handle quoted fields, skip blanks
      let lines = text.split('\n')
        .map(function(l) {
          l = l.trim();
          if (!l) return '';
          // Handle quoted first field: "https://example.com,extra",other...
          if (l.charAt(0) === '"') {
            const closeQuote = l.indexOf('"', 1);
            return closeQuote > 0 ? l.slice(1, closeQuote).trim() : l.replace(/^"|"$/g, '').trim();
          }
          return l.split(_delim)[0].trim();
        })
        .filter(function(l) { return l.length > 0; });

      // Drop header row if first line has no dot or protocol (looks like a label)
      if (lines.length > 1 && !/^https?:\/\/|[\w-]+\.[\w]{2,}/.test(lines[0])) {
        lines.shift();
      }

      // Deduplicate URLs (preserves order, removes exact duplicates)
      const _seenUrls = new Set();
      lines = lines.filter(function(u) {
        const key = u.toLowerCase().replace(/\/+$/, '');
        if (_seenUrls.has(key)) return false;
        _seenUrls.add(key);
        return true;
      });

      const allUrls = lines;

      if (!allUrls.length) {
        showErrorToast('No valid URLs found in CSV');
        return;
      }

      // For free users: cap to remaining monthly budget; rest shown as locked
      // For unlimited: process everything
      let urls              = allUrls;
      let paywallRemaining  = 0;
      let lockedUrls        = [];
      const remaining       = Math.max(0, FREE_BULK_MONTH_LIMIT - count);
      if (!unlimited && allUrls.length > remaining) {
        paywallRemaining = allUrls.length - remaining;
        urls             = allUrls.slice(0, remaining);
        lockedUrls       = allUrls.slice(remaining);
      }

      // Store state (full list for file info, limited list for actual processing)
      _bulkFilename = file.name;
      _bulkUrls     = allUrls;
      _bulkContacts = [];

      // Show file bar
      const fileBar    = document.getElementById('csv-file-bar');
      const filenameEl = document.querySelector('.csv-filename');
      const rowcountEl = document.querySelector('.csv-rowcount');
      if (fileBar)    fileBar.classList.add('visible');
      if (filenameEl) filenameEl.textContent = file.name;
      if (rowcountEl) rowcountEl.textContent = allUrls.length.toLocaleString() + ' URLs loaded';
      if (dropzone)   dropzone.style.display = 'none';

      document.getElementById('partial-export-wrap')?.style.setProperty('display', 'none');
      const urlListEl = document.getElementById('url-list');
      if (urlListEl) { urlListEl.innerHTML = ''; urlListEl.style.display = 'none'; }
      _csvPreRenderPending(urls, lockedUrls);

      if (paywallRemaining > 0) {
        showToast('Processing ' + urls.length + ' of ' + allUrls.length + ' URLs — ' + paywallRemaining + ' locked until you upgrade to PRO');
      } else {
        showToast(urls.length.toLocaleString() + ' URLs loaded — starting extraction…');
      }

      // URL quota is tracked per-URL in real-time inside _startBulkExtraction

      // Auto-start bulk extraction (passes remaining count for paywall)
      _startBulkExtraction(urls, blacklist, paywallRemaining);
    };
    reader.onerror = () => showErrorToast('Could not read file');
    reader.readAsText(file);
  });
}

/**
 * Run BulkExtractor over a URL list, updating progress UI in real time.
 * On completion writes results to le_history and fires BULK_CSV_COMPLETE.
 */
async function _startBulkExtraction(urls, blacklist, paywallRemaining) {
  paywallRemaining = paywallRemaining || 0;
  if (!window.BulkExtractor) {
    showErrorToast('Extractor not loaded — please reload the extension');
    return;
  }

  _bulkQuotaStopped = false;
  _bulkQuotaChain   = Promise.resolve();
  _bulkPendingForResume = null;
  _bulkScanSettings = await _resolveBulkScanSettings();
  _bulkDeepScan = await _getBulkDeepScanEnabled();
  _bulkTotalUrls = urls.length;
  _bulkUrlsCompleted = 0;

  // Abort any in-flight extraction
  if (_bulkExtractor) {
    _bulkExtractor.abort();
    _bulkExtractor = null;
  }

  const progressWrap = document.getElementById('bulk-progress-wrap');
  const counterEl    = document.querySelector('#bulk-progress-wrap .bulk-counter');
  const etaEl        = document.querySelector('#bulk-progress-wrap .bulk-eta');
  const barFill      = document.querySelector('#bulk-progress-wrap .bulk-bar-fill');
  const partialWrap  = document.getElementById('partial-export-wrap');
  const stopBtn      = document.getElementById('btn-csv-stop');

  if (progressWrap) progressWrap.style.display = '';
  if (partialWrap)  partialWrap.style.display  = 'none';
  if (stopBtn)      stopBtn.style.display       = '';

  _bulkExtractor = new window.BulkExtractor({
    blacklist,
    scanSettings: _bulkScanSettings,
    deepScanEnabled: _bulkDeepScan,
    onUrlProgress(info) {
      if (_bulkQuotaStopped || _bulkExtractor?._aborted) return;
      if (info.results) {
        _csvUpdateCardIncremental(info.url, {
          ...info.results,
          contactPages: info.relevantPages,
        });
      }
      const counterElLive = document.querySelector('#bulk-progress-wrap .bulk-counter');
      const barFillLive   = document.querySelector('#bulk-progress-wrap .bulk-bar-fill');
      const etaElLive     = document.querySelector('#bulk-progress-wrap .bulk-eta');
      if (!counterElLive || !info.urlIndex) return;
      const urlIdx = info.urlIndex - 1;
      const pageEst = Math.max(1, info.pageTotalEstimate || 1);
      const pageDone = Math.min(info.pagesScanned || 0, pageEst);
      const urlFrac = pageDone / pageEst;
      const overallPct = _bulkTotalUrls > 0
        ? Math.round(((urlIdx + urlFrac) / _bulkTotalUrls) * 100)
        : 0;
      if (barFillLive) barFillLive.style.width = `${Math.min(99, overallPct)}%`;
      counterElLive.textContent = `${urlIdx + 1} / ${_bulkTotalUrls} URLs · page ${pageDone}/${pageEst}`;
      if (etaElLive) etaElLive.textContent = info.phase === 'deep' ? 'Deep scan…' : 'Crawling site…';
    },
  });
  _bulkContacts  = [];
  const _csvResultsMap = new Map();

  // Pre-load history so DuplicateDetector can flag cross-session duplicates live
  let _dedupExistingSessions = [];
  if (window.DuplicateDetector) {
    try {
      await new Promise(resolve => {
        chrome.storage.local.get(['le_history'], data => {
          const hist = data.le_history || { sessions: [] };
          _dedupExistingSessions = Array.isArray(hist.sessions) ? hist.sessions : [];
          resolve();
        });
      });
    } catch (_) {}
  }
  let _bulkDupCount = 0;

  const total     = urls.length;
  const startTime = Date.now();

  const _progressDateStr = new Date().toISOString();

  const results = await _bulkExtractor.processUrls(urls, function(progress) {
    const done      = progress.current;
    const pct       = total > 0 ? Math.round((done / total) * 100) : 0;
    const elapsedMs = Date.now() - startTime;
    const msPerUrl  = done > 0 ? elapsedMs / done : 0;
    const remaining = total - done;
    const etaSec    = msPerUrl > 0 ? Math.round((remaining * msPerUrl) / 1000) : 0;

    if (progress.phase !== 'url_progress') {
      if (counterEl) counterEl.textContent = done.toLocaleString() + ' / ' + total.toLocaleString() + ' URLs processed';
      if (barFill && progress.phase === 'url_done') barFill.style.width = pct + '%';
      if (etaEl) {
        etaEl.textContent = (etaSec > 0 && done < total)
          ? (etaSec < 60 ? '~' + etaSec + 's left' : '~' + Math.ceil(etaSec / 60) + ' min left')
          : (progress.status === 'done' ? 'Done' : '');
      }
    }

    saveBulkProgress(done, total, _bulkFilename, urls.slice(done));

    if (progress.phase === 'scanning' && progress.currentUrl) {
      _csvUpdateCardScanning(progress.currentUrl);
    }

    if (progress.phase === 'url_done' && progress.completedUrl && progress.completedResult) {
      if (_bulkQuotaStopped) return;

      const rawUrl = progress.completedUrl;
      const r      = progress.completedResult;

      _consumeBulkUrlQuota(function(allowed, atLimit) {
        if (_bulkQuotaStopped) return;

        if (!allowed) {
          _stopBulkForQuota(paywallRemaining, urls.slice(progress.current));
          return;
        }

        _csvUpdateCardDone(rawUrl, r);
        _csvResultsMap.set(rawUrl, r);

        const bulkSocialLinks = r.socialLinks || [];
        const _bizName = r.businessName || _hostnameFromUrl(rawUrl);
        const _newContacts = [];
        (r.emails || []).forEach(function(e) {
          _newContacts.push({
            email: e.email || '', phone: '',
            sourceUrl: rawUrl, sourceType: 'Website',
            verificationStatus: 'unverified', feedbackStatus: '',
            dateExtracted: _progressDateStr,
            socialLinks: bulkSocialLinks,
            businessName: _bizName,
          });
        });
        (r.phones || []).forEach(function(p) {
          _newContacts.push({
            email: '', phone: p.phone || p,
            sourceUrl: rawUrl, sourceType: 'Website',
            verificationStatus: 'unverified', feedbackStatus: '',
            dateExtracted: _progressDateStr,
            socialLinks: bulkSocialLinks,
            businessName: _bizName,
          });
        });
        if (window.DuplicateDetector && _newContacts.length) {
          const _syntheticSeen = { id: '_bulk_current_', name: 'current scan', contacts: _bulkContacts };
          window.DuplicateDetector.annotateBulkContacts(
            _newContacts, [_syntheticSeen].concat(_dedupExistingSessions)
          );
          _newContacts.forEach(function(c) { if (c.isDuplicate) _bulkDupCount++; });
        }
        _newContacts.forEach(function(c) { _bulkContacts.push(c); });

        if (atLimit) {
          _stopBulkForQuota(paywallRemaining, urls.slice(progress.current));
        }
      });
    }
  });

  await _bulkQuotaChain;

  if (stopBtn) stopBtn.style.display = 'none';

  const totalContacts = _bulkContacts.length;
  const wasAborted = _bulkExtractor && _bulkExtractor.progress?.status === 'aborted';
  const aggregateStats = _bulkExtractor?.getAggregateFetchStats?.() || null;

  // Final progress display
  if (counterEl) counterEl.textContent = total.toLocaleString() + ' / ' + total.toLocaleString() + ' URLs processed';
  if (barFill)   barFill.style.width   = '100%';
  if (etaEl)     etaEl.textContent     = wasAborted ? 'Stopped' : 'Done';

  // Outcome toasts (Faza 7.8)
  const SF = window.ScanFeedback;
  if (SF?.buildBulkOutcomeToasts) {
    let blockedCount = 0;
    let zeroContactCount = 0;
    results.forEach(r => {
      if (r?.status === 'blocked') blockedCount++;
      else if (r && !(r.emails?.length || r.phones?.length)) zeroContactCount++;
    });
    const toasts = SF.buildBulkOutcomeToasts({
      totalUrls: total,
      blockedCount,
      zeroContactCount,
      aggregateFetchStats: aggregateStats,
      stopped: wasAborted,
    });
    toasts.forEach((t, i) => {
      setTimeout(() => {
        if (t.isError) showErrorToast(t.msg);
        else showToast(t.msg);
      }, 800 + i * 2800);
    });
  }

  // Cards were built by _csvPreRenderPending and updated live by _csvUpdateCardDone
  // as each URL completed. No full rebuild needed.
  // Any card still in pending/scanning state was skipped (e.g. blank URL after
  // trimming, or an aborted run) — mark those as done so the UI is consistent.
  // Any card still pending/scanning (e.g. blank URL) — mark aborted unless quota locked them
  document.querySelectorAll('#csv-cards-wrap .le-card').forEach(function(card) {
    if (card.dataset.csvState === 'locked') return;
    if (card.dataset.csvState === 'pending' || card.dataset.csvState === 'scanning') {
      const brief = card.querySelector('.le-card-brief');
      if (brief) { brief.textContent = 'Aborted'; brief.style.color = 'var(--text-dim)'; }
      card.dataset.csvState = 'done';
      card.style.opacity = '1';
      card.style.transform = 'translateY(0)';
      card.style.animation = 'none';
    }
  });
  const _csvBottomBar = document.getElementById('csv-scan-bottom');
  if (_csvBottomBar) _csvBottomBar.style.display = '';
  _updateCsvSelCount();

  if (_bulkQuotaStopped) {
    showToast('Done — ' + _bulkContacts.length + ' contact' + (_bulkContacts.length !== 1 ? 's' : '')
      + ' found (monthly bulk limit reached)');
  } else if (wasAborted && _bulkContacts.length > 0) {
    showToast(`Stopped — ${_bulkContacts.length} contact${_bulkContacts.length !== 1 ? 's' : ''} saved`);
  }

  // Persist to le_history (full-page history.html)
  if (_bulkContacts.length > 0) {
    const bulkSessionId = 'csv_' + (crypto.randomUUID?.() || (Date.now() + '_' + Math.random().toString(36).substr(2, 9)));
    _lastHistorySessionId = bulkSessionId;
    const session = {
      id:        bulkSessionId,
      createdAt: new Date().toISOString(),
      name:      _bulkFilename,
      type:      'csv',
      contacts:  _bulkContacts,
      stats: _computeContactStats(_bulkContacts),
    };
    _appendSession(session);
  }

  if (_bulkQuotaStopped && Array.isArray(_bulkPendingForResume) && _bulkPendingForResume.length > 0) {
    const processed = Math.max(0, total - _bulkPendingForResume.length);
    saveBulkProgress(processed, total, _bulkFilename, _bulkPendingForResume);
  } else {
    bulkCsvComplete(totalContacts, _bulkFilename);
    discardBulkProgress();
  }
  _bulkPendingForResume = null;
  _bulkExtractor = null;

  // Show duplicate summary toast if any were detected
  if (_bulkDupCount > 0) {
    setTimeout(function() {
      showToast(_bulkDupCount + ' duplicate' + (_bulkDupCount !== 1 ? 's' : '') + ' flagged — check History to review');
    }, 800);
  }
}

/**
 * Add or update a URL row in #url-list.
 * isFinal=false → spinner; isFinal=true → result.
 */
function _bulkUpsertRow(list, url, result, isFinal) {
  if (!list || !url) return;
  const safeId = 'br-' + url.replace(/[^a-z0-9]/gi, '_').slice(0, 60);
  let rowEl = document.getElementById(safeId);
  if (!rowEl) {
    rowEl = document.createElement('div');
    rowEl.className = 'url-row';
    rowEl.id = safeId;
    list.appendChild(rowEl);
  }

  const domain = _hostnameFromUrl(url) || url;

  if (!isFinal || !result) {
    rowEl.innerHTML =
      '<div class="url-row-left">' +
        '<span class="url-row-spinner"></span>' +
        '<span class="url-row-domain" title="' + url + '">' + domain + '</span>' +
      '</div>' +
      '<span class="url-row-status url-row-scanning">Scanning…</span>';
    return;
  }

  const emails   = (result.emails || []).length;
  const phones   = (result.phones || []).length;
  const isOk     = result.status === 'success';
  const hasData  = emails > 0 || phones > 0;

  let statusText = '', statusClass = '';
  if (isOk && hasData) {
    const parts = [];
    if (emails) parts.push(emails + ' email' + (emails !== 1 ? 's' : ''));
    if (phones) parts.push(phones + ' phone' + (phones !== 1 ? 's' : ''));
    statusText = parts.join(' · '); statusClass = 'url-row-ok';
  } else if (isOk) {
    statusText = 'No contacts'; statusClass = 'url-row-none';
  } else if (result.status === 'blocked') {
    statusText = 'Blocked'; statusClass = 'url-row-err';
  } else {
    statusText = 'Error'; statusClass = 'url-row-err';
  }

  const iconOk   = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>';
  const iconNone = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>';
  const iconErr  = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  const icon     = isOk && hasData ? iconOk : isOk ? iconNone : iconErr;
  const iconCls  = isOk && hasData ? 'icon-ok' : isOk ? 'icon-none' : 'icon-err';

  rowEl.innerHTML =
    '<div class="url-row-left">' +
      '<span class="url-row-icon ' + iconCls + '">' + icon + '</span>' +
      '<span class="url-row-domain" title="' + url + '">' + domain + '</span>' +
    '</div>' +
    '<span class="url-row-status ' + statusClass + '">' + statusText + '</span>';
}

// ─── CSV Real-time Card Rendering ────────────────────────

/** Unique DOM id for a CSV card by URL */
function _csvCardId(url) {
  return 'cbc-' + url.replace(/[^a-z0-9]/gi, '_').slice(0, 60);
}

// ─── Live URL-list (pending → processing → done/failed) ──

function _csvRowId(url) {
  return 'ulr-' + url.replace(/[^a-z0-9]/gi, '_').slice(0, 60);
}

/** Render all URLs as pending rows in #url-list IMMEDIATELY on CSV load */
function _csvBuildPendingList(urls) {
  const list   = document.getElementById('url-list');
  const bottom = document.getElementById('csv-scan-bottom');
  if (!list) return;
  list.innerHTML = '';
  list.style.display = '';
  if (bottom) bottom.style.display = '';
  urls.forEach(function(url) {
    const domain = _hostnameFromUrl(url) || url;
    const row = document.createElement('div');
    row.className = 'url-row';
    row.id = _csvRowId(url);
    row.dataset.url = url;
    row.innerHTML =
      '<div class="url-row-left">' +
        '<span class="url-row-icon" style="color:var(--text-dim);font-size:14px;line-height:1">·</span>' +
        '<span class="url-row-domain" title="' + url + '">' + domain + '</span>' +
      '</div>' +
      '<span class="url-row-status" style="color:var(--text-dim)">Pending</span>';
    list.appendChild(row);
  });
}

/** Mark a row as currently being processed */
function _csvRowSetProcessing(url) {
  const row = document.getElementById(_csvRowId(url));
  if (!row) return;
  const icon   = row.querySelector('.url-row-icon');
  const status = row.querySelector('.url-row-status');
  if (icon)   icon.innerHTML = '<span class="url-row-spinner"></span>';
  if (status) { status.textContent = 'Processing…'; status.className = 'url-row-status url-row-scanning'; }
}

/** Mark a row as completed or failed with result data */
function _csvRowSetDone(url, result) {
  const row = document.getElementById(_csvRowId(url));
  if (!row) return;
  const emails   = (result.emails || []).length;
  const phones   = (result.phones || []).length;
  const isOk     = result.status !== 'error' && result.status !== 'blocked';
  const hasData  = emails > 0 || phones > 0;
  const icon     = row.querySelector('.url-row-icon');
  const status   = row.querySelector('.url-row-status');
  const iconOk   = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>';
  const iconNone = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>';
  const iconErr  = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  if (icon) {
    icon.innerHTML  = isOk && hasData ? iconOk : isOk ? iconNone : iconErr;
    icon.className  = 'url-row-icon ' + (isOk && hasData ? 'icon-ok' : isOk ? 'icon-none' : 'icon-err');
    icon.style.color = '';
    icon.style.fontSize = '';
  }
  if (status) {
    if (!isOk) {
      status.textContent = result.status === 'blocked' ? 'Blocked' : 'Error';
      status.className   = 'url-row-status url-row-err';
    } else if (!hasData) {
      status.textContent = 'No contacts';
      status.className   = 'url-row-status url-row-none';
    } else {
      const parts = [];
      if (emails) parts.push(emails + ' email' + (emails !== 1 ? 's' : ''));
      if (phones) parts.push(phones + ' phone' + (phones !== 1 ? 's' : ''));
      status.textContent = parts.join(' · ');
      status.className   = 'url-row-status url-row-ok';
    }
  }
}

/**
 * Pre-render processable URLs as pending cards and locked URLs as blocked cards.
 */
function _csvPreRenderPending(urls, lockedUrls) {
  lockedUrls = lockedUrls || [];
  const wrap   = document.getElementById('csv-cards-wrap');
  const bottom = document.getElementById('csv-scan-bottom');
  if (!wrap) return;
  wrap.innerHTML = '';
  _csvAllSelected = false;
  wrap.style.display = 'flex';
  if (bottom) bottom.style.display = '';
  urls.forEach(function(url) {
    const card = _csvBuildPendingCard(url);
    card.style.opacity = '1';
    card.style.transform = 'translateY(0)';
    wrap.appendChild(card);
  });
  lockedUrls.forEach(function(url) {
    wrap.appendChild(_csvBuildLockedCard(url));
  });
  _updateCsvSelCount();
}

/**
 * Build a "pending / waiting" card for a URL (before scanning starts).
 */
function _csvBuildPendingCard(url) {
  const domain = _hostnameFromUrl(url) || url;
  const el = document.createElement('div');
  el.className = 'le-card';
  el.id = _csvCardId(url);
  el.dataset.sourceUrl = url;
  el.dataset.csvState  = 'pending';
  el.innerHTML =
    '<div class="le-card-head">' +
      '<div class="le-card-chk"></div>' +
      '<div class="le-card-info">' +
        '<div class="le-card-name">' + domain + '</div>' +
        '<div class="le-card-brief" style="color:var(--text-dim)">Waiting…</div>' +
      '</div>' +
    '</div>';
  _csvBindCardChk(el);
  return el;
}

/** Locked card for URLs blocked by Free monthly quota (not processed). */
function _csvBuildLockedCard(url) {
  const domain = _hostnameFromUrl(url) || url;
  const el = document.createElement('div');
  el.className = 'le-card le-card-locked';
  el.id = _csvCardId(url);
  el.dataset.sourceUrl = url;
  el.dataset.csvState  = 'locked';
  el.innerHTML =
    '<div class="le-card-head">' +
      '<div class="le-card-chk"></div>' +
      '<div class="le-card-info">' +
        '<div class="le-card-name">' + domain + '</div>' +
        '<div class="le-card-brief">Locked — monthly limit reached · PRO unlocks your full pipeline</div>' +
      '</div>' +
    '</div>';
  return el;
}

/** Mark pending/scanning cards as locked when quota stops mid-run. Returns count updated. */
function _csvMarkRemainingAsLocked() {
  let count = 0;
  document.querySelectorAll('#csv-cards-wrap .le-card').forEach(function(card) {
    const state = card.dataset.csvState;
    if (state !== 'pending' && state !== 'scanning') return;
    const url = card.dataset.sourceUrl;
    if (!url) return;
    const locked = _csvBuildLockedCard(url);
    if (card.classList.contains('is-checked')) {
      locked.classList.add('is-checked');
      const chk = locked.querySelector('.le-card-chk');
      if (chk) chk.classList.add('on');
    }
    card.replaceWith(locked);
    count += 1;
  });
  return count;
}

/**
 * Stop bulk extraction when Free monthly URL quota is exhausted.
 * @param {number} paywallLocked  URLs locked at upload (beyond monthly cap)
 * @param {string[]} [pendingUrls] Remaining URLs in current run (for resume next month)
 */
function _stopBulkForQuota(paywallLocked, pendingUrls) {
  if (_bulkQuotaStopped) return;
  _bulkQuotaStopped = true;

  if (_bulkExtractor) _bulkExtractor.abort();

  _csvMarkRemainingAsLocked();

  if (Array.isArray(pendingUrls) && pendingUrls.length > 0) {
    _bulkPendingForResume = pendingUrls;
    try { chrome.storage.local.set({ le_bulk_pending_urls: pendingUrls }); } catch (_) {}
  }

  const saved = _bulkContacts.length;
  showErrorToast(
    saved > 0
      ? `Found ${saved} contact${saved !== 1 ? 's' : ''} from your Free batch — PRO unlocks unlimited bulk CSV for your pipeline`
      : `Monthly bulk limit (${FREE_BULK_MONTH_LIMIT} URLs) reached — PRO builds your full lead pipeline`
  );

  window.QuotaUX?.onBlockedAction('csv');
  applyBulkLimitLockout(true);
}

/**
 * Update a card to "scanning" state (show spinner).
 */
function _csvUpdateCardScanning(url) {
  const el = document.getElementById(_csvCardId(url));
  if (!el) return;
  el.dataset.csvState = 'scanning';
  // Ensure visible (animation may still be running)
  el.style.opacity = '1';
  el.style.transform = 'translateY(0)';
  el.style.animation = 'none';
  const brief = el.querySelector('.le-card-brief');
  if (brief) {
    brief.style.color = '';
    brief.innerHTML = '<span class="url-row-spinner" style="display:inline-block;vertical-align:middle;margin-right:6px"></span>Scanning…';
  }
}

/**
 * Update a card when its URL has finished scanning.
 * Cards with contacts → full expandable dropdown.
 * Cards without contacts / errors → simple status row.
 */
function _csvUpdateCardDone(url, result) {
  const safeId = _csvCardId(url);
  const oldEl  = document.getElementById(safeId);
  if (!oldEl) return;

  const emails      = result.emails || [];
  const phones      = result.phones || [];
  const hasContacts = emails.length > 0 || phones.length > 0;

  if (hasContacts) {
    const newCard = _buildContactCard({
      emails:        emails.map(function(e) { return { email: e.email }; }),
      phones:        phones.map(function(p) { return typeof p === 'object' ? (p.phone || '') : p; }),
      socialLinks:   result.socialLinks || [],
      businessName:  _hostnameFromUrl(url),
      sourceUrl:     url,
      sourceType:    'Website',
      dateExtracted: new Date().toISOString(),
      leadScore:     result.leadScore  ?? null,
      techStack:     result.techStack  || [],
      contactPages:  result.contactPages || [],
    }, 'csv');
    // Turn the status dot green to signal contacts were found.
    const dot = newCard.querySelector('.le-card-status');
    if (dot) { dot.classList.replace('s-grey', 's-valid'); dot.title = 'Contacts found'; }
    newCard.id = safeId;
    newCard.dataset.csvState = 'done';
    // Preserve selection state
    if (oldEl.classList.contains('is-checked')) {
      newCard.classList.add('is-checked');
      const chk = newCard.querySelector('.le-card-chk');
      if (chk) chk.classList.add('on');
    }
    newCard.classList.add('card-in');
    oldEl.replaceWith(newCard);
    bindFeedbackRow(newCard);
  } else {
    // No contacts: update text in place (card stays visible via card-in class)
    oldEl.dataset.csvState = 'done';
    const brief = oldEl.querySelector('.le-card-brief');
    if (brief) {
      const isBlocked = result.status === 'blocked';
      const isError   = result.status === 'error';
      const txt   = isBlocked ? 'Blocked' : isError ? 'Error' : 'No contacts found';
      const color = (isBlocked || isError) ? 'var(--accent)' : 'var(--text-dim)';
      brief.innerHTML = txt;
      brief.style.color = color;
    }
    // Ensure card stays visible after animation completes
    oldEl.style.opacity = '1';
    oldEl.style.transform = 'translateY(0)';
    oldEl.style.animation = 'none';
  }
  _updateCsvSelCount();
}

/** Bind checkbox on a CSV pending card (calls _updateCsvSelCount). */
function _csvBindCardChk(el) {
  const chk = el.querySelector('.le-card-chk');
  if (!chk) return;
  chk.addEventListener('click', function(e) {
    e.stopPropagation();
    const isOn = chk.classList.toggle('on');
    el.classList.toggle('is-checked', isOn);
    if (!isOn) {
      _csvAllSelected = false;
      const btn = document.getElementById('btn-csv-select-all');
      if (btn) btn.textContent = 'Select all';
    }
    _updateCsvSelCount();
  });
}


/**
 * After bulk scan completes: hide #url-list and populate #csv-cards-wrap
 * with full expandable cards — every row gets the identical per-card
 * feedback dropdown that Manual Scan cards have.
 */
function _csvBuildAllResultCards(urls, resultsMap) {
  const wrap   = document.getElementById('csv-cards-wrap');
  const list   = document.getElementById('url-list');
  const bottom = document.getElementById('csv-scan-bottom');
  if (!wrap) return;

  // Swap live-list for card view
  if (list) list.style.display = 'none';
  wrap.innerHTML = '';
  _csvAllSelected = false;
  wrap.style.display = 'flex';
  if (bottom) bottom.style.display = '';

  urls.forEach(function(url) {
    const result      = resultsMap.get(url) || null;
    const emails      = result ? (result.emails || []) : [];
    const phones      = result ? (result.phones || []) : [];
    const hasContacts = emails.length > 0 || phones.length > 0;

    let card;
    if (hasContacts) {
      card = _buildContactCard({
        emails:        emails.map(function(e) { return { email: e.email }; }),
        phones:        phones.map(function(p) { return typeof p === 'object' ? (p.phone || '') : p; }),
        socialLinks:   result ? (result.socialLinks || []) : [],
        businessName:  _hostnameFromUrl(url),
        sourceUrl:     url,
        sourceType:    'Website',
        dateExtracted: new Date().toISOString(),
        leadScore:     result?.leadScore ?? null,
        techStack:     result?.techStack || [],
        contactPages:  result?.contactPages || [],
      }, 'csv');
      // _buildContactCard already binds checkbox for csv context
    } else {
      card = _csvBuildNoContactCard(url, result);
      _csvBindCardChk(card);
    }

    card.classList.add('card-in');
    wrap.appendChild(card);
    bindFeedbackRow(card);
  });

  _updateCsvSelCount();
  _syncZbWidgetVisibility();
}

/**
 * Build a result card for a URL that returned no contacts
 * (error / blocked / no-contacts-found).
 * Includes the full card body with feedback row so bindFeedbackRow works.
 */
function _csvBuildNoContactCard(url, result) {
  const domain     = _hostnameFromUrl(url) || url;
  const isBlocked  = result && result.status === 'blocked';
  const isError    = result && result.status === 'error';
  const briefTxt   = isBlocked ? 'Blocked' : isError ? 'Error' : 'No contacts found';
  const briefColor = (isBlocked || isError) ? 'var(--accent)' : 'var(--text-dim)';

  const el = document.createElement('div');
  el.className = 'le-card';
  el.dataset.sourceUrl    = url;
  el.dataset.emails       = '';
  el.dataset.phones       = '';
  el.dataset.businessName = domain;
  el.dataset.sourceType   = 'Website';
  el.dataset.dateExtracted = new Date().toISOString();

  el.innerHTML = `
    <div class="le-card-head">
      <div class="le-card-chk"></div>
      <div class="le-card-info">
        <div class="le-card-name">${domain}</div>
        <div class="le-card-brief" style="color:${briefColor}">${briefTxt}</div>
      </div>
      <span class="le-card-chev">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
      </span>
    </div>
    <div class="le-card-body">
      <div class="le-card-inner">
        ${_FEEDBACK_ROW_HTML}
      </div>
    </div>`;

  // Toggle expand / collapse on head click
  const head = el.querySelector('.le-card-head');
  head.addEventListener('click', function(e) {
    if (e.target.closest('.le-card-chk')) return;
    el.classList.toggle('expanded');
  });

  return el;
}

// ─── Stop bulk mid-run (Faza 7.11) ────────────────────────
document.getElementById('btn-csv-stop')?.addEventListener('click', () => {
  if (!_bulkExtractor) return;
  _bulkExtractor.abort();
  document.getElementById('btn-csv-stop')?.style.setProperty('display', 'none');
  showToast('Stopping bulk scan…');
});

// ─── Abort bulk when file is cleared ─────────────────────
document.getElementById('btn-csv-clear')?.addEventListener('click', function() {
  if (_bulkExtractor) {
    _bulkExtractor.abort();
    _bulkExtractor = null;
  }
  _bulkContacts = [];
  const urlListClear = document.getElementById('url-list');
  if (urlListClear) { urlListClear.innerHTML = ''; urlListClear.style.display = 'none'; }
  const progressWrap = document.getElementById('bulk-progress-wrap');
  if (progressWrap) progressWrap.style.display = 'none';
  document.getElementById('btn-csv-stop')?.style.setProperty('display', 'none');
  document.getElementById('partial-export-wrap')?.style.setProperty('display', 'none');
  document.getElementById('bulk-paywall-banner')?.remove();
  const csvCardsWrap = document.getElementById('csv-cards-wrap');
  if (csvCardsWrap) { csvCardsWrap.innerHTML = ''; csvCardsWrap.style.display = 'none'; }
  const csvBottom = document.getElementById('csv-scan-bottom');
  if (csvBottom) csvBottom.style.display = 'none';
  _csvAllSelected = false;
  const fileBar = document.getElementById('csv-file-bar');
  if (fileBar)    fileBar.classList.remove('visible');
  if (dropzone)   dropzone.style.display = '';
});

// ─── Partial export (mid-bulk) ────────────────────────────
document.getElementById('btn-partial-export')?.addEventListener('click', function() {
  if (!_bulkContacts.length) { showToast('No contacts yet'); return; }

  const emailContacts = _bulkContacts
    .filter(function(c) { return c.email; })
    .map(function(c) {
      return {
        email: c.email,
        businessName: c.businessName || _hostnameFromUrl(c.sourceUrl), sourceUrl: c.sourceUrl,
        sourceType: 'Website', verificationStatus: c.verificationStatus,
        feedbackStatus: null, dateExtracted: c.dateExtracted,
        socialLinks: c.socialLinks || [],
      };
    });
  const phoneContacts = _bulkContacts
    .filter(function(c) { return c.phone; })
    .map(function(c) {
      return { phone: c.phone, sourceUrl: c.sourceUrl, dateExtracted: c.dateExtracted, socialLinks: c.socialLinks || [] };
    });

  if (!emailContacts.length && !phoneContacts.length) { showToast('No contacts to export'); return; }

  window.ExportUI.openDownloadWithContacts(emailContacts, phoneContacts);
});


dropzone?.addEventListener('click', () => csvInput?.click());
dropzone?.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('drag-over'); });
dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));
dropzone?.addEventListener('drop', e => {
  e.preventDefault();
  dropzone.classList.remove('drag-over');
  const file = e.dataTransfer?.files?.[0];
  if (file) _handleCsvFile(file);
});

csvInput?.addEventListener('change', () => {
  const file = csvInput.files?.[0];
  if (file) _handleCsvFile(file);
  csvInput.value = ''; // reset so same file can be re-selected
});
function initQuota() {
  document.getElementById('btn-csv-goto-scan')?.addEventListener('click', () => {
    if (typeof showScreen === 'function') showScreen('screen-scan');
  });
  _storageGet(window.Subscription.STORAGE_KEYS.concat(['le_bulk_urls', 'le_bulk_month']), data => {
    const status    = window.Subscription.computeAccess(data);
    const unlimited = status.hasAccess;
    const month     = _getCurrentMonth();
    let   used      = parseInt(data.le_bulk_urls || 0, 10);

    // Reset on new calendar month
    if (data.le_bulk_month !== month) {
      used = 0;
      _storageSet({ le_bulk_urls: 0, le_bulk_month: month });
    }

    // ── Main screen plan state (badges, cards, sections) ──
    _applyMainScreenPlanState(status);

    // ── CSV screen plan chip ──────────────────────────────
    const chip = document.getElementById('csv-plan-chip');
    if (chip) {
      if (unlimited) {
        chip.textContent = 'Pro';
        chip.className   = 'csv-plan-chip chip-unlimited';
      } else {
        chip.textContent = 'Free · find your first leads';
        chip.className   = 'csv-plan-chip chip-free';
      }
    }

    // ── Unlimited badge vs. Quota bar ────────────────────
    const unlimitedBadge = document.getElementById('csv-unlimited-badge');
    if (unlimitedBadge) unlimitedBadge.style.display = unlimited ? '' : 'none';

    // ── Dropzone hint ────────────────────────────────────
    const hint = document.getElementById('dropzone-hint');
    if (hint) {
      if (unlimited) {
        hint.textContent = 'One URL per row · Unlimited rows on PRO';
        hint.className   = 'dropzone-hint hint-pro';
      } else {
        hint.textContent = 'One URL per row · 10 URLs/month on Free — find your first leads';
        hint.className   = used >= FREE_BULK_MONTH_LIMIT ? 'dropzone-hint hint-warn' : 'dropzone-hint hint-ok';
      }
    }

    _updateCsvQuotaBar(used, unlimited);
    applyBulkLimitLockout(!unlimited && used >= FREE_BULK_MONTH_LIMIT);
  });
}
/** Render / refresh the bulk URL quota bar inside the Upload CSV screen. */
function _updateCsvQuotaBar(used, unlimited) {
  _setMainQuotaRingsVisible(unlimited);
  _updateQuotaRing('csv-main-quota-ring', 'main-csv-quota-used', 'main-csv-quota-total', used, FREE_BULK_MONTH_LIMIT);

  const capped = Math.min(used, FREE_BULK_MONTH_LIMIT);
  const limitEl = document.getElementById('csv-limit-total');
  if (limitEl) limitEl.textContent = FREE_BULK_MONTH_LIMIT;

  window.QuotaUX?.applyLimitUX('csv', capped >= FREE_BULK_MONTH_LIMIT, unlimited);
}

/**
 * Consume one bulk URL slot if allowed (Free plan only).
 * Serialized via _bulkQuotaChain so parallel batch completions don't race.
 *
 * @param {function(boolean, boolean): void} cb  (allowed, atLimit)
 */
function _consumeBulkUrlQuota(cb) {
  _bulkQuotaChain = _bulkQuotaChain.then(() => new Promise(resolve => {
    _storageGet(window.Subscription.STORAGE_KEYS.concat(['le_bulk_urls', 'le_bulk_month']), data => {
      const { hasAccess: unlimited } = window.Subscription.computeAccess(data);
      if (unlimited) {
        if (cb) cb(true, false);
        resolve();
        return;
      }

      const month = _getCurrentMonth();
      let count   = data.le_bulk_month === month
        ? parseInt(data.le_bulk_urls || 0, 10)
        : 0;

      if (count >= FREE_BULK_MONTH_LIMIT) {
        if (cb) cb(false, true);
        resolve();
        return;
      }

      count += 1;
      const atLimit = count >= FREE_BULK_MONTH_LIMIT;
      _storageSet({ le_bulk_urls: count, le_bulk_month: month }, () => {
        _updateCsvQuotaBar(count, false);
        applyBulkLimitLockout(atLimit);
        if (cb) cb(true, atLimit);
        resolve();
      });
    });
  }));
}

/** @deprecated alias — use _consumeBulkUrlQuota */
function _incrementBulkUrlUsage(n, cb) {
  _consumeBulkUrlQuota(cb);
}

/** Upgrade prompt when Free bulk URL quota is exhausted. */
function _showBulkLimitPrompt(used) {
  const capped = Math.min(used, FREE_BULK_MONTH_LIMIT);
  showErrorToast(`Free bulk limit reached (${capped}/${FREE_BULK_MONTH_LIMIT} URLs) — PRO builds your lead pipeline`);
  window.QuotaUX?.onBlockedAction('csv');
}

/**
 * Lock / unlock the Upload CSV entry points when monthly quota is exhausted.
 */
function applyBulkLimitLockout(lock) {
  _storageGet(window.Subscription.STORAGE_KEYS, data => {
    const unlimited = window.Subscription.computeAccess(data).hasAccess;
    window.QuotaUX?.applyLimitUX('csv', lock, unlimited);
  });
}
function initResumeBanner() {
  _storageGet(['le_bulk_interrupted'], data => {
    const state = data.le_bulk_interrupted;
    if (!state) return;
    const banner  = document.getElementById('resume-banner');
    const subText = document.querySelector('#resume-banner .resume-sub');
    if (!banner) return;
    banner.classList.add('visible');
    if (subText) {
      const processed = state.processed || 0;
      const total     = state.total     || 0;
      const filename  = state.filename  || 'file.csv';
      subText.textContent = `${processed.toLocaleString()} / ${total.toLocaleString()} processed · ${filename}`;
    }
  });
}

document.getElementById('btn-resume-continue')?.addEventListener('click', () => {
  document.getElementById('resume-banner')?.classList.remove('visible');
  showScreen('screen-csv');
  _storageGet(
    window.Subscription.STORAGE_KEYS.concat(['le_bulk_interrupted', 'le_bulk_pending_urls', 'le_blacklist', 'le_bulk_urls', 'le_bulk_month']),
    data => {
      const state       = data.le_bulk_interrupted;
      const pendingUrls = data.le_bulk_pending_urls;
      const { hasAccess: unlimited } = window.Subscription.computeAccess(data);

      if (!Array.isArray(pendingUrls) || pendingUrls.length === 0) {
        const dropzoneEl = document.getElementById('dropzone');
        if (dropzoneEl) dropzoneEl.style.display = '';
        document.getElementById('bulk-progress-wrap')?.classList.remove('visible');
        document.getElementById('csv-file-bar')?.classList.remove('visible');
        if (state?.filename) {
          showToast(`Re-upload "${state.filename}" to continue extraction`);
        } else {
          showToast('Re-upload your CSV to continue extraction');
        }
        return;
      }

      const month = _getCurrentMonth();
      const used  = data.le_bulk_month === month
        ? parseInt(data.le_bulk_urls || 0, 10)
        : 0;

      if (!unlimited && used >= FREE_BULK_MONTH_LIMIT) {
        _showBulkLimitPrompt(used);
        applyBulkLimitLockout(true);
        return;
      }

      const remaining  = unlimited ? pendingUrls.length : Math.max(0, FREE_BULK_MONTH_LIMIT - used);
      const toProcess  = unlimited ? pendingUrls : pendingUrls.slice(0, remaining);
      const lockedUrls = unlimited ? [] : pendingUrls.slice(remaining);
      const paywallRemaining = lockedUrls.length;
      const blacklist  = data.le_blacklist || window.DEFAULT_BLACKLIST_DOMAINS || [];

      _bulkFilename = state?.filename || 'resumed.csv';
      _bulkUrls     = pendingUrls;
      _bulkContacts = [];

      const fileBar    = document.getElementById('csv-file-bar');
      const filenameEl = document.querySelector('.csv-filename');
      const rowcountEl = document.querySelector('.csv-rowcount');
      const dropzoneEl = document.getElementById('dropzone');
      if (fileBar)    fileBar.classList.add('visible');
      if (filenameEl) filenameEl.textContent = _bulkFilename;
      if (rowcountEl) {
        rowcountEl.textContent = pendingUrls.length.toLocaleString() + ' URLs in file'
          + (paywallRemaining > 0 ? ' · ' + toProcess.length + ' will process' : ' remaining');
      }
      if (dropzoneEl) dropzoneEl.style.display = 'none';

      if (toProcess.length === 0) {
        _csvPreRenderPending([], lockedUrls);
        _showBulkLimitPrompt(used);
        applyBulkLimitLockout(true);
        return;
      }

      _csvPreRenderPending(toProcess, lockedUrls);
      if (paywallRemaining > 0) {
        showToast('Resuming ' + toProcess.length + ' URL' + (toProcess.length !== 1 ? 's' : '')
          + ' — ' + paywallRemaining + ' locked until upgrade');
      } else {
        showToast('Resuming — ' + toProcess.length.toLocaleString() + ' URLs remaining');
      }
      _startBulkExtraction(toProcess, blacklist, paywallRemaining);
    }
  );
});

document.getElementById('btn-resume-dismiss')?.addEventListener('click', () => {
  document.getElementById('resume-banner')?.classList.remove('visible');
  _storageSet({ le_bulk_interrupted: null });
  try { chrome.storage.local.remove('le_bulk_pending_urls'); } catch (_) {}
});
function saveBulkProgress(processed, total, filename, pendingUrls) {
  if (typeof chrome !== 'undefined' && chrome.runtime) {
    chrome.runtime.sendMessage({ type: 'SAVE_BULK_PROGRESS', processed, total, filename });
  }
  // Save remaining URLs separately so resume can restart without re-upload.
  // URLs only (no results) — worst case ~60KB for 1000 URLs, well within 5MB limit.
  if (Array.isArray(pendingUrls) && pendingUrls.length > 0) {
    try { chrome.storage.local.set({ le_bulk_pending_urls: pendingUrls }); } catch (_) {}
  } else if (processed >= total) {
    try { chrome.storage.local.remove('le_bulk_pending_urls'); } catch (_) {}
  }
}

function bulkCsvComplete(count, filename) {
  if (typeof chrome !== 'undefined' && chrome.runtime) {
    chrome.runtime.sendMessage({ type: 'BULK_CSV_COMPLETE', count, filename });
  }
}

function discardBulkProgress() {
  if (typeof chrome !== 'undefined' && chrome.runtime) {
    chrome.runtime.sendMessage({ type: 'DISCARD_BULK_PROGRESS' });
  }
  try { chrome.storage.local.remove('le_bulk_pending_urls'); } catch (_) {}
}

function _parseCsvCardContactPages(card) {
  try {
    const raw = card?.dataset?.contactPages;
    return raw ? JSON.parse(raw) : [];
  } catch (_) {
    return [];
  }
}

function _seedCsvExtractorFromCard(merged, card) {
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

/** Re-scan contact/about pages only on a CSV result card (Faza 7.12). */
async function scanContactPagesOnly(card) {
  if (_bulkExtractor && _bulkExtractor.progress?.status === 'running') {
    showToast('Wait for the bulk scan to finish');
    return;
  }
  const sourceUrl = card?.dataset?.sourceUrl;
  if (!sourceUrl) {
    showErrorToast('No site URL on this card');
    return;
  }
  const SCU = window.ScanContactUrls;
  if (!SCU || !window.LeadExtractor?.crawlContactPagesOnly) {
    showErrorToast('Contact rescan unavailable');
    return;
  }

  let contactUrls = SCU.resolveContactPageUrls(
    sourceUrl,
    _parseCsvCardContactPages(card),
    [],
  );
  if (!contactUrls.length) {
    showErrorToast('No contact page found — run a full scan first');
    return;
  }

  card.classList.add('le-card-scanning');
  const brief = card.querySelector('.le-card-brief');
  if (brief) brief.textContent = 'Scanning contact pages…';

  let blacklist = window.DEFAULT_BLACKLIST_DOMAINS || [];
  try {
    const stored = await new Promise(r => chrome.storage.local.get(['le_blacklist'], r));
    if (stored.le_blacklist?.length) blacklist = stored.le_blacklist;
  } catch (_) {}

  const merged = new window.LeadExtractor({ sourceUrl, blacklist });
  _seedCsvExtractorFromCard(merged, card);

  const rawFetchFn = (url, opts) => new Promise(resolve => {
    try {
      chrome.runtime.sendMessage({
        action: 'fetchUrl',
        url,
        fetchKind: opts?.kind === 'probe' ? 'probe' : 'page',
      }, res => resolve(res || null));
    } catch (_) {
      resolve(null);
    }
  });
  const fetchFn = window.LeadExtractor.createDedupFetchFn(rawFetchFn);

  const reachable = [];
  for (const pageUrl of contactUrls) {
    const resp = await fetchFn(pageUrl, { kind: 'page' });
    if (resp?.html && !(resp.status >= 400)) reachable.push(pageUrl);
  }
  if (!reachable.length) {
    card.classList.remove('le-card-scanning');
    if (brief) brief.textContent = 'Contact page not reachable';
    showErrorToast('Contact page not reachable — try a full scan');
    return;
  }

  const crawl = await window.LeadExtractor.crawlContactPagesOnly(
    sourceUrl,
    reachable,
    merged,
    fetchFn,
    {},
  );

  card.dataset.contactPages = JSON.stringify(crawl.contactPages);
  card.classList.remove('le-card-scanning');

  _csvUpdateCardDone(sourceUrl, {
    ...crawl.results,
    status: 'success',
    contactPages: crawl.contactPages,
    sourceUrl,
  });
  showToast('Contact page scan complete');
}

  /** Called from popup _buildContactCard when a CSV card checkbox toggles. */
  function onCardCheckboxToggle(isOn) {
    if (!isOn) {
      _csvAllSelected = false;
      const btn = document.getElementById('btn-csv-select-all');
      if (btn) btn.textContent = 'Select all';
    }
    _updateCsvSelCount();
  }

  return { initQuota, initResumeBanner, onCardCheckboxToggle, scanContactPagesOnly };
})();
