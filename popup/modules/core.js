/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — popup/modules/core.js
   Shared storage, toast, HTML helpers, quota rings, Stripe checkout
═══════════════════════════════════════════════════════════ */

'use strict';

const PAYMENT_URL = 'https://leadexcavator.com/upgrade';
const QUOTA_RING_CIRC = 100;

function _storageGet(keys, cb) {
  if (window.Storage) {
    window.Storage.get(keys).then(cb);
  } else if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.get(keys, cb);
  } else {
    const result = {};
    keys.forEach(k => {
      const v = localStorage.getItem(k);
      if (v !== null) {
        try { result[k] = JSON.parse(v); } catch { result[k] = v; }
      }
    });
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

function _escHtml(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function _linkedinDedupSlot(link) {
  if (!link?.url || link.platform !== 'LinkedIn') return link?.platform || '';
  const url = link.url.toLowerCase();
  if (url.includes('/company/') || url.includes('/showcase/')) return 'LinkedIn:company';
  if (url.includes('/in/') || url.includes('/pub/')) return 'LinkedIn:personal';
  return 'LinkedIn:other';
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
    const platformSlot = _linkedinDedupSlot(s) || s.platform;
    if (platformSlot) {
      if (seenPlatform.has(platformSlot)) return false;
      seenPlatform.add(platformSlot);
    }
    return true;
  });
}

function _getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function _setMainQuotaRingsVisible(unlimited) {
  const row = document.getElementById('main-quota-rings');
  if (row) row.style.display = unlimited ? 'none' : '';
}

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

function _openTab(url) {
  if (typeof chrome !== 'undefined' && chrome.tabs) {
    chrome.tabs.create({ url });
  } else {
    window.open(url, '_blank');
  }
}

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

async function openStripeCheckout() {
  const mainBtn = document.getElementById('btn-upgrade-pro');
  if (mainBtn?.disabled) return;

  const referralReady = typeof window.Referral?.createCheckout === 'function';
  if (!referralReady) {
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

document.getElementById('btn-csv-limit-upgrade')?.addEventListener('click', openStripeCheckout);
document.getElementById('btn-limit-upgrade')?.addEventListener('click', openStripeCheckout);
document.getElementById('btn-gmaps-limit-upgrade')?.addEventListener('click', openStripeCheckout);
document.getElementById('btn-go-upgrade')?.addEventListener('click', openStripeCheckout);
document.getElementById('btn-upgrade-pro')?.addEventListener('click', openStripeCheckout);
document.getElementById('btn-header-upgrade')?.addEventListener('click', openStripeCheckout);

/**
 * Walk .le-card elements and build contact objects for Exporter.
 * @param {string|NodeList|HTMLCollection} [source]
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
    cards = source;
  }

  Array.from(cards).forEach(card => {
    const sourceUrl          = card.dataset.sourceUrl     || '';
    const businessName       = card.dataset.businessName  || '';
    const sourceType         = card.dataset.sourceType    || 'Website';
    const dateExtracted      = card.dataset.dateExtracted || new Date().toISOString();
    const verificationStatus = card.dataset.verification  || 'unverified';

    let socialLinks = [];
    try { socialLinks = JSON.parse(card.dataset.socialLinks || '[]'); } catch (_) {}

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

    const phonesStr = (card.dataset.phones || '').trim();
    phonesStr.split(',').map(p => p.trim()).filter(Boolean).forEach(phone => {
      phoneContacts.push({ phone, sourceUrl, dateExtracted, socialLinks });
    });
  });

  return { emailContacts, phoneContacts };
}

const _QUOTA_USAGE_KEYS = [
  'le_scan_count', 'le_scan_month',
  'le_outreach_count', 'le_outreach_month',
  'le_gmaps_count', 'le_gmaps_month',
  'le_bulk_urls', 'le_bulk_month',
  'le_quota_reset_version',
  'le_usage',
];

/** Force all Free-plan monthly usage counters to zero (dev console: resetAllUsageQuotas()). */
function resetAllUsageQuotas(cb) {
  const month = _getCurrentMonth();
  const scanLimit = window.Config?.FREE_SCAN_MONTH_LIMIT ?? 25;
  const resetVersion = window.Config?.QUOTA_RESET_VERSION ?? 0;
  _storageSet({
    le_scan_count: 0,
    le_scan_month: month,
    le_outreach_count: 0,
    le_outreach_month: month,
    le_gmaps_count: 0,
    le_gmaps_month: month,
    le_bulk_urls: 0,
    le_bulk_month: month,
    le_usage: { count: 0, month, limit: scanLimit },
    le_quota_reset_version: resetVersion,
  }, cb || (() => {}));
}

/** Reset Free-plan monthly usage counters when the month is stale or QUOTA_RESET_VERSION bumped. */
function resetMonthlyQuotas(cb) {
  const month = _getCurrentMonth();
  const resetVersion = window.Config?.QUOTA_RESET_VERSION ?? 0;
  const scanLimit = window.Config?.FREE_SCAN_MONTH_LIMIT ?? 25;

  _storageGet(_QUOTA_USAGE_KEYS, data => {
    const storedVersion = parseInt(data.le_quota_reset_version || 0, 10);
    const forceReset = resetVersion > storedVersion;
    const patch = {};

    if (forceReset || data.le_scan_month !== month) {
      patch.le_scan_count = 0;
      patch.le_scan_month = month;
    }
    if (forceReset || data.le_outreach_month !== month) {
      patch.le_outreach_count = 0;
      patch.le_outreach_month = month;
    }
    if (forceReset || data.le_gmaps_month !== month) {
      patch.le_gmaps_count = 0;
      patch.le_gmaps_month = month;
    }
    if (forceReset || data.le_bulk_month !== month) {
      patch.le_bulk_urls = 0;
      patch.le_bulk_month = month;
    }
    if (forceReset) {
      patch.le_usage = { count: 0, month, limit: scanLimit };
      patch.le_quota_reset_version = resetVersion;
    }

    if (Object.keys(patch).length === 0) {
      if (cb) cb();
      return;
    }
    _storageSet(patch, cb || (() => {}));
  });
}

window.resetMonthlyQuotas = resetMonthlyQuotas;
window.resetAllUsageQuotas = resetAllUsageQuotas;
