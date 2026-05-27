/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — pages/history.js  (Step 6)

   History page: session list + detail views.
   Also exposes window.HistoryStorage for popup.js to call when
   saving completed scans to history.

   HistoryStorage (public)
   ──────────────────────────────────────────────────────────
   HistoryStorage.load()             → Promise<{ sessions }>
   HistoryStorage.save(data)         → Promise<void>
   HistoryStorage.addSession(sess)   → Promise<void>
   HistoryStorage.deleteSession(id)  → Promise<void>
   HistoryStorage.clearAll()         → Promise<void>

   Session schema
   ──────────────────────────────────────────────────────────
   {
     id:         string,          // crypto.randomUUID() or Date.now()
     createdAt:  string,          // ISO 8601 timestamp
     name:       string,          // domain (e.g. "amazon.com") or CSV filename
     type:       'manual'|'csv',
     contacts:   Contact[],
     stats: {
       total, valid, invalid, bounce, unverified,
       replied, sent, bounceReported
     }
   }

   Contact schema
   ──────────────────────────────────────────────────────────
   {
     email, phone, sourceUrl, sourceType,
     verificationStatus, feedbackStatus, dateExtracted
   }
═══════════════════════════════════════════════════════════ */

'use strict';

/* ─── Constants ─────────────────────────────────────────── */

const HISTORY_KEY        = 'le_history';
const LEAD_META_KEY      = 'le_lead_meta';
const MAX_SESSIONS       = 500;

const PRESET_TAGS = [
  { label: 'Hot',           color: '#EF4444', bg: 'rgba(239,68,68,0.12)',    border: 'rgba(239,68,68,0.25)' },
  { label: 'Follow-up',     color: '#F97316', bg: 'rgba(249,115,22,0.12)',   border: 'rgba(249,115,22,0.25)' },
  { label: 'Interested',    color: '#22C55E', bg: 'rgba(34,197,94,0.12)',    border: 'rgba(34,197,94,0.25)' },
  { label: 'Client',        color: '#3B82F6', bg: 'rgba(59,130,246,0.12)',   border: 'rgba(59,130,246,0.25)' },
  { label: 'Not Interested',color: '#888888', bg: 'rgba(136,136,136,0.10)', border: 'rgba(136,136,136,0.20)' },
  { label: 'Ignore',        color: '#EAB308', bg: 'rgba(234,179,8,0.12)',    border: 'rgba(234,179,8,0.25)' },
];

const MONTHS = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
];
const MONTHS_SHORT = [
  'Jan','Feb','Mar','Apr','May','Jun',
  'Jul','Aug','Sep','Oct','Nov','Dec',
];
const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];


/* ═══════════════════════════════════════════════════════════
   HISTORY STORAGE  (public API used by popup.js too)
═══════════════════════════════════════════════════════════ */

const HistoryStorage = (() => {

  const _hasChromeStorage = () =>
    typeof chrome !== 'undefined' &&
    chrome.storage &&
    chrome.storage.local;

  async function load(maxDays) {
    if (!_hasChromeStorage()) return { sessions: [] };
    return new Promise(resolve => {
      chrome.storage.local.get([HISTORY_KEY], result => {
        const data     = result[HISTORY_KEY] || { sessions: [] };
        const sessions = Array.isArray(data.sessions) ? data.sessions : [];
        if (!maxDays) return resolve({ sessions });
        resolve({ sessions: window.Subscription?.filterSessionsByRetention
          ? window.Subscription.filterSessionsByRetention(sessions, maxDays)
          : sessions.filter(s => {
              const t = s.createdAt ? new Date(s.createdAt).getTime() : 0;
              return t >= Date.now() - maxDays * 24 * 60 * 60 * 1000;
            })
        });
      });
    });
  }

  async function save(data) {
    if (!_hasChromeStorage()) return;
    return new Promise(resolve => {
      chrome.storage.local.set({ [HISTORY_KEY]: data }, resolve);
    });
  }

  /**
   * Add a session to history.  Newest first, max MAX_SESSIONS kept.
   * Call this from popup.js after a scan completes:
   *
   *   await HistoryStorage.addSession({
   *     id: crypto.randomUUID?.() || Date.now().toString(36),
   *     createdAt: new Date().toISOString(),
   *     name: 'amazon.com',
   *     type: 'manual',
   *     contacts: [...],
   *     stats: { total, valid, invalid, bounce, unverified, replied, sent, bounceReported }
   *   });
   */
  async function addSession(session) {
    const data     = await load();
    const sessions = data.sessions || [];
    sessions.unshift(session);
    if (sessions.length > MAX_SESSIONS) sessions.splice(MAX_SESSIONS);
    await save({ sessions });
  }

  async function deleteSession(id) {
    const data = await load();
    data.sessions = (data.sessions || []).filter(s => s.id !== id);
    await save(data);
  }

  async function clearAll() {
    await save({ sessions: [] });
  }

  /* ── compute stats from a contacts array ──────────────── */
  function computeStats(contacts) {
    const stats = { total: 0, valid: 0, invalid: 0, bounce: 0, unverified: 0,
                    basic_valid: 0, basic_invalid: 0, unknown: 0,
                    replied: 0, sent: 0, bounceReported: 0 };
    (contacts || []).forEach(c => {
      stats.total++;
      const vs = (c.verificationStatus || 'unverified').toLowerCase();
      if      (vs === 'valid')          stats.valid++;
      else if (vs === 'invalid')        stats.invalid++;
      else if (vs === 'bounce')         stats.bounce++;
      else if (vs === 'basic_valid')    stats.basic_valid++;
      else if (vs === 'basic_invalid')  stats.basic_invalid++;
      else if (vs === 'unknown')        stats.unknown++;
      else                              stats.unverified++;

      const fb = (c.feedbackStatus || '').toLowerCase();
      if (fb === 'sent-replied') { stats.replied++; stats.sent++; }
      else if (fb === 'sent-noreply') stats.sent++;
      else if (fb === 'realbounce')   stats.bounceReported++;
    });
    return stats;
  }

  return { load, save, addSession, deleteSession, clearAll, computeStats };
})();

window.HistoryStorage = HistoryStorage;


// Note: _mockSessions removed — history.js always reads from chrome.storage.local in production.


/* ═══════════════════════════════════════════════════════════
   UTILITY HELPERS
═══════════════════════════════════════════════════════════ */

let _toastTimer = null;
function showToast(msg, isError = false) {
  const toast   = document.getElementById('toast');
  const msgEl   = document.getElementById('toast-msg');
  if (!toast || !msgEl) return;
  clearTimeout(_toastTimer);
  msgEl.textContent = msg;
  toast.classList.toggle('toast-error', isError);
  toast.classList.add('show');
  _toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
}

function formatDateFull(isoStr) {
  try {
    const d = new Date(isoStr);
    return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  } catch (_) { return ''; }
}

function formatDateDay(isoStr) {
  // "Tuesday, 12 January 2025"
  try {
    const d = new Date(isoStr);
    return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  } catch (_) { return ''; }
}

function formatTime(isoStr) {
  try {
    const d = new Date(isoStr);
    let h = d.getHours(), m = d.getMinutes();
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${String(m).padStart(2,'0')} ${ampm}`;
  } catch (_) { return ''; }
}

function dayKey(isoStr) {
  // Returns "YYYY-MM-DD" for grouping by calendar day
  try {
    const d = new Date(isoStr);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  } catch (_) { return '?'; }
}

function plural(n, singular, pluralForm) {
  return n === 1 ? `${n} ${singular}` : `${n} ${pluralForm || singular + 's'}`;
}

function extractCompanyFromUrl(url) {
  if (!url) return '';
  try {
    const seg = new URL(url).hostname
      .replace(/^www\./i, '')
      .split('.')[0]
      .replace(/[-_]/g, ' ');
    return seg.split(' ').filter(Boolean)
      .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  } catch (_) { return ''; }
}

function resolveContactCompany(contact) {
  if (!contact) return '';
  return (
    contact.businessName ||
    contact.gmapsData?.name ||
    extractCompanyFromUrl(contact.sourceUrl) ||
    ''
  ).trim();
}

function contactGroupKey(contact) {
  if (!contact) return 'unknown';
  return (
    contact.gmapsData?.name ||
    contact.businessName ||
    contact.sourceUrl ||
    'unknown'
  ).trim().toLowerCase();
}

function groupContactsByBusiness(contacts) {
  const groups = new Map();
  (contacts || []).forEach(c => {
    const key = contactGroupKey(c);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(c);
  });
  return groups;
}

function svgChevronRight() {
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`;
}

function svgWebIcon() {
  return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`;
}

function svgPdfIcon() {
  return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`;
}

function svgCopyIcon() {
  return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
}

function svgFeedbackArrow() {
  return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`;
}

function statusDotClass(vs) {
  const map = {
    valid: 's-valid', invalid: 's-invalid', bounce: 's-bounce',
    basic_valid: 's-basic-valid', basic_invalid: 's-basic-invalid',
  };
  return map[(vs || '').toLowerCase()] || 's-grey';
}

function statusDisplayLabel(vs) {
  if (window.BasicEmailCheck?.statusLabel) return window.BasicEmailCheck.statusLabel(vs);
  const key = (vs || 'unverified').toLowerCase();
  return key.charAt(0).toUpperCase() + key.slice(1);
}

/** Compact verification summary for session list cards. */
function sessionVerifSummary(stats) {
  if (!stats) return '';
  const parts = [];
  if (stats.valid)         parts.push(`${stats.valid} ZB ✓`);
  if (stats.basic_valid)   parts.push(`${stats.basic_valid} basic ✓`);
  if (stats.invalid)       parts.push(`${stats.invalid} ZB ✗`);
  if (stats.bounce)        parts.push(`${stats.bounce} bounce`);
  if (stats.basic_invalid) parts.push(`${stats.basic_invalid} basic ✗`);
  if (stats.unknown)       parts.push(`${stats.unknown} unknown`);
  if (stats.unverified)    parts.push(`${stats.unverified} unverified`);
  return parts.join(' · ');
}

function srcIconClass(sourceType) {
  if (!sourceType) return '';
  const st = sourceType.toLowerCase();
  if (st === 'pdf')   return 'src-pdf';
  if (st === 'image' || st === 'ocr') return 'src-ocr';
  return '';
}


/* ═══════════════════════════════════════════════════════════
   STATE
═══════════════════════════════════════════════════════════ */

let _allSessions       = [];   // visible sessions (plan retention applied)
let _storedSessionCount = 0;   // total sessions in chrome.storage (before retention filter)
let _historyMaxDays    = 0;    // 0 = unlimited local retention
let _currentSession    = null; // session open in detail view
let _historyIsPremium  = false; // Subscription.hasAccess at page load
let _searchQuery    = '';   // current search string
let _statusFilter   = 'all';     // all|valid|invalid|bounce

/* Debounce timer for search */
let _searchTimer = null;

/* Lead meta cache */
let _leadMetaCache  = {};   // { contactKey: { tags:[], notes:'' } }
let _panelContact   = null;
let _panelTags      = [];
let _panelNotes     = '';

/* ─── Advanced Filter State ─────────────────────────────── */
const _filterState = {
  sourceType:  '',         // '' | 'manual' | 'csv' | 'gmaps'
  dateRange:   '',         // '' | 'today' | 'week' | 'month'
  minContacts: null,       // null = no limit
  maxContacts: null,       // null = no limit
  hasPhone:    false,      // only sessions with ≥1 phone
  statuses:    new Set(),  // 'valid' | 'invalid' | 'bounce' | 'unverified'
  tags:        new Set(),  // tag labels from lead meta
};

function _filterActiveCount() {
  let n = 0;
  if (_filterState.sourceType)          n++;
  if (_filterState.dateRange)           n++;
  if (_filterState.minContacts != null) n++;
  if (_filterState.maxContacts != null) n++;
  if (_filterState.hasPhone)            n++;
  n += _filterState.statuses.size;
  n += _filterState.tags.size;
  return n;
}

function sessionMatchesFilters(session) {
  // 1. Source type
  if (_filterState.sourceType && session.type !== _filterState.sourceType) return false;

  // 2. Date range
  if (_filterState.dateRange) {
    const ts  = new Date(session.createdAt).getTime();
    const now = Date.now();
    let cutoff = 0;
    if (_filterState.dateRange === 'today') {
      const d = new Date(); d.setHours(0, 0, 0, 0);
      cutoff = d.getTime();
    } else if (_filterState.dateRange === 'week') {
      cutoff = now - 7 * 86400000;
    } else if (_filterState.dateRange === 'month') {
      cutoff = now - 30 * 86400000;
    }
    if (ts < cutoff) return false;
  }

  // 3. Contacts count (email count = stats.total)
  const total = session.stats?.total ?? (session.contacts?.length ?? 0);
  if (_filterState.minContacts != null && total < _filterState.minContacts) return false;
  if (_filterState.maxContacts != null && total > _filterState.maxContacts) return false;

  // 4. Has phone
  if (_filterState.hasPhone) {
    const hasAny = (session.contacts || []).some(c => c.phone);
    if (!hasAny) return false;
  }

  // 5. Verification statuses (session must have ≥1 contact with any selected status)
  if (_filterState.statuses.size > 0) {
    const stats = session.stats || HistoryStorage.computeStats(session.contacts);
    const match = [..._filterState.statuses].some(s => {
      if (s === 'valid')           return (stats.valid          || 0) > 0;
      if (s === 'invalid')         return (stats.invalid        || 0) > 0;
      if (s === 'bounce')          return (stats.bounce         || 0) > 0;
      if (s === 'basic_valid')     return (stats.basic_valid    || 0) > 0;
      if (s === 'basic_invalid')   return (stats.basic_invalid  || 0) > 0;
      if (s === 'unknown')         return (stats.unknown        || 0) > 0;
      if (s === 'unverified')      return (stats.unverified     || 0) > 0;
      return false;
    });
    if (!match) return false;
  }

  // 6. Tags (session must have ≥1 contact tagged with any selected tag)
  if (_filterState.tags.size > 0) {
    const contacts = session.contacts || [];
    const hasTag = contacts.some(c => {
      const key  = _contactKey(c);
      const meta = _leadMetaCache[key];
      return meta?.tags && [..._filterState.tags].some(t => meta.tags.includes(t));
    });
    if (!hasTag) return false;
  }

  return true;
}

function _clearAllFilters() {
  _filterState.sourceType  = '';
  _filterState.dateRange   = '';
  _filterState.minContacts = null;
  _filterState.maxContacts = null;
  _filterState.hasPhone    = false;
  _filterState.statuses.clear();
  _filterState.tags.clear();
  // Reset UI controls
  _syncFilterPanelUI();
  _updateFilterBadge();
  _renderActiveChips();
  renderList();
}


/* ═══════════════════════════════════════════════════════════
   INIT
═══════════════════════════════════════════════════════════ */

document.addEventListener('DOMContentLoaded', async () => {
  // Apply theme from chrome.storage (authoritative source)
  await new Promise(resolve => {
    chrome.storage.local.get(['le_theme'], r => {
      const theme = r.le_theme || localStorage.getItem('le_theme') || 'dark';
      document.documentElement.setAttribute('data-theme', theme);
      try { localStorage.setItem('le_theme', theme); } catch(_) {}
      resolve();
    });
  });

  // Determine history retention — single source: Subscription + Config
  const _planData = await new Promise(r =>
    chrome.storage.local.get(window.Subscription.STORAGE_KEYS, r)
  );
  _historyIsPremium = window.Subscription.computeAccess(_planData).hasAccess;
  _historyMaxDays   = window.HistoryStats.getRetentionDays(_historyIsPremium);

  // Pre-load lead meta
  await _loadLeadMeta();

  const allData           = await HistoryStorage.load();
  const allSessions       = allData.sessions || [];
  _storedSessionCount     = allSessions.length;
  const resolved          = window.HistoryStats.resolveVisibleSessions(allSessions, _historyIsPremium);
  _allSessions            = resolved.visible;

  _renderRetentionBanner();

  // ── Annotate cross-session & intra-session duplicates ──
  if (window.DuplicateDetector) {
    window.DuplicateDetector.annotateSessions(_allSessions);
  }

  renderList();
  bindListEvents();
  bindFilterEvents();
  bindDetailEvents();
  bindModalEvents();
  bindLeadMetaEvents();

  // Live theme updates
  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !('le_theme' in changes)) return;
      const theme = changes['le_theme'].newValue || 'dark';
      document.documentElement.setAttribute('data-theme', theme);
      try { localStorage.setItem('le_theme', theme); } catch(_) {}
    });
  }
});


/* ═══════════════════════════════════════════════════════════
   RETENTION BANNER (Free plan)
═══════════════════════════════════════════════════════════ */

function _renderRetentionBanner() {
  const banner = document.getElementById('hist-retention-banner');
  if (!banner) return;

  if (_historyIsPremium) {
    banner.classList.remove('visible');
    banner.innerHTML = '';
    return;
  }

  const freeDays = window.Config?.HISTORY_FREE_DAYS ?? 14;
  const hidden   = Math.max(0, _storedSessionCount - _allSessions.length);
  let html = `Showing the last <strong>${freeDays} days</strong> on Free — enough to find your first leads. History stays on this device only (no cloud sync).`;

  if (hidden > 0) {
    html += ` <span class="hist-retention-hidden">${hidden} older session${hidden !== 1 ? 's' : ''} stored locally but hidden on Free.</span>`;
  }

  html += ` <button type="button" class="hist-retention-upgrade" id="hist-retention-upgrade">PRO keeps your full pipeline history</button>`;
  banner.innerHTML = html;
  banner.classList.add('visible');

  document.getElementById('hist-retention-upgrade')?.addEventListener('click', () => {
    const url = window.Config?.UPGRADE_URL || 'https://leadexcavator.com/upgrade';
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      chrome.tabs.create({ url });
    } else {
      window.open(url, '_blank');
    }
  });
}


/* ═══════════════════════════════════════════════════════════
   LIST VIEW — RENDERING
═══════════════════════════════════════════════════════════ */

function renderList(query) {
  const q      = (query || _searchQuery || '').trim().toLowerCase();
  const listEl = document.getElementById('hist-list');
  const emptyEl= document.getElementById('hist-empty');
  const noResEl= document.getElementById('hist-noresults');
  const statsEl= document.getElementById('hist-stats-bar');

  listEl.innerHTML   = '';
  emptyEl.classList.remove('visible');
  noResEl.classList.remove('visible');

  if (!_allSessions.length) {
    emptyEl.classList.add('visible');
    statsEl.textContent = '';
    const titleEl = emptyEl.querySelector('.hist-empty-title');
    const descEl  = emptyEl.querySelector('.hist-empty-desc');
    if (titleEl && descEl && !_historyIsPremium && _storedSessionCount > 0) {
      const freeDays = window.Config?.HISTORY_FREE_DAYS ?? 14;
      titleEl.textContent = 'No recent history';
      descEl.textContent = `You have ${_storedSessionCount} older session${_storedSessionCount !== 1 ? 's' : ''} outside Free’s last ${freeDays} days. PRO keeps your full pipeline history locally.`;
    } else if (titleEl && descEl) {
      titleEl.textContent = 'No history yet';
      descEl.textContent = 'Your past scans will appear here once you start extracting contacts.';
    }
    return;
  }

  // Filter by query + active filter state
  const hasFilters = _filterActiveCount() > 0;
  const filtered = _allSessions.filter(s =>
    sessionMatchesQuery(s, q) && sessionMatchesFilters(s)
  );

  if (!filtered.length) {
    noResEl.classList.add('visible');
    statsEl.textContent = '';
    return;
  }

  // Update stats bar
  const totalContacts = filtered.reduce((acc, s) => acc + (s.stats?.total || s.contacts?.length || 0), 0);
  const verifTotals = { valid: 0, basic_valid: 0, unverified: 0 };
  filtered.forEach(s => {
    const st = s.stats || HistoryStorage.computeStats(s.contacts);
    verifTotals.valid        += st.valid        || 0;
    verifTotals.basic_valid  += st.basic_valid  || 0;
    verifTotals.unverified   += st.unverified   || 0;
  });
  let statsText = `${totalContacts.toLocaleString()} contact${totalContacts !== 1 ? 's' : ''} · ${filtered.length} session${filtered.length !== 1 ? 's' : ''}`;
  if (verifTotals.valid || verifTotals.basic_valid) {
    statsText += ` · ${verifTotals.valid} ZB verified · ${verifTotals.basic_valid} basic checked`;
  } else if (verifTotals.unverified > 0) {
    statsText += ` · ${verifTotals.unverified} unverified`;
  }
  statsEl.textContent = statsText;

  // Group by calendar day
  const groups = new Map(); // dayKey → Session[]
  filtered.forEach(s => {
    const k = dayKey(s.createdAt);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(s);
  });

  groups.forEach((sessions, _key) => {
    const dayGroup = document.createElement('div');
    dayGroup.className = 'day-group';

    const dayHead = document.createElement('div');
    dayHead.className   = 'day-header';
    dayHead.textContent = formatDateDay(sessions[0].createdAt);
    dayGroup.appendChild(dayHead);

    sessions.forEach(s => {
      dayGroup.appendChild(buildSessionCard(s, q));
    });

    listEl.appendChild(dayGroup);
  });
}

function sessionMatchesQuery(session, q) {
  if (!q) return true;
  if ((session.name || '').toLowerCase().includes(q)) return true;
  if (formatDateFull(session.createdAt).toLowerCase().includes(q)) return true;
  // Search contacts (flat scan, limited)
  const contacts = session.contacts || [];
  return contacts.some(c =>
    (c.email       || '').toLowerCase().includes(q) ||
    (c.phone       || '').toLowerCase().includes(q) ||
    (c.sourceUrl   || '').toLowerCase().includes(q) ||
    resolveContactCompany(c).toLowerCase().includes(q) ||
    (c.gmapsData?.name || '').toLowerCase().includes(q) ||
    (c.address     || '').toLowerCase().includes(q) ||
    (c.socialLinks || []).some(s =>
      (s.platform || '').toLowerCase().includes(q) ||
      (s.url      || '').toLowerCase().includes(q)
    )
  );
}

function buildSessionCard(session, query) {
  const card    = document.createElement('div');
  card.className = 'session-card';
  card.dataset.id = session.id;

  const stats   = session.stats || HistoryStorage.computeStats(session.contacts);
  const isCSV   = session.type === 'csv';
  const isGmaps = session.type === 'gmaps';
  const time    = formatTime(session.createdAt);

  // Duplicate count pill
  const dupCount = window.DuplicateDetector
    ? window.DuplicateDetector.countSessionDuplicates(session) : 0;

  // Source icon
  const iconClass = isGmaps ? 'sc-icon sc-icon-gmaps' : isCSV ? 'sc-icon sc-icon-csv' : 'sc-icon sc-icon-manual';
  const iconSVG   = isGmaps
    ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`
    : isCSV
    ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>`
    : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;

  // Mini summary: "3 replied · 12 sent · 2 bounce"
  const summaryParts = [];
  if (stats.replied)        summaryParts.push(`${stats.replied} replied`);
  if (stats.sent)           summaryParts.push(`${stats.sent} sent`);
  if (stats.bounceReported) summaryParts.push(`${stats.bounceReported} bounce`);
  const verifSummary = sessionVerifSummary(stats);
  const summaryHTML = summaryParts.length
    ? summaryParts.map((p,i) => i === 0 ? p : `<span class="sc-summary-dot">·</span>${p}`).join(' ')
    : (verifSummary
        ? `<span class="sc-verif-summary" title="Verification status">${escapeHtml(verifSummary)}</span>`
        : `<span style="color:var(--text-dim)">No feedback yet</span>`);

  // Highlight query match in name
  const name = query ? highlightText(session.name || '', query) : escapeHtml(session.name || '');

  card.innerHTML = `
    <div class="${iconClass}">${iconSVG}</div>
    <div class="sc-body">
      <div class="sc-name">${name}</div>
      <div class="sc-meta">
        <span class="sc-badge">${plural(stats.total,'contact')}</span>
        ${dupCount > 0 ? `<span class="sc-dup-pill" title="${dupCount} duplicate contact${dupCount !== 1 ? 's' : ''} found in other sessions">${dupCount} dup${dupCount !== 1 ? 's' : ''}</span>` : ''}
        <span class="sc-summary">${summaryHTML}</span>
        ${verifSummary && summaryParts.length ? `<span class="sc-verif-summary" title="Verification status">${escapeHtml(verifSummary)}</span>` : ''}
      </div>
    </div>
    <span class="sc-time">${time}</span>
    <span class="sc-chevron">${svgChevronRight()}</span>
  `;

  card.addEventListener('click', () => openDetailView(session));
  return card;
}

function highlightText(text, query) {
  const escaped = escapeHtml(text);
  if (!query) return escaped;
  const idx = escaped.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return escaped;
  return (
    escaped.slice(0, idx) +
    `<mark style="background:rgba(192,57,43,0.25);color:var(--accent);border-radius:2px;padding:0 1px">` +
    escaped.slice(idx, idx + query.length) +
    `</mark>` +
    escaped.slice(idx + query.length)
  );
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}


/* ═══════════════════════════════════════════════════════════
   ADVANCED FILTERS — UI HELPERS
═══════════════════════════════════════════════════════════ */

function _updateFilterBadge() {
  const n     = _filterActiveCount();
  const btn   = document.getElementById('hist-filter-btn');
  const badge = document.getElementById('hfb-badge');
  if (!btn || !badge) return;
  btn.classList.toggle('active', n > 0);
  if (n > 0) {
    badge.textContent = n;
    badge.classList.add('visible');
  } else {
    badge.classList.remove('visible');
  }
}

function _renderActiveChips() {
  const wrap = document.getElementById('hist-active-chips');
  if (!wrap) return;
  wrap.innerHTML = '';

  const chips = [];

  if (_filterState.sourceType) {
    const srcLabels = { manual: 'Manual scan', csv: 'CSV import', gmaps: 'Google Maps' };
    chips.push({ label: `Source: ${srcLabels[_filterState.sourceType] || _filterState.sourceType}`, remove: () => { _filterState.sourceType = ''; _applyFilterChange(); } });
  }
  if (_filterState.dateRange) {
    const labels = { today: 'Today', week: 'Last 7 days', month: 'Last 30 days' };
    chips.push({ label: `Date: ${labels[_filterState.dateRange] || _filterState.dateRange}`, remove: () => { _filterState.dateRange = ''; _applyFilterChange(); } });
  }
  if (_filterState.minContacts != null) {
    chips.push({ label: `Min emails: ${_filterState.minContacts}`, remove: () => { _filterState.minContacts = null; document.getElementById('hfp-min').value = ''; _applyFilterChange(); } });
  }
  if (_filterState.maxContacts != null) {
    chips.push({ label: `Max emails: ${_filterState.maxContacts}`, remove: () => { _filterState.maxContacts = null; document.getElementById('hfp-max').value = ''; _applyFilterChange(); } });
  }
  if (_filterState.hasPhone) {
    chips.push({ label: 'Has phones', remove: () => { _filterState.hasPhone = false; _syncPhoneToggle(); _applyFilterChange(); } });
  }
  _filterState.statuses.forEach(s => {
    const label = statusDisplayLabel(s);
    chips.push({ label: `Status: ${label}`, remove: () => { _filterState.statuses.delete(s); _syncStatusPills(); _applyFilterChange(); } });
  });
  _filterState.tags.forEach(t => {
    chips.push({ label: `Tag: ${t}`, remove: () => { _filterState.tags.delete(t); _syncTagPills(); _applyFilterChange(); } });
  });

  wrap.classList.toggle('visible', chips.length > 0);

  chips.forEach(({ label, remove }) => {
    const chip = document.createElement('div');
    chip.className = 'hac-chip';
    chip.innerHTML = `${escapeHtml(label)}<button class="hac-chip-remove" title="Remove filter">×</button>`;
    chip.querySelector('.hac-chip-remove').addEventListener('click', () => {
      remove();
    });
    wrap.appendChild(chip);
  });
}

function _applyFilterChange() {
  _updateFilterBadge();
  _renderActiveChips();
  renderList();
}

function _syncFilterPanelUI() {
  // Source pills
  document.querySelectorAll('#hfp-source .hfp-pill').forEach(p => {
    p.classList.toggle('active', p.dataset.val === _filterState.sourceType);
  });
  // Date pills
  document.querySelectorAll('#hfp-date .hfp-pill').forEach(p => {
    p.classList.toggle('active', p.dataset.val === _filterState.dateRange);
  });
  // Count inputs
  const minEl = document.getElementById('hfp-min');
  const maxEl = document.getElementById('hfp-max');
  if (minEl) minEl.value = _filterState.minContacts != null ? _filterState.minContacts : '';
  if (maxEl) maxEl.value = _filterState.maxContacts != null ? _filterState.maxContacts : '';
  // Phone toggle
  _syncPhoneToggle();
  // Status pills
  _syncStatusPills();
  // Tag pills
  _syncTagPills();
}

function _syncPhoneToggle() {
  const btn = document.getElementById('hfp-has-phone');
  if (!btn) return;
  const active = _filterState.hasPhone;
  btn.dataset.active = String(active);
  const lbl = btn.querySelector('.hfp-toggle-label');
  if (lbl) lbl.textContent = active ? 'On' : 'Off';
}

function _syncStatusPills() {
  document.querySelectorAll('#hfp-status .hfp-pill').forEach(p => {
    p.classList.toggle('active', _filterState.statuses.has(p.dataset.val));
  });
}

function _syncTagPills() {
  document.querySelectorAll('#hfp-tags .hfp-pill').forEach(p => {
    p.classList.toggle('active', _filterState.tags.has(p.dataset.val));
  });
}

function _populateTagFilters() {
  const section = document.getElementById('hfp-tags-section');
  const wrap    = document.getElementById('hfp-tags');
  if (!section || !wrap) return;

  // Collect all unique tags from lead meta cache
  const allTags = new Set();
  Object.values(_leadMetaCache).forEach(m => {
    (m.tags || []).forEach(t => allTags.add(t));
  });

  if (!allTags.size) {
    section.style.display = 'none';
    return;
  }
  section.style.display = '';
  wrap.innerHTML = '';

  allTags.forEach(tag => {
    const preset = PRESET_TAGS.find(p => p.label === tag);
    const btn    = document.createElement('button');
    btn.className    = 'hfp-pill';
    btn.dataset.val  = tag;
    btn.textContent  = tag;
    if (preset) {
      btn.style.setProperty('--tag-color',  preset.color);
      btn.style.setProperty('--tag-bg',     preset.bg);
      btn.style.setProperty('--tag-border', preset.border);
    }
    if (_filterState.tags.has(tag)) btn.classList.add('active');
    btn.addEventListener('click', () => {
      if (_filterState.tags.has(tag)) {
        _filterState.tags.delete(tag);
        btn.classList.remove('active');
      } else {
        _filterState.tags.add(tag);
        btn.classList.add('active');
      }
      _applyFilterChange();
    });
    wrap.appendChild(btn);
  });
}

/* ─── Preset tag pill active style ─── */
// Applied inline via CSS custom properties set on btn elements above.
// The .hfp-pill.active styling picks up --tag-color etc.


/* ═══════════════════════════════════════════════════════════
   ADVANCED FILTERS — BIND EVENTS
═══════════════════════════════════════════════════════════ */

function bindFilterEvents() {
  // Toggle panel open/close
  const filterBtn   = document.getElementById('hist-filter-btn');
  const filterPanel = document.getElementById('hist-filter-panel');

  filterBtn?.addEventListener('click', () => {
    const isOpen = filterPanel.classList.toggle('open');
    if (isOpen) {
      _populateTagFilters();
      _syncFilterPanelUI();
    }
  });

  // Source type pills (single-select)
  document.querySelectorAll('#hfp-source .hfp-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      _filterState.sourceType = pill.dataset.val;
      document.querySelectorAll('#hfp-source .hfp-pill').forEach(p =>
        p.classList.toggle('active', p.dataset.val === pill.dataset.val)
      );
      _applyFilterChange();
    });
  });

  // Date range pills (single-select)
  document.querySelectorAll('#hfp-date .hfp-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      _filterState.dateRange = pill.dataset.val;
      document.querySelectorAll('#hfp-date .hfp-pill').forEach(p =>
        p.classList.toggle('active', p.dataset.val === pill.dataset.val)
      );
      _applyFilterChange();
    });
  });

  // Min / max contacts
  const minInput = document.getElementById('hfp-min');
  const maxInput = document.getElementById('hfp-max');

  minInput?.addEventListener('input', () => {
    const v = parseInt(minInput.value, 10);
    _filterState.minContacts = isNaN(v) || minInput.value === '' ? null : Math.max(0, v);
    _applyFilterChange();
  });

  maxInput?.addEventListener('input', () => {
    const v = parseInt(maxInput.value, 10);
    _filterState.maxContacts = isNaN(v) || maxInput.value === '' ? null : Math.max(0, v);
    _applyFilterChange();
  });

  // Has phone toggle
  document.getElementById('hfp-has-phone')?.addEventListener('click', () => {
    _filterState.hasPhone = !_filterState.hasPhone;
    _syncPhoneToggle();
    _applyFilterChange();
  });

  // Status pills (multi-select toggle)
  document.querySelectorAll('#hfp-status .hfp-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      const val = pill.dataset.val;
      if (_filterState.statuses.has(val)) {
        _filterState.statuses.delete(val);
        pill.classList.remove('active');
      } else {
        _filterState.statuses.add(val);
        pill.classList.add('active');
      }
      _applyFilterChange();
    });
  });

  // Clear all filters
  document.getElementById('hfp-clear-btn')?.addEventListener('click', () => {
    _clearAllFilters();
  });
}


/* ═══════════════════════════════════════════════════════════
   LIST VIEW — EVENTS
═══════════════════════════════════════════════════════════ */

function bindListEvents() {
  // Back button: close tab or go back in history
  document.getElementById('btn-back')?.addEventListener('click', () => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      window.close();
    }
  });

  // Search input
  const searchInput = document.getElementById('hist-search');
  const searchClear = document.getElementById('hist-search-clear');

  searchInput?.addEventListener('input', () => {
    const q = searchInput.value.trim();
    searchClear?.classList.toggle('visible', q.length > 0);
    clearTimeout(_searchTimer);
    _searchTimer = setTimeout(() => {
      _searchQuery = q;
      renderList(q);
    }, 180);
  });

  searchClear?.addEventListener('click', () => {
    searchInput.value = '';
    searchClear.classList.remove('visible');
    _searchQuery = '';
    renderList('');
  });

  // Clear all
  document.getElementById('btn-clear-all')?.addEventListener('click', () => {
    const count = _storedSessionCount || _allSessions.length;
    if (!count) return;
    document.getElementById('confirm-count').textContent = plural(count, 'session');
    document.getElementById('modal-confirm').classList.add('open');
  });
}


/* ═══════════════════════════════════════════════════════════
   DETAIL VIEW — OPEN / RENDER
═══════════════════════════════════════════════════════════ */

function openDetailView(session) {
  _currentSession = session;
  _statusFilter   = 'all';

  // Switch view
  document.getElementById('hview-list').classList.remove('active');
  document.getElementById('hview-detail').classList.add('active');

  // Topbar
  document.getElementById('detail-session-name').textContent = session.name || 'Session';
  document.getElementById('detail-session-date').textContent = formatDateFull(session.createdAt);

  let badgeEl = document.getElementById('detail-source-badge');
  if (!badgeEl) {
    badgeEl = document.createElement('span');
    badgeEl.id = 'detail-source-badge';
    document.querySelector('.detail-title-wrap')?.appendChild(badgeEl);
  }
  const srcLabels = { manual: 'Manual scan', csv: 'CSV import', gmaps: 'Google Maps' };
  const srcType   = session.type || 'manual';
  badgeEl.textContent = srcLabels[srcType] || srcLabels.manual;
  badgeEl.className = 'detail-source-badge detail-source-badge--' + srcType;
  badgeEl.style.display = '';

  // Scroll to top
  window.scrollTo(0, 0);

  const contacts = session.contacts || [];
  const total    = contacts.length;

  // Filter tabs counts
  const stats    = session.stats || HistoryStorage.computeStats(session.contacts);
  const dupCount = contacts.filter(c => c.isDuplicate).length;
  document.getElementById('ftab-all').textContent     = total;
  document.getElementById('ftab-valid').textContent   = stats.valid   || 0;
  document.getElementById('ftab-invalid').textContent = stats.invalid || 0;
  document.getElementById('ftab-bounce').textContent  = stats.bounce  || 0;
  const ftabBasicOk = document.getElementById('ftab-basic-valid');
  const ftabBasicBad = document.getElementById('ftab-basic-invalid');
  if (ftabBasicOk)  ftabBasicOk.textContent  = stats.basic_valid   || 0;
  if (ftabBasicBad) ftabBasicBad.textContent = stats.basic_invalid || 0;
  const ftabUnknown = document.getElementById('ftab-unknown');
  const ftabUnver   = document.getElementById('ftab-unverified');
  if (ftabUnknown) ftabUnknown.textContent = stats.unknown     || 0;
  if (ftabUnver)   ftabUnver.textContent   = stats.unverified || 0;
  const ftabDupEl = document.getElementById('ftab-dup');
  if (ftabDupEl) ftabDupEl.textContent = dupCount;
  // Show/hide the duplicates tab based on whether any exist
  const dupTabBtn = document.querySelector('#detail-filter-tabs .ftab[data-filter="duplicates"]');
  if (dupTabBtn) dupTabBtn.style.display = dupCount > 0 ? '' : 'none';

  // Reset tabs to "All" active
  document.querySelectorAll('#detail-filter-tabs .ftab').forEach(t =>
    t.classList.toggle('active', t.dataset.filter === 'all')
  );

  renderContactRows();
}

/* ─── Render contact rows with current filters ─── */
function renderContactRows() {
  const session  = _currentSession;
  if (!session)  return;

  const listEl   = document.getElementById('detail-contacts');
  const emptyEl  = document.getElementById('detail-empty');
  listEl.innerHTML = '';

  const contacts = (session.contacts || []).filter(c => {
    // Duplicates filter
    if (_statusFilter === 'duplicates') {
      if (!c.isDuplicate) return false;
    } else if (_statusFilter !== 'all') {
      // Status filter
      const vs = (c.verificationStatus || 'unverified').toLowerCase();
      if (_statusFilter !== vs) return false;
    }
    return true;
  });

  if (!contacts.length) {
    emptyEl.classList.add('visible');
    return;
  }
  emptyEl.classList.remove('visible');

  const useGrouping = session.type === 'gmaps' || session.type === 'csv';

  if (useGrouping) {
    const groups = groupContactsByBusiness(contacts);
    groups.forEach((groupContacts, _key) => {
      listEl.appendChild(buildBusinessGroupHeader(groupContacts, session.type));
      groupContacts.forEach(c => {
        listEl.appendChild(buildContactRow(c, { hideCompany: true }));
      });
    });
  } else {
    contacts.forEach(c => {
      listEl.appendChild(buildContactRow(c));
    });
  }
}

function buildBusinessGroupHeader(groupContacts, sessionType) {
  const header = document.createElement('div');
  const first  = groupContacts[0] || {};
  const name   = resolveContactCompany(first) || 'Unknown';
  const url    = first.sourceUrl || '';
  const addr   = first.address || '';
  const count  = groupContacts.length;
  const isGmaps = sessionType === 'gmaps';

  header.className = 'business-group-header business-group-header--' + (sessionType || 'manual');

  let hostname = '';
  if (url) {
    try { hostname = new URL(url).hostname.replace(/^www\./i, ''); } catch (_) {}
  }

  const sourceBadge = isGmaps
    ? '<span class="bgh-badge bgh-badge--gmaps">Google Maps</span>'
    : '<span class="bgh-badge bgh-badge--csv">CSV</span>';

  const urlHtml = url
    ? `<a class="bgh-url" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(hostname || url)}</a>`
    : '';

  header.innerHTML = `
    <div class="bgh-main">
      <span class="bgh-name">${escapeHtml(name)}</span>
      ${sourceBadge}
      ${urlHtml}
    </div>
    ${addr ? `<div class="bgh-address">${escapeHtml(addr)}</div>` : ''}
    <div class="bgh-count">${plural(count, 'contact')}</div>
  `;

  header.querySelector('.bgh-url')?.addEventListener('click', e => e.stopPropagation());
  return header;
}

/* ─── Build a single contact row ─── */
function buildContactRow(contact, opts) {
  opts = opts || {};
  const row = document.createElement('div');
  row.className = 'result-row';

  const vs     = (contact.verificationStatus || 'unverified').toLowerCase();
  const isBad  = vs === 'invalid' || vs === 'bounce' || vs === 'basic_invalid';
  if (isBad)              row.classList.add('row-bad-bg');
  if (contact.isDuplicate) row.classList.add('row-duplicate');

  const srcType    = contact.sourceType || 'Website';
  const company    = resolveContactCompany(contact);
  const srcCls     = srcIconClass(srcType);
  const showCompany = company && !opts.hideCompany;
  const address    = contact.address || '';

  // Feedback
  const fb     = contact.feedbackStatus || '';
  const hasFb  = !!fb;
  const fbLabel = _feedbackDisplayLabel(fb);

  // Build social badges HTML
  const socialLinks = contact.socialLinks || [];
  const socialHtml = socialLinks.length ? `
    <div class="row-socials">
      ${socialLinks.map(s => {
        const _icon = (typeof getSocialPlatformIcon === 'function' && getSocialPlatformIcon(s.platform, 13)) || null;
        const _inner = _icon
          ? `${_icon}<span class="social-badge-label">${escapeHtml(s.platform)}</span>`
          : escapeHtml(s.platform);
        return `<a class="social-badge${_icon ? ' social-badge--icon' : ''}" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(s.url)}">${_inner}</a>`;
      }).join('')}
    </div>` : '';

  // Lead meta for indicators
  const _meta = _getContactMeta(contact);
  const _hasMeta = (_meta.tags && _meta.tags.length > 0) || !!_meta.notes;

  row.innerHTML = `
    <label class="row-check">
      <input type="checkbox">
      <span class="checkmark"></span>
    </label>
    <div class="row-contact">
      ${showCompany ? `<span class="row-company row-company--primary">${escapeHtml(company)}</span>` : ''}
      ${!opts.hideCompany && address ? `<span class="row-address">${escapeHtml(address)}</span>` : ''}
      <span class="row-email">${escapeHtml(contact.email || '')}</span>
      ${contact.isDuplicate ? (() => {
        const d = contact.duplicateOf;
        const scope = d && d.scope === 'intra-session' ? 'this session' : (d && d.sessionName ? escapeHtml(d.sessionName) : 'another session');
        const matchType = d && d.matchType === 'phone' ? 'phone' : 'email';
        return `<span class="dup-badge" title="Duplicate ${matchType} — already in: ${scope}">DUP</span>`;
      })() : ''}
      ${contact.phone ? `<span class="row-phone">${escapeHtml(contact.phone)}</span>` : ''}
      ${socialHtml}
      <div class="row-lead-tags"></div>
    </div>
    <span class="src-icon ${srcCls}" title="${escapeHtml(srcType)}">
      ${srcType.toLowerCase() === 'pdf' ? svgPdfIcon() : svgWebIcon()}
    </span>
    <span class="row-verif-wrap" title="${escapeHtml(statusDisplayLabel(vs))}">
      <span class="sdot ${statusDotClass(vs)}"></span>
      <span class="row-verif-label">${escapeHtml(statusDisplayLabel(vs))}</span>
    </span>
    <button class="btn-icon row-copy" aria-label="Copy email" title="Copy email">
      ${svgCopyIcon()}
    </button>
    <button class="btn-icon row-edit-meta${_hasMeta ? ' has-meta' : ''}" aria-label="Tags & Notes" title="Tags & Notes">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
    </button>
    <div class="feedback-wrap">
      <button class="btn-icon row-feedback${hasFb ? ' has-feedback' : ''}" aria-label="Feedback" title="${hasFb ? fbLabel : 'Set feedback'}">
        ${svgFeedbackArrow()}
      </button>
      <div class="feedback-dd">
        <button class="fb-opt" data-val="Sent-Replied">Sent — got reply</button>
        <button class="fb-opt" data-val="Sent-NoReply">Sent — no reply</button>
        <button class="fb-opt" data-val="RealBounce">Real bounce</button>
        <button class="fb-opt" data-val="DidNotSend">Did not send</button>
      </div>
    </div>
  `;

  // Init mini tag display
  _updateRowTagsDisplay(row, _meta);

  // Social badge clicks — stop propagation so they don't trigger row interactions
  row.querySelectorAll('.social-badge').forEach(a => {
    a.addEventListener('click', e => e.stopPropagation());
  });

  // Copy button
  row.querySelector('.row-copy')?.addEventListener('click', e => {
    e.stopPropagation();
    const text = [contact.email, contact.phone].filter(Boolean).join('\n');
    navigator.clipboard.writeText(text).then(() => showToast('Copied!'));
  });

  // Feedback dropdown
  const feedbackBtn = row.querySelector('.row-feedback');
  const feedbackDd  = row.querySelector('.feedback-dd');

  feedbackBtn?.addEventListener('click', e => {
    e.stopPropagation();
    const isOpen = feedbackDd.classList.contains('open');
    // Close all others
    document.querySelectorAll('.feedback-dd.open').forEach(d => d.classList.remove('open'));
    if (!isOpen) feedbackDd.classList.add('open');
  });

  feedbackDd?.querySelectorAll('.fb-opt').forEach(opt => {
    opt.addEventListener('click', async e => {
      e.stopPropagation();
      feedbackDd.classList.remove('open');
      const val = opt.dataset.val;
      contact.feedbackStatus = val;
      feedbackBtn.classList.add('has-feedback');
      feedbackBtn.title = _feedbackDisplayLabel(val);
      // Persist to storage
      await _persistSessionFeedback();
      showToast('Feedback saved');
    });
  });

  // Tags & Notes edit button
  row.querySelector('.row-edit-meta')?.addEventListener('click', e => {
    e.stopPropagation();
    openLeadPanel(contact, row);
  });

  // Click anywhere on row (not buttons/labels/links) → open panel
  row.addEventListener('click', e => {
    if (e.target.closest('button') || e.target.closest('label') || e.target.closest('a')) return;
    openLeadPanel(contact, row);
  });

  // Store contact reference on row for select-all logic
  row._contact = contact;

  return row;
}

/* ═══════════════════════════════════════════════════════════
   LEAD META — STORAGE
═══════════════════════════════════════════════════════════ */

function _contactKey(contact) {
  return ((contact && (contact.email || contact.phone)) || '').trim().toLowerCase();
}

async function _loadLeadMeta() {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  return new Promise(r => {
    chrome.storage.local.get([LEAD_META_KEY], res => {
      _leadMetaCache = res[LEAD_META_KEY] || {};
      r();
    });
  });
}

async function _saveLeadMetaStorage() {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  return new Promise(r => chrome.storage.local.set({ [LEAD_META_KEY]: _leadMetaCache }, r));
}

function _getContactMeta(contact) {
  const key = _contactKey(contact);
  if (!key) return { tags: [], notes: '' };
  const m = _leadMetaCache[key];
  return m ? { tags: Array.isArray(m.tags) ? m.tags : [], notes: m.notes || '' } : { tags: [], notes: '' };
}


/* ═══════════════════════════════════════════════════════════
   LEAD META — ROW DISPLAY HELPERS
═══════════════════════════════════════════════════════════ */

function _updateRowTagsDisplay(row, meta) {
  const tagsEl = row.querySelector('.row-lead-tags');
  if (!tagsEl) return;
  const tags  = meta && meta.tags ? meta.tags : [];
  const notes = meta ? (meta.notes || '') : '';
  if (!tags.length && !notes) {
    tagsEl.style.display = 'none';
    tagsEl.innerHTML = '';
    return;
  }
  tagsEl.style.display = 'flex';
  let html = tags.map(tag => {
    const preset = PRESET_TAGS.find(p => p.label === tag);
    if (preset) {
      return `<span class="row-mini-tag" style="color:${preset.color};background:${preset.bg};border:1px solid ${preset.border}">${escapeHtml(tag)}</span>`;
    }
    return `<span class="row-mini-tag row-mini-tag-custom">${escapeHtml(tag)}</span>`;
  }).join('');
  if (notes) {
    html += `<span class="row-note-icon" title="${escapeHtml(notes.slice(0, 80))}"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></span>`;
  }
  tagsEl.innerHTML = html;
}

function _refreshAllRowIndicators() {
  document.querySelectorAll('#detail-contacts .result-row').forEach(row => {
    const c = row._contact;
    if (!c) return;
    const meta = _getContactMeta(c);
    _updateRowTagsDisplay(row, meta);
    const editBtn = row.querySelector('.row-edit-meta');
    if (editBtn) {
      const hasMeta = (meta.tags && meta.tags.length > 0) || !!meta.notes;
      editBtn.classList.toggle('has-meta', hasMeta);
    }
  });
}


/* ═══════════════════════════════════════════════════════════
   LEAD META — PANEL
═══════════════════════════════════════════════════════════ */

function openLeadPanel(contact, row) {
  _panelContact = contact;
  const meta = _getContactMeta(contact);
  _panelTags  = [...(meta.tags || [])];
  _panelNotes = meta.notes || '';

  // Header
  document.getElementById('lm-email').textContent = contact.email || contact.phone || '';
  const sub = [
    contact.phone,
    resolveContactCompany(contact),
    contact.address,
  ].filter(Boolean).join(' · ');
  document.getElementById('lm-meta-sub').textContent = sub;

  // Notes
  document.getElementById('lm-notes').value = _panelNotes;

  // Clear custom input
  document.getElementById('lm-custom-input').value = '';

  _renderPanelPresets();
  _renderPanelActiveTags();

  document.getElementById('panel-lead-meta').classList.add('open');
}

function _renderPanelPresets() {
  const wrap = document.getElementById('lm-presets');
  if (!wrap) return;
  wrap.innerHTML = '';
  PRESET_TAGS.forEach(pt => {
    const isActive = _panelTags.includes(pt.label);
    const chip = document.createElement('button');
    chip.className = 'lm-preset-chip' + (isActive ? ' active' : '');
    chip.textContent = pt.label;
    chip.style.setProperty('--chip-color', pt.color);
    chip.style.setProperty('--chip-bg', pt.bg);
    chip.style.setProperty('--chip-border', pt.border);
    chip.addEventListener('click', () => {
      if (_panelTags.includes(pt.label)) {
        _panelTags = _panelTags.filter(t => t !== pt.label);
        chip.classList.remove('active');
      } else {
        _panelTags.push(pt.label);
        chip.classList.add('active');
      }
      _renderPanelActiveTags();
    });
    wrap.appendChild(chip);
  });
}

function _renderPanelActiveTags() {
  const wrap = document.getElementById('lm-active-tags');
  if (!wrap) return;
  if (!_panelTags.length) {
    wrap.style.display = 'none';
    wrap.innerHTML = '';
    return;
  }
  wrap.style.display = 'flex';
  wrap.innerHTML = '';
  _panelTags.forEach(tag => {
    const preset = PRESET_TAGS.find(p => p.label === tag);
    const pill = document.createElement('span');
    pill.className = 'lm-active-tag';
    if (preset) {
      pill.style.setProperty('--chip-color', preset.color);
      pill.style.setProperty('--chip-bg', preset.bg);
      pill.style.setProperty('--chip-border', preset.border);
    }
    pill.innerHTML = `${escapeHtml(tag)}<button class="lm-tag-remove" aria-label="Remove">×</button>`;
    pill.querySelector('.lm-tag-remove').addEventListener('click', () => {
      _panelTags = _panelTags.filter(t => t !== tag);
      _renderPanelPresets();
      _renderPanelActiveTags();
    });
    wrap.appendChild(pill);
  });
}

function _addCustomTag() {
  const input = document.getElementById('lm-custom-input');
  if (!input) return;
  const val = input.value.trim();
  if (!val) return;
  if (!_panelTags.includes(val)) {
    _panelTags.push(val);
    _renderPanelPresets();
    _renderPanelActiveTags();
  }
  input.value = '';
}

async function _saveLeadPanelAndClose() {
  const key = _contactKey(_panelContact);
  if (key) {
    _panelNotes = (document.getElementById('lm-notes')?.value || '').trim();
    _leadMetaCache[key] = { tags: [..._panelTags], notes: _panelNotes };
    await _saveLeadMetaStorage();
    _refreshAllRowIndicators();
    showToast('Saved');
  }
  document.getElementById('panel-lead-meta').classList.remove('open');
  _panelContact = null;
}

function bindLeadMetaEvents() {
  document.getElementById('lm-close')?.addEventListener('click', () => {
    _saveLeadPanelAndClose();
  });

  document.getElementById('panel-lead-meta')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) _saveLeadPanelAndClose();
  });

  document.getElementById('lm-save-btn')?.addEventListener('click', () => {
    _saveLeadPanelAndClose();
  });

  document.getElementById('lm-add-btn')?.addEventListener('click', () => {
    _addCustomTag();
  });

  document.getElementById('lm-custom-input')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); _addCustomTag(); }
  });
}


function _feedbackDisplayLabel(val) {
  const map = {
    'sent-replied':  'Sent — got reply',
    'sent-noreply':  'Sent — no reply',
    'realbounce':    'Real bounce',
    'didnotsend':    'Did not send',
  };
  return map[(val || '').toLowerCase()] || val || '';
}

async function _persistSessionFeedback() {
  if (!_currentSession) return;
  // Recompute stats with updated feedback
  _currentSession.stats = HistoryStorage.computeStats(_currentSession.contacts);
  const data = await HistoryStorage.load();
  const idx  = (data.sessions || []).findIndex(s => s.id === _currentSession.id);
  if (idx !== -1) {
    data.sessions[idx] = _currentSession;
    await HistoryStorage.save(data);
    // Refresh the session in _allSessions too
    const allIdx = _allSessions.findIndex(s => s.id === _currentSession.id);
    if (allIdx !== -1) _allSessions[allIdx] = _currentSession;
  }
}


/* ═══════════════════════════════════════════════════════════
   DETAIL VIEW — EVENTS
═══════════════════════════════════════════════════════════ */

function bindDetailEvents() {
  // Back to list
  document.getElementById('btn-detail-back')?.addEventListener('click', () => {
    document.getElementById('hview-detail').classList.remove('active');
    document.getElementById('hview-list').classList.add('active');
    _currentSession = null;
    window.scrollTo(0, 0);
  });

  // Filter tabs
  document.querySelectorAll('#detail-filter-tabs .ftab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#detail-filter-tabs .ftab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      _statusFilter = btn.dataset.filter;
      renderContactRows();
    });
  });

  // Select All
  document.getElementById('btn-select-all-detail')?.addEventListener('click', () => {
    document.querySelectorAll('#detail-contacts .row-check input').forEach(cb => {
      cb.checked = true;
    });
  });

  // Select Invalid Only
  document.getElementById('btn-select-invalid-detail')?.addEventListener('click', () => {
    document.querySelectorAll('#detail-contacts .result-row').forEach(row => {
      const sdot = row.querySelector('.sdot');
      const cb   = row.querySelector('.row-check input');
      if (!sdot || !cb) return;
      const isInvalid = sdot.classList.contains('s-invalid') || sdot.classList.contains('s-bounce');
      cb.checked = isInvalid;
    });
  });

  // Download button (opens modal)
  document.getElementById('btn-detail-download')?.addEventListener('click', () => {
    openDownloadModal();
  });

  // Close feedback dropdowns on outside click
  document.addEventListener('click', e => {
    if (!e.target.closest('.feedback-wrap')) {
      document.querySelectorAll('.feedback-dd.open').forEach(d => d.classList.remove('open'));
    }
  });
}


/* ═══════════════════════════════════════════════════════════
   DOWNLOAD MODAL
═══════════════════════════════════════════════════════════ */

function _refreshHistoryExportModalUI() {
  const cfg = window.Config || {};
  const limit = cfg.FREE_CSV_EXPORT_LIMIT ?? 25;
  const csvDesc = document.querySelector('#btn-dl-csv .modal-opt-desc');
  const sheetsDesc = document.querySelector('#btn-dl-sheets .modal-opt-desc');
  const sheetsBtn = document.getElementById('btn-dl-sheets');

  if (csvDesc) {
    csvDesc.textContent = _historyIsPremium
      ? 'Save a file to your computer'
      : (cfg.COPY_EXPORT_CSV_FREE || `Export up to ${limit} rows — sample your first leads`);
  }
  if (sheetsDesc) {
    sheetsDesc.textContent = _historyIsPremium
      ? 'Append to existing or create new'
      : (cfg.COPY_EXPORT_SHEETS_FREE || 'Preview only — PRO unlocks real Google Sheets export');
  }
  if (sheetsBtn) sheetsBtn.classList.toggle('modal-opt-locked', !_historyIsPremium);
}

function openDownloadModal() {
  if (!_currentSession) return;
  const checkedRows = [...document.querySelectorAll('#detail-contacts .row-check input:checked')];
  const count = checkedRows.length || (_currentSession.contacts || []).length;
  const limit = window.Config?.FREE_CSV_EXPORT_LIMIT ?? 25;
  let note = `${count.toLocaleString()} contact${count !== 1 ? 's' : ''} ready to export`;
  if (!_historyIsPremium && count > limit) {
    note += ` · Free exports first ${limit} rows — PRO unlocks your full pipeline`;
  }
  document.getElementById('modal-count-note').textContent = note;
  _refreshHistoryExportModalUI();
  document.getElementById('modal-download').classList.add('open');
}

function getExportContacts() {
  // Returns checked contacts, or all if none checked
  const rows     = [...document.querySelectorAll('#detail-contacts .result-row')];
  const checked  = rows.filter(r => r.querySelector('.row-check input')?.checked);
  const contacts = (checked.length ? checked : rows).map(r => r._contact).filter(Boolean);
  // Convert to Exporter format
  const emailContacts = contacts.map(c => ({
    email:               c.email       || '',
    phone:               c.phone       || '',
    sourceUrl:           c.sourceUrl   || '',
    sourceType:          c.sourceType  || 'Website',
    verificationStatus:  c.verificationStatus || 'unverified',
    feedbackStatus:      c.feedbackStatus     || '',
    dateExtracted:       c.dateExtracted      || '',
    socialLinks:         c.socialLinks        || [],
    businessName:        resolveContactCompany(c),
  }));
  const phoneContacts = contacts
    .filter(c => c.phone)
    .map(c => ({ phone: c.phone, sourceUrl: c.sourceUrl || '', socialLinks: c.socialLinks || [] }));
  return { emailContacts, phoneContacts };
}

function bindModalEvents() {
  // Close download modal
  document.getElementById('modal-close')?.addEventListener('click', () => {
    document.getElementById('modal-download').classList.remove('open');
  });
  document.getElementById('modal-download')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) e.currentTarget.classList.remove('open');
  });

  // CSV download
  document.getElementById('btn-dl-csv')?.addEventListener('click', () => {
    document.getElementById('modal-download').classList.remove('open');
    const raw = getExportContacts();
    if (!raw.emailContacts.length) { showToast('No contacts to export', true); return; }

    const capped = window.Subscription.capExportContacts(
      raw.emailContacts,
      raw.phoneContacts,
      _historyIsPremium
    );

    if (typeof window.Exporter !== 'undefined') {
      const slug = (_currentSession?.name || 'history').replace(/[^a-z0-9]/gi, '_').toLowerCase();
      window.Exporter.exportCsv(
        capped.emailContacts,
        capped.phoneContacts,
        `leads_${slug}.csv`
      );
      if (capped.capped) {
        showToast(
          `Exported ${capped.exported} of ${capped.total} rows — PRO unlocks full export for your pipeline`,
          true
        );
      } else {
        showToast('CSV downloaded!');
      }
    } else {
      _fallbackCsvDownload(capped.emailContacts, capped.phoneContacts);
    }
  });

  // Google Sheets — preview (Free) / OAuth export (Unlimited)
  document.getElementById('btn-dl-sheets')?.addEventListener('click', async () => {
    document.getElementById('modal-download').classList.remove('open');
    const { emailContacts, phoneContacts } = getExportContacts();
    if (!emailContacts.length) { showToast('No contacts to export', true); return; }

    if (!_historyIsPremium) {
      if (typeof window.Exporter?.showSheetsPreviewModal === 'function') {
        window.Exporter.showSheetsPreviewModal(emailContacts, phoneContacts, {
          onUpgrade: () => {
            const url = window.Config?.UPGRADE_URL || 'https://leadexcavator.com/upgrade';
            chrome.tabs?.create({ url }) || window.open(url, '_blank');
          },
        });
      } else {
        showToast('Google Sheets export requires PRO — build your lead pipeline', true);
      }
      return;
    }

    if (typeof window.Exporter !== 'undefined') {
      await window.Exporter.exportSheets(emailContacts, phoneContacts, {
        onSuccess: url => {
          showToast('Exported to Google Sheets!');
          window.open(url, '_blank');
        },
        onError:  msg  => showToast(msg || 'Export failed', true),
        onStatus: msg  => showToast(msg),
      });
    } else {
      showToast('Exporter not available — use CSV instead', true);
    }
  });

  // Confirm clear all
  document.getElementById('btn-confirm-cancel')?.addEventListener('click', () => {
    document.getElementById('modal-confirm').classList.remove('open');
  });
  document.getElementById('modal-confirm')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) e.currentTarget.classList.remove('open');
  });
  document.getElementById('btn-confirm-delete')?.addEventListener('click', async () => {
    document.getElementById('modal-confirm').classList.remove('open');
    await HistoryStorage.clearAll();
    _allSessions = [];
    _storedSessionCount = 0;
    _renderRetentionBanner();
    renderList();
    showToast('History cleared');
  });
}

/* Fallback CSV when Exporter is unavailable */
function _fallbackCsvDownload(emailContacts, phoneContacts) {
  const mapStatus = window.Exporter?.mapVerificationStatus || (s => s || 'unverified');
  const headers = ['Email','Phone','Company','Source URL','Source Type','Verification Status','Feedback','Date'];
  const rows    = emailContacts.map(c => [
    c.email, c.phone, _extractCompany(c.sourceUrl),
    c.sourceUrl, c.sourceType,
    mapStatus(c.verificationStatus), c.feedbackStatus, c.dateExtracted,
  ]);
  const csv  = [headers, ...rows].map(r => r.map(_csvCell).join(',')).join('\r\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = Object.assign(document.createElement('a'), { href: url, download: 'leads_history.csv', style: 'display:none' });
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
  showToast('CSV downloaded!');
}

function _extractCompany(url) {
  try {
    return new URL(url || '').hostname.replace(/^www\./,'').split('.')[0];
  } catch (_) { return ''; }
}

function _csvCell(v) {
  const s = String(v == null ? '' : v);
  return (s.includes(',') || s.includes('"') || s.includes('\n'))
    ? '"' + s.replace(/"/g,'""') + '"' : s;
}
