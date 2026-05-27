/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — background.js (Service Worker)
   Handles:
   1. Open Side Panel when extension icon is clicked
   2. Detect tab navigation → notify side panel of new URL
   3. Chrome notifications when bulk CSV processing finishes
   4. Saving / clearing interrupted bulk progress to storage
   5. Notification click — opens side panel
   6. First-install referral attribution (capture ?ref= code)
═══════════════════════════════════════════════════════════ */

'use strict';

// ─── Notification IDs ─────────────────────────────────────
const NOTIF_BULK_DONE      = 'le_bulk_done';
const REFERRAL_WEBSITE_HOST = 'leadexcavator.com';


// ─── URL Fetcher (used by FETCH_URL message handler) ─────
//
// Fetches a URL and returns { ok, status, html }.
// Called from popup multi-page scan, BulkExtractor, and GMaps website scan.
// Runs inside the service worker so it's not subject to popup CSP or
// the same-origin restrictions of content scripts.
//
// Note: User-Agent is a forbidden header in fetch() — browsers silently
// ignore any attempt to set it, so UA rotation is not applied here.
//
// Adaptive timeouts (Faza 6.13): probes fail fast; confirmed pages get more time.
const FETCH_TIMEOUT_PROBE_MS = 5000;
const FETCH_TIMEOUT_PAGE_MS  = 15000;

function _resolveFetchTimeoutMs(msg) {
  if (msg && typeof msg.timeoutMs === 'number' && msg.timeoutMs > 0) return msg.timeoutMs;
  if (msg && msg.fetchKind === 'probe') return FETCH_TIMEOUT_PROBE_MS;
  return FETCH_TIMEOUT_PAGE_MS;
}

async function _fetchUrl(url, timeoutMs = FETCH_TIMEOUT_PAGE_MS) {
  const controller = new AbortController();
  const timer      = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(url, {
      method:      'GET',
      credentials: 'omit',
      signal:      controller.signal,
      headers: {
        'Accept':          'text/html,application/xhtml+xml,*/*;q=0.9',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control':   'no-cache',
      },
    });
    clearTimeout(timer);

    if (!resp.ok) {
      return { ok: false, status: resp.status, html: '', error: `HTTP ${resp.status}` };
    }

    const html = await resp.text();
    return { ok: true, status: resp.status, html };

  } catch (err) {
    clearTimeout(timer);
    const isAbort = err.name === 'AbortError';
    return { ok: false, status: 0, html: '', error: isAbort ? 'Timeout' : err.message };
  }
}


// ─── First-install: capture referral code ────────────────
//
// When a user has leadexcavator.com open (with ?ref=CODE or stored
// in localStorage) at the time of install, we read that code and
// store it as a pending attribution. The popup will send it to
// Supabase the first time it opens.

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason !== 'install') return;

  try {
    // Look for any open tab on the referral website
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (!tab.id || !tab.url) continue;

      let host = '';
      try { host = new URL(tab.url).hostname.replace(/^www\./, ''); } catch (_) { continue; }
      if (!host.includes(REFERRAL_WEBSITE_HOST)) continue;

      // Execute a small script to extract the referral code
      let results;
      try {
        results = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            // 1. Check URL params first (?ref=CODE)
            const urlParam = new URLSearchParams(location.search).get('ref');
            if (urlParam && /^[a-z0-9]{6,12}$/.test(urlParam)) return urlParam;
            // 2. Check localStorage (stored by the website on link click)
            try {
              const stored = localStorage.getItem('le_pending_referral');
              if (stored && /^[a-z0-9]{6,12}$/.test(stored)) return stored;
            } catch (_) {}
            return null;
          },
        });
      } catch (_) {
        continue; // Can't inject into this tab (e.g. chrome:// page)
      }

      const refCode = results?.[0]?.result;
      if (refCode) {
        // Store for popup to pick up and send to Supabase
        await chrome.storage.local.set({
          le_referred_by:         refCode,
          le_referred_by_pending: true,
        });
        console.log('[background] Referral code captured on install:', refCode);

        // Clear the pending code from the website's localStorage
        chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            try { localStorage.removeItem('le_pending_referral'); } catch (_) {}
          },
        }).catch(() => {});

        break; // Only need one
      }
    }
  } catch (e) {
    // Non-critical — referral tracking must never break the extension
    console.warn('[background] Install referral detection failed:', e.message);
  }
});


// ─── Real-time referral code capture + topup success detection ────
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete') return;
  if (!tab.url) return;
  // Quick bail-out: only process tabs on our website (avoids parsing URL for every tab load)
  if (!tab.url.includes(REFERRAL_WEBSITE_HOST)) return;

  let url;
  try { url = new URL(tab.url); } catch (_) { return; }

  const host = url.hostname.replace(/^www\./, '');

  // ── Topup success detection ──────────────────────────────
  if (host.includes(REFERRAL_WEBSITE_HOST) && url.searchParams.get('topup') === 'success') {
    try {
      // Invalidate local topup cache so widget reflects new credits on next open
      await chrome.storage.local.remove(['le_verif_topup']);
      await chrome.storage.local.set({ le_topup_confirmed: true });
      // Notify side panel if open
      chrome.runtime.sendMessage({ type: 'ZB_TOPUP_CONFIRMED' }).catch(() => {});
    } catch (_) {}
  }

  // ── Referral code capture ────────────────────────────────
  if (!host.includes(REFERRAL_WEBSITE_HOST)) return;

  const ref = url.searchParams.get('ref');
  if (!ref || !/^[a-z0-9]{6,12}$/.test(ref)) return;

  try {
    const stored = await chrome.storage.local.get(['le_referred_by', 'le_referral_code']);

    // Don't overwrite existing attribution (first-touch)
    if (stored.le_referred_by) return;

    // Don't self-attribute (user visiting their own referral link)
    if (stored.le_referral_code === ref) return;

    await chrome.storage.local.set({
      le_referred_by:         ref,
      le_referred_by_pending: true,
    });
    console.log('[background] Referral code captured from navigation:', ref);
  } catch (_) {}
});

// ─── Side Panel: track open state via port ───────────────
let _panelPort = null;

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'le-side-panel') return;
  _panelPort = port;
  port.onDisconnect.addListener(() => { _panelPort = null; });
});

// ─── Side Panel: toggle on icon click ────────────────────
chrome.action.onClicked.addListener((tab) => {
  if (_panelPort) {
    if (typeof chrome.sidePanel.close === 'function') {
      chrome.sidePanel.close({ windowId: tab.windowId });
    }
  } else {
    chrome.sidePanel.open({ windowId: tab.windowId });
  }
});


// ─── Tab Navigation Detection → notify side panel ────────

const _NON_INJECTABLE_PREFIXES = ['chrome://', 'chrome-extension://', 'edge://', 'about:', 'devtools://'];

function _isInjectableUrl(url) {
  if (!url) return false;
  return !_NON_INJECTABLE_PREFIXES.some(p => url.startsWith(p));
}

/**
 * Ensures content/content.js is ready before the user scans.
 * PING first to avoid double-injection when manifest content_scripts already ran.
 */
async function _preinjectContentScript(tabId) {
  if (!tabId) return;
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'PING' });
    return;
  } catch (_) {
    // Not injected yet (extension reload, SPA, or race before document_idle)
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content/content.js'],
    });
  } catch (_) {
    // Restricted page — ignore
  }
}

/**
 * Sends a PAGE_CHANGED message to the side panel.
 * Silently ignores errors when the panel is closed.
 */
function notifyPageChanged(url, title) {
  if (!_isInjectableUrl(url)) return;

  chrome.runtime.sendMessage({
    type:  'PAGE_CHANGED',
    url,
    title: title || '',
  }).catch(() => {
    // Side panel is closed — nothing to do
  });
}

function _onActiveTabReady(tabId, url, title) {
  if (_isInjectableUrl(url)) {
    _preinjectContentScript(tabId).catch(() => {});
  }
  notifyPageChanged(url, title);
}

// Page finishes loading in the active tab
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.active && tab.url) {
    _onActiveTabReady(tabId, tab.url, tab.title);
  }
});

// User switches to a different tab
chrome.tabs.onActivated.addListener(({ tabId }) => {
  chrome.tabs.get(tabId, (tab) => {
    if (chrome.runtime.lastError) return;
    if (tab.url) _onActiveTabReady(tabId, tab.url, tab.title);
  });
});

// User switches to a different window
chrome.windows.onFocusChanged.addListener((windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) return;
  chrome.tabs.query({ active: true, windowId }, (tabs) => {
    const tab = tabs[0];
    if (tab?.url) _onActiveTabReady(tab.id, tab.url, tab.title);
  });
});


// ─── Message Handler ──────────────────────────────────────

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {

  // ── URL Fetch (multi-page scan + BulkExtractor CSV mode) ──
  // popup.js sends { type: 'FETCH_URL', url, fetchKind?: 'probe'|'page' }
  // extractor.js BulkExtractor sends { action: 'fetchUrl', url, fetchKind?: 'page' }
  if (msg.type === 'FETCH_URL' || msg.action === 'fetchUrl') {
    const url = msg.url;
    if (!url) {
      sendResponse({ status: 0, html: '', error: 'No URL provided' });
      return true;
    }

    _fetchUrl(url, _resolveFetchTimeoutMs(msg)).then(sendResponse);
    return true;
  }

  switch (msg.type) {

    // Side panel / CSV screen signals that bulk processing is done
    case 'BULK_CSV_COMPLETE': {
      const count    = msg.count    || 0;
      const filename = msg.filename || 'file.csv';

      // Clear any saved interrupted-bulk state
      chrome.storage.local.remove('le_bulk_interrupted');

      // Show Chrome notification (works even if extension is closed)
      chrome.notifications.create(NOTIF_BULK_DONE, {
        type:    'basic',
        iconUrl: chrome.runtime.getURL('assets/icon128.png'),
        title:   'Extraction complete!',
        message: `${count.toLocaleString()} contact${count !== 1 ? 's' : ''} extracted from ${filename}`,
        priority: 1,
      });

      sendResponse({ ok: true });
      break;
    }

    // Side panel saves incremental bulk progress so it survives a browser close
    case 'SAVE_BULK_PROGRESS': {
      const { processed, total, filename } = msg;
      if (processed < total) {
        chrome.storage.local.set({
          le_bulk_interrupted: { processed, total, filename, savedAt: Date.now() },
        });
      } else {
        chrome.storage.local.remove('le_bulk_interrupted');
      }
      sendResponse({ ok: true });
      break;
    }

    // Side panel signals user discarded the interrupted bulk run
    case 'DISCARD_BULK_PROGRESS': {
      chrome.storage.local.remove('le_bulk_interrupted');
      sendResponse({ ok: true });
      break;
    }

    default:
      break;
  }

  // Return true to keep the message channel open for async sendResponse
  return true;
});


// ─── Notification Click — open side panel ────────────────

chrome.notifications.onClicked.addListener(notifId => {
  if (notifId === NOTIF_BULK_DONE) {
    chrome.notifications.clear(NOTIF_BULK_DONE);
    chrome.windows.getLastFocused({ populate: false }, (win) => {
      if (win?.id) chrome.sidePanel.open({ windowId: win.id });
    });
  }
});


// ─── Service Worker Activation ───────────────────────────

self.addEventListener('activate', () => {
  // No-op: service worker activates and stays alive for message handling
});
