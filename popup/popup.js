/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — popup.js  (Side Panel orchestrator)
   Navigation, PAGE_CHANGED, init wiring to popup/modules/*
═══════════════════════════════════════════════════════════ */

'use strict';

// ─── Current Page Tracking ───────────────────────────────

let _currentPageHostname = '';

function _hostnameFromUrl(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url || '—';
  }
}

function updateCurrentPage(url) {
  const hostname = _hostnameFromUrl(url);
  _currentPageHostname = hostname;
  const bar = document.getElementById('current-page-url');
  if (bar) bar.textContent = hostname || '—';
}

if (typeof chrome !== 'undefined' && chrome.runtime?.connect) {
  chrome.runtime.connect({ name: 'le-side-panel' });
}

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

chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  if (tabs[0]?.url) updateCurrentPage(tabs[0].url);
});


// ─── Screen Navigation ───────────────────────────────────

const screens = document.querySelectorAll('.screen');

const NAV_SCREEN_MAP = {
  'screen-main':    'nav-home',
  'screen-history': 'btn-history',
  'screen-stats':   'btn-stats',
};

function _updateBottomNav(screenId) {
  document.querySelectorAll('.bottom-nav-btn').forEach(btn => btn.classList.remove('active'));
  const activeId = NAV_SCREEN_MAP[screenId];
  if (activeId) document.getElementById(activeId)?.classList.add('active');
}

function showScreen(id) {
  screens.forEach(s => s.classList.toggle('active', s.id === id));
  _updateBottomNav(id);
  if (typeof window._syncZbWidgetVisibility === 'function') window._syncZbWidgetVisibility();
}

document.querySelectorAll('[data-nav]').forEach(btn => {
  btn.addEventListener('click', () => showScreen(btn.dataset.nav));
});

document.querySelectorAll('[data-back]').forEach(btn => {
  btn.addEventListener('click', () => showScreen('screen-main'));
});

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


// ─── External page shortcuts ──────────────────────────────

document.getElementById('btn-settings')?.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('pages/settings.html') });
});

document.getElementById('btn-graphify')?.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('pages/graphify.html') });
});

document.getElementById('btn-go-settings')?.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('pages/settings.html') });
});


// ─── Init ─────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.get(['le_theme'], r => {
      const theme = r.le_theme || 'dark';
      document.documentElement.setAttribute('data-theme', theme);
      try { localStorage.setItem('le_theme', theme); } catch (_) {}
    });
  }

  _storageGet(['le_csv_delimiter'], d => {
    window._csvDelimiter = d.le_csv_delimiter || ';';
  });

  _storageGet(['le_icp_keywords', 'le_history'], d => {
    window.Scan.setIcpKeywords(d.le_icp_keywords);
    window.Scan.indexHistoryHosts(d.le_history?.sessions || []);
  });

  window.HistoryBridge?.migrateScanHistoryOnce?.();

  initOnboarding();
  resetMonthlyQuotas(() => {
    window.QuotaUX.init(() => {
      window.CsvBulk.initQuota();
      window.Scan.initQuota();
      window.OutreachUI.initQuota();
      window.Gmaps.initQuota();
    });
  });
  window.CsvBulk.initResumeBanner();
  window.Scan.init();
  window.Account.init();
  setTimeout(() => window.Account.initReferralStats(), 350);
  _initPopupLeadMeta();
  _initRecentActivity();
  window.OutreachUI.init();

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
      if (keys.some(k => PLAN_KEYS.has(k) || CSV_KEYS.has(k) || SCAN_KEYS.has(k) || OUTREACH_KEYS.has(k) || GMAPS_KEYS.has(k))) {
        window.CsvBulk.initQuota();
        window.Scan.initQuota();
        window.OutreachUI.initQuota();
        window.Gmaps.initQuota();
      }
      if ('le_theme' in changes) {
        const theme = changes['le_theme'].newValue || 'dark';
        document.documentElement.setAttribute('data-theme', theme);
        try { localStorage.setItem('le_theme', theme); } catch (_) {}
      }
    });
  }
});


// ─── Star rating strip ────────────────────────────────────

(function initRatingStrip() {
  const STORE_URL = 'https://chromewebstore.google.com/detail/lead-excavator/reviews';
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

  highlight(0);

  const REVIEW_URL = 'https://chromewebstore.google.com/detail/lead-excavator/reviews?utm_source=ext_rating#reviews-write';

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
