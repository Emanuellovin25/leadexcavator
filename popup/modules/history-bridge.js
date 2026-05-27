/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — popup/modules/history-bridge.js
   History write queue, side-panel history screen, verification sync
═══════════════════════════════════════════════════════════ */

'use strict';

/** Shared session id — read/written by scan, gmaps, csv-bulk modules. */
window._lastHistorySessionId = null;

window.HistoryBridge = (() => {

// ─── Serialized history write queue ──────────────────────
// All read-modify-write operations on le_history go through this queue
// so concurrent saves (e.g. bulk CSV + manual scan completing at the same
// time) cannot corrupt the session list.
let _historyWriteQueue = Promise.resolve();

function _appendSession(session) {
  _historyWriteQueue = _historyWriteQueue.then(() => new Promise(resolve => {
    chrome.storage.local.get([...window.Subscription.STORAGE_KEYS, 'le_history'], stored => {
      const hist     = stored.le_history || { sessions: [] };
      let sessions   = Array.isArray(hist.sessions) ? hist.sessions : [];

      if (window.DuplicateDetector && session.contacts && session.contacts.length) {
        window.DuplicateDetector.annotateBulkContacts(session.contacts, sessions);
      }

      sessions.unshift(session);
      // Retention is filter-on-read only — do not delete older sessions on save (Free upgrade path).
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

// ─── History ─────────────────────────────────────────────

let _histAllSelected        = false;
let _histAllEntries         = [];   // full loaded history for live search
let _histSearchTimer        = null;

function _saveToHistory(entry) {
  if (!entry) return;
  if (typeof chrome === 'undefined' || !chrome.storage) return;

  const now              = new Date().toISOString();
  const entrySocialLinks = entry.socialLinks || [];
  const _bizName         = entry.businessName || entry.hostname || '';
  const contacts         = [];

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
      businessName:       _bizName,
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
      businessName:       _bizName,
    });
  });

  const sessionId = entry.id || (crypto.randomUUID?.() || (Date.now() + '_' + Math.random().toString(36).substr(2, 9)));
  window._lastHistorySessionId = sessionId;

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
  chrome.storage.local.get([...window.Subscription.STORAGE_KEYS, 'le_history'], stored => {
    const { hasAccess } = window.Subscription.computeAccess(stored);
    const hist          = stored.le_history || { sessions: [] };
    const allSessions   = Array.isArray(hist.sessions) ? hist.sessions : [];
    const { visible }   = window.HistoryStats.resolveVisibleSessions(allSessions, hasAccess);
    cb(window.HistoryStats.sessionsToEntries(visible));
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
    const unique = byDate[date].slice().sort((a, b) => b.timestamp - a.timestamp);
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
            ${entry.address ? `
            <div class="le-field-row">
              <span class="le-field-lbl">ADDR</span>
              <span class="le-field-val v-address">${_escHtml(entry.address)}</span>
              <button class="le-copy-btn" data-copy="${_escHtml(entry.address)}" aria-label="Copy address">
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

function _deleteHistorySessions(idsToRemove) {
  if (!idsToRemove.size || typeof chrome === 'undefined' || !chrome.storage) return Promise.resolve();
  return new Promise(resolve => {
    _historyWriteQueue = _historyWriteQueue.then(() => new Promise(res => {
      chrome.storage.local.get(['le_history'], stored => {
        const hist     = stored.le_history || { sessions: [] };
        const sessions = (Array.isArray(hist.sessions) ? hist.sessions : [])
          .filter(s => !idsToRemove.has(s.id));
        chrome.storage.local.set({ le_history: { sessions } }, () => {
          chrome.storage.local.remove(['scanHistory'], () => res());
        });
      });
    })).then(resolve);
  });
}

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

  _deleteHistorySessions(idsToRemove).then(() => {
    _histAllSelected = false;
    _loadHistory(remaining => {
      _histAllEntries = remaining;
      _renderHistory(remaining);
      showToast(`${idsToRemove.size} site${idsToRemove.size !== 1 ? 's' : ''} deleted`);
    });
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
  if (!window._lastHistorySessionId) return;
  _syncHistoryVerification(_getActiveResultsWrap(), window._lastHistorySessionId);
}

  // Legacy globals for scan / gmaps / csv-bulk (slimmed in 3.8)
  window._appendSession = _appendSession;
  window._saveToHistory = _saveToHistory;
  window._syncActiveHistoryVerification = _syncActiveHistoryVerification;
  window._computeContactStats = _computeContactStats;
  window._getActiveResultsWrap = _getActiveResultsWrap;

  return {
    appendSession: _appendSession,
    saveToHistory: _saveToHistory,
    syncActiveHistoryVerification: _syncActiveHistoryVerification,
    computeContactStats: _computeContactStats,
    getActiveResultsWrap: _getActiveResultsWrap,
    getLastSessionId: () => window._lastHistorySessionId,
    setLastSessionId: (id) => { window._lastHistorySessionId = id; },
    loadHistory: _loadHistory,
    deleteSessions: _deleteHistorySessions,
    migrateScanHistoryOnce: () => {
      if (typeof chrome === 'undefined' || !chrome.storage) return;
      window.HistoryStats.migrateScanHistoryOnce(
        (keys, cb) => chrome.storage.local.get(keys, cb),
        (obj, cb) => chrome.storage.local.set(obj, cb)
      );
    },
  };
})();
