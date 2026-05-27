/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — popup/modules/recent-activity.js
   Main-screen recent scans widget + detail modal
═══════════════════════════════════════════════════════════ */

'use strict';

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

  function _renderFromSessions(allSessions, hasAccess) {
    const wrap    = document.getElementById('recent-activity');
    const list    = document.getElementById('recent-list');
    const counter = document.getElementById('recent-total-leads');
    const strip   = document.getElementById('qs-strip');
    if (!wrap || !list) return;

    const { visible } = window.HistoryStats.resolveVisibleSessions(allSessions, hasAccess);
    const entries     = window.HistoryStats.sessionsToEntries(visible);

    if (!entries.length) {
      wrap.style.display = 'none';
      if (strip) strip.style.display = 'none';
      return;
    }

    const recent      = entries.slice(0, 4);
    const todayEntries = window.HistoryStats.filterToday(visible);
    const scansToday  = todayEntries.length;
    const emailsToday = todayEntries.reduce((acc, s) =>
      acc + (s.contacts || []).filter(c => c.email).length, 0);
    const phonesToday = todayEntries.reduce((acc, s) =>
      acc + (s.contacts || []).filter(c => c.phone).length, 0);

    if (strip) {
      document.getElementById('qs-today').textContent   = scansToday;
      document.getElementById('qs-emails').textContent  = emailsToday;
      document.getElementById('qs-phones').textContent  = phonesToday;
      strip.style.display = 'flex';
    }

    counter.textContent = `${entries.length} scan${entries.length !== 1 ? 's' : ''}`;

    list.innerHTML = recent.map(e => {
      const name    = e.businessName || e.hostname || e.url || 'Unknown';
      const count   = e.contactCount ?? ((e.emails?.length || 0) + (e.phones?.length || 0));
      const time    = _relativeTime(e.timestamp || 0);
      const checkIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
      return `
        <div class="recent-item" data-id="${e.id || ''}">
          <div class="recent-item-icon">${checkIcon}</div>
          <div class="recent-item-body">
            <span class="recent-item-name">${name}</span>
            <span class="recent-item-meta">${time}</span>
          </div>
          <span class="recent-item-badge">${count} lead${count !== 1 ? 's' : ''}</span>
        </div>`;
    }).join('');

    wrap.style.display = '';

    list.querySelectorAll('.recent-item').forEach(item => {
      item.addEventListener('click', () => {
        const entry = recent.find(e => e.id === item.dataset.id);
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

    if (entry.emails?.length) {
      html += `<div class="rdm-section-label">Emails</div>`;
      html += entry.emails.map(e => `
        <div class="rdm-row">
          <span class="rdm-row-icon">${emailIcon}</span>
          <span class="rdm-row-val">${e.email}</span>
          <button class="rdm-copy" data-copy="${e.email}" aria-label="Copy">${copyIcon}</button>
        </div>`).join('');
    }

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

    body.querySelectorAll('.rdm-copy').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        navigator.clipboard?.writeText(btn.dataset.copy).then(() => showToast('Copied!'));
      });
    });

    modal.classList.add('open');
  }

  const _rdmModal = document.getElementById('recent-detail-modal');
  document.getElementById('rdm-close')?.addEventListener('click', () => _rdmModal?.classList.remove('open'));
  _rdmModal?.addEventListener('click', e => { if (e.target === _rdmModal) _rdmModal.classList.remove('open'); });

  function _refresh() {
    chrome.storage.local.get([...window.Subscription.STORAGE_KEYS, 'le_history'], stored => {
      const { hasAccess } = window.Subscription.computeAccess(stored);
      const hist          = stored.le_history || { sessions: [] };
      const allSessions   = Array.isArray(hist.sessions) ? hist.sessions : [];
      _renderFromSessions(allSessions, hasAccess);
    });
  }

  _refresh();

  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.le_history) _refresh();
    });
  }
}
