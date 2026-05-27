/* Lead Excavator — popup/modules.bundle.js (generated; npm run build:popup) */
/* ── popup/modules/core.js ── */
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


/* ── popup/modules/quota-ux.js ── */
/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — popup/modules/quota-ux.js
   Quota limit UX: blur card content + PRO pill overlay (no size change)
═══════════════════════════════════════════════════════════ */

'use strict';

window.QuotaUX = (() => {
  const FEATURES = {
    scan: {
      heroId: 'btn-manual',
      subBtnIds: ['btn-new-scan', 'btn-scan-refresh'],
    },
    csv: {
      heroId: 'btn-csv',
      hasDropzone: true,
    },
    gmaps: {
      heroId: 'btn-maps',
      subBtnIds: ['btn-gmaps-open-extract'],
    },
    outreach: {
      heroId: 'btn-outreach',
      subBtnIds: ['btn-outreach-generate', 'btn-outreach-regen-bottom', 'btn-outreach-regenerate'],
    },
  };

  const _state = {};

  function _setBtnDisabled(id, disabled) {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.disabled = disabled;
    btn.classList.toggle('btn-disabled', disabled);
    btn.setAttribute('aria-disabled', disabled ? 'true' : 'false');
  }

  function _setBtnsDisabled(ids, disabled) {
    (ids || []).forEach(id => _setBtnDisabled(id, disabled));
  }

  function _heroEl(feature) {
    const id = FEATURES[feature]?.heroId;
    return id ? document.getElementById(id) : null;
  }

  function _resetFeatureVisuals(feature) {
    const meta = FEATURES[feature];
    if (!meta) return;

    _setBtnDisabled(meta.heroId, false);
    _setBtnsDisabled(meta.subBtnIds, false);

    const hero = _heroEl(feature);
    if (hero) {
      hero.classList.remove('hero-action-btn--at-limit');
      const pill = hero.querySelector('.hero-action-pro-pill');
      if (pill) {
        pill.hidden = true;
        pill.onclick = null;
      }
    }

    if (feature === 'csv') _applyDropzoneState(false);
  }

  function _setHeroPillLocked(feature) {
    const hero = _heroEl(feature);
    if (!hero) return;
    hero.classList.add('hero-action-btn--at-limit');
    const pill = hero.querySelector('.hero-action-pro-pill');
    if (pill) {
      pill.hidden = false;
      pill.onclick = e => {
        e.preventDefault();
        e.stopPropagation();
        openStripeCheckout();
      };
    }
  }

  function _applyDropzoneState(atLimit) {
    const dropzone = document.getElementById('dropzone');
    const csvInput = document.getElementById('csv-input');
    if (!dropzone) return;
    dropzone.classList.toggle('dropzone-locked', atLimit);
    if (csvInput) csvInput.disabled = atLimit;
  }

  function isAtLimit(feature) {
    const s = _state[feature];
    return !!(s && s.atLimit && !s.unlimited);
  }

  function applyLimitUX(feature, atLimit, unlimited) {
    _state[feature] = { atLimit: !!atLimit, unlimited: !!unlimited };
    const meta = FEATURES[feature];
    if (!meta) return;

    _resetFeatureVisuals(feature);

    if (unlimited || !atLimit) return;

    _setHeroPillLocked(feature);
    _setBtnsDisabled(meta.subBtnIds, true);
    if (meta.hasDropzone) _applyDropzoneState(true);
  }

  function onBlockedAction() {
    /* Inline promo boxes removed — quota rings + PRO pill are enough. */
  }

  function init(cb) {
    if (cb) cb();
  }

  return {
    init,
    applyLimitUX,
    onBlockedAction,
    isAtLimit,
  };
})();


/* ── popup/modules/onboarding.js ── */
/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — popup/modules/onboarding.js
   First-launch email capture + onboarding tips
═══════════════════════════════════════════════════════════ */

'use strict';

function initOnboarding() {
  _storageGet(['le_onboarding_done', 'le_google_email'], data => {
    if (data.le_google_email) {
      if (!data.le_onboarding_done) {
        document.getElementById('onboarding-overlay')?.classList.add('active');
      }
      return;
    }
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
  document.getElementById('email-capture-overlay')?.classList.add('active');
}

async function _saveEmail(email) {
  _storageSet({ le_google_email: email });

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
    document.getElementById('email-capture-error').textContent = 'Could not detect Google account. Enter email manually.';
  } catch (_) {
    document.getElementById('email-capture-error').textContent = 'Could not connect. Enter email manually.';
  } finally {
    if (!_success) {
      btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg> Continue with Google`;
      btn.disabled = false;
    }
  }
});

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
  _storageGet(['le_onboarding_done'], data => {
    if (!data.le_onboarding_done) {
      document.getElementById('onboarding-overlay')?.classList.add('active');
    }
  });
}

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


/* ── popup/modules/lead-meta.js ── */
/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — popup/modules/lead-meta.js
   Tags + notes per contact (history side panel)
═══════════════════════════════════════════════════════════ */

'use strict';

const _PLM_KEY = 'le_lead_meta';
const _PLM_PRESETS = [
  { label: 'Hot',           color: '#EF4444', bg: 'rgba(239,68,68,0.12)',    border: 'rgba(239,68,68,0.25)' },
  { label: 'Follow-up',     color: '#F97316', bg: 'rgba(249,115,22,0.12)',   border: 'rgba(249,115,22,0.25)' },
  { label: 'Interested',    color: '#22C55E', bg: 'rgba(34,197,94,0.12)',    border: 'rgba(34,197,94,0.25)' },
  { label: 'Client',        color: '#3B82F6', bg: 'rgba(59,130,246,0.12)',   border: 'rgba(59,130,246,0.25)' },
  { label: 'Not Interested',color: '#888888', bg: 'rgba(136,136,136,0.10)', border: 'rgba(136,136,136,0.20)' },
  { label: 'Ignore',        color: '#EAB308', bg: 'rgba(234,179,8,0.12)',    border: 'rgba(234,179,8,0.25)' },
];

let _plmCache    = {};
let _plmContact  = null;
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
    const miniWrap = row.querySelector('.le-mini-tags-wrap');
    if (miniWrap) miniWrap.innerHTML = _plmMiniTagsHtml(meta);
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


/* ── popup/modules/recent-activity.js ── */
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


/* ── popup/modules/history-bridge.js ── */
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


/* ── popup/modules/export-ui.js ── */
/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — popup/modules/export-ui.js
   Download modal, scan-page select-all, HubSpot/CSV/Sheets export
═══════════════════════════════════════════════════════════ */

'use strict';

window.ExportUI = (() => {
  const modalDownload = document.getElementById('modal-download');
  let _exportContactsOverride = null;
  let _allSelected = false;

  function openDownloadModal() {
    _storageGet(window.Subscription.STORAGE_KEYS, data => {
      refreshExportModalUI(window.Subscription.computeAccess(data).hasAccess);
      modalDownload.classList.add('open');
      modalDownload.style.display = '';
    });
  }

  function closeDownloadModal() {
    modalDownload.classList.remove('open');
    setTimeout(() => { modalDownload.style.display = 'none'; }, 200);
    _exportContactsOverride = null;
  }

  /** Update export modal copy for Free vs Unlimited (CSV cap, Sheets lock). */
  function refreshExportModalUI(unlimited) {
    const cfg = window.Config || {};
    const csvDesc = document.querySelector('#btn-dl-csv .modal-opt-desc');
    const sheetsDesc = document.querySelector('#btn-dl-sheets .modal-opt-desc');
    const sheetsBtn = document.getElementById('btn-dl-sheets');

    if (csvDesc) {
      csvDesc.textContent = unlimited
        ? 'Save a file to your computer'
        : (cfg.COPY_EXPORT_CSV_FREE || `Export up to ${cfg.FREE_CSV_EXPORT_LIMIT ?? 25} rows — sample your first leads`);
    }
    if (sheetsDesc) {
      sheetsDesc.textContent = unlimited
        ? 'Append to existing or create new'
        : (cfg.COPY_EXPORT_SHEETS_FREE || 'Preview only — PRO unlocks real Google Sheets export');
    }
    if (sheetsBtn) {
      sheetsBtn.classList.toggle('modal-opt-locked', !unlimited);
      sheetsBtn.setAttribute('aria-description', unlimited ? '' : 'PRO — build a lead pipeline with real Sheets export');
    }
  }

  function setExportOverride(contacts) {
    _exportContactsOverride = contacts;
  }

  function clearExportOverride() {
    _exportContactsOverride = null;
  }

  function openDownloadWithContacts(emailContacts, phoneContacts, noteText) {
    _exportContactsOverride = { emailContacts, phoneContacts };
    const note = document.getElementById('modal-count-note');
    if (note) {
      if (noteText) {
        note.textContent = noteText;
      } else {
        const ec = emailContacts.length;
        const pc = phoneContacts.length;
        note.textContent = `${ec} email${ec !== 1 ? 's' : ''}, ${pc} phone${pc !== 1 ? 's' : ''} ready to export`;
      }
    }
    openDownloadModal();
  }

  function _exportCapToast(capped, exported, total) {
    if (!capped) return;
    showToast(`Exported ${exported} of ${total} rows — PRO unlocks full export for your pipeline`);
  }

  function _incrementExportCount(count) {
    const n = Math.max(1, count || 1);
    _storageGet(['le_exports_count'], d => {
      _storageSet({ le_exports_count: (d.le_exports_count || 0) + n });
    });
  }

  function _runCappedFileExport(exportFn, label) {
    const override = _exportContactsOverride;
    closeDownloadModal();
    const raw = override || _collectContactsFromDOM();
    if (!raw.emailContacts.length) { showToast('No contacts to export'); return; }

    _storageGet(window.Subscription.STORAGE_KEYS, data => {
      const unlimited = window.Subscription.computeAccess(data).hasAccess;
      const capped = window.Subscription.capExportContacts(
        raw.emailContacts,
        raw.phoneContacts,
        unlimited
      );
      exportFn(capped.emailContacts, capped.phoneContacts);
      _incrementExportCount(capped.exported);
      if (capped.capped) {
        _exportCapToast(true, capped.exported, capped.total);
      } else {
        showToast(
          `${label} ${capped.exported} contact${capped.exported !== 1 ? 's' : ''}…`
        );
      }
    });
  }

  /** Update the scan-page selection count label and delete button visibility */
  function updateSelCount() {
    const selected = document.querySelectorAll('#cards-wrap .le-card.is-checked').length;
    const label = document.getElementById('sel-count-label');
    if (label) label.textContent = selected > 0 ? `${selected} selected` : '';
    const delBtn = document.getElementById('btn-delete-selected');
    if (delBtn) delBtn.classList.toggle('vis', selected > 0);
  }

  function resetSelectAllLabel() {
    _allSelected = false;
    const btn = document.getElementById('btn-select-all');
    if (btn) btn.textContent = 'Select All';
  }

  function _bindEvents() {
    document.getElementById('btn-download')?.addEventListener('click', openDownloadModal);
    document.getElementById('modal-close')?.addEventListener('click', closeDownloadModal);
    modalDownload?.addEventListener('click', e => {
      if (e.target === modalDownload) closeDownloadModal();
    });

    document.getElementById('btn-dl-hubspot')?.addEventListener('click', () => {
      _runCappedFileExport(
        (emails, phones) => window.Exporter.exportHubspotCsv(emails, phones),
        'Exporting'
      );
    });

    document.getElementById('btn-dl-csv')?.addEventListener('click', () => {
      _runCappedFileExport(
        (emails, phones) => window.Exporter.exportCsv(emails, phones),
        'Exporting'
      );
    });

    document.getElementById('btn-dl-sheets')?.addEventListener('click', () => {
      _storageGet(window.Subscription.STORAGE_KEYS, data => {
        const unlimited = window.Subscription.computeAccess(data).hasAccess;
        const override = _exportContactsOverride;
        closeDownloadModal();
        const { emailContacts, phoneContacts } = override || _collectContactsFromDOM();
        if (!emailContacts.length) { showToast('No contacts to export'); return; }

        if (!unlimited) {
          window.Exporter.showSheetsPreviewModal(emailContacts, phoneContacts, {
            onUpgrade: openStripeCheckout,
          });
          return;
        }

        window.Exporter.exportSheets(emailContacts, phoneContacts, {
          onStatus:  msg => showToast(msg),
          onError:   msg => {
            const isAuthErr = /auth|token|401|403|permission|sign.?in/i.test(msg);
            if (isAuthErr) {
              showErrorToast('Google connection lost — reconnect in Settings');
            } else {
              showErrorToast('Export failed — check your internet connection');
            }
          },
          onSuccess: url => {
            _incrementExportCount(emailContacts.length);
            showToast('Exported to Google Sheets!');
            if (typeof chrome !== 'undefined' && chrome.tabs) {
              chrome.tabs.create({ url });
            } else {
              window.open(url, '_blank');
            }
          },
        });
      });
    });

    document.getElementById('btn-select-all')?.addEventListener('click', () => {
      const cards = document.querySelectorAll('#cards-wrap .le-card');
      const allChecked = Array.from(cards).every(c => c.classList.contains('is-checked'));
      _allSelected = !allChecked;

      cards.forEach(card => {
        const chk = card.querySelector('.le-card-chk');
        if (chk) chk.classList.toggle('on', _allSelected);
        card.classList.toggle('is-checked', _allSelected);
      });

      const btn = document.getElementById('btn-select-all');
      if (btn) btn.textContent = _allSelected ? 'Deselect All' : 'Select All';

      updateSelCount();
    });
  }

  _bindEvents();

  return {
    openDownloadModal,
    closeDownloadModal,
    refreshExportModalUI,
    setExportOverride,
    clearExportOverride,
    openDownloadWithContacts,
    updateSelCount,
    resetSelectAllLabel,
  };
})();


/* ── popup/modules/stats.js ── */
/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — popup/modules/stats.js
   Stats screen in side panel (KPIs, activity chart, breakdown, top sites)
═══════════════════════════════════════════════════════════ */

'use strict';

window.Stats = (() => {
  let _activePeriod = '30';

  /**
   * statsScreenInit — reads le_history and renders stats for the active period.
   */
  function statsScreenInit() {
    const loading  = document.getElementById('stats-loading');
    const error    = document.getElementById('stats-error');
    const content  = document.getElementById('stats-content');
    const empty    = document.getElementById('stats-empty');

    loading.style.display  = '';
    error.style.display    = 'none';
    content.style.display  = 'none';
    empty.style.display    = 'none';

    try {
      chrome.storage.local.get([...window.Subscription.STORAGE_KEYS, 'le_history'], stored => {
        try {
          const { hasAccess } = window.Subscription.computeAccess(stored);
          const hist          = stored.le_history || { sessions: [] };
          const allSessions   = Array.isArray(hist.sessions) ? hist.sessions : [];
          const { visible: retained } = window.HistoryStats.resolveVisibleSessions(allSessions, hasAccess);

          const period     = _activePeriod;
          const periodDays = period === '7' ? 7 : period === '30' ? 30 : 0;
          const filtered   = periodDays
            ? window.HistoryStats.filterByPeriod(retained, periodDays)
            : retained;

          if (filtered.length === 0 && retained.length === 0) {
            loading.style.display = 'none';
            empty.style.display   = '';
            return;
          }

          const agg = window.HistoryStats.aggregateSessions(filtered, { phoneMode: 'all' });

          let prevEmails = 0, prevPhones = 0, prevMaps = 0, prevScans = 0;
          if (periodDays) {
            const now        = Date.now();
            const cutoff     = now - periodDays * 86400000;
            const prevCutoff = cutoff - periodDays * 86400000;
            const prevFiltered = retained.filter(s => {
              const ts = s.createdAt ? new Date(s.createdAt).getTime() : 0;
              return ts >= prevCutoff && ts < cutoff;
            });
            prevScans = prevFiltered.length;
            const prevAgg = window.HistoryStats.aggregateSessions(prevFiltered, { phoneMode: 'all' });
            prevEmails = prevAgg.emails;
            prevPhones = prevAgg.phones;
            prevMaps   = prevAgg.mapsBusinesses;
          }

          _setKpi('stat-total-scans', agg.scans);
          _setKpi('stat-emails',      agg.emails);
          _setKpi('stat-phones',      agg.phones);
          _setKpi('stat-maps',        agg.mapsBusinesses);

          if (periodDays) {
            _setDelta('stat-total-scans-delta', agg.scans, prevScans);
            _setDelta('stat-emails-delta',      agg.emails, prevEmails);
            _setDelta('stat-phones-delta',      agg.phones, prevPhones);
            _setDelta('stat-maps-delta',        agg.mapsBusinesses, prevMaps);
          } else {
            ['stat-total-scans-delta','stat-emails-delta','stat-phones-delta','stat-maps-delta']
              .forEach(id => { const el = document.getElementById(id); if (el) el.classList.add('hidden'); });
          }

          const activityMeta = document.getElementById('stats-activity-meta');
          const chartWrap    = document.getElementById('stats-chart-bars');
          const chartSkel    = document.getElementById('stats-chart-skeleton');
          const chartEmpty   = document.getElementById('stats-chart-empty');

          const buckets = window.HistoryStats.buildActivityBuckets(filtered, period);
          const maxVal  = Math.max(...Object.values(buckets), 1);
          const labels  = Object.keys(buckets).sort();

          if (activityMeta) {
            activityMeta.textContent = `${agg.totalLeads} lead${agg.totalLeads !== 1 ? 's' : ''} · ${agg.scans} scan${agg.scans !== 1 ? 's' : ''}`;
          }

          if (labels.length === 0 || filtered.length === 0) {
            chartSkel.style.display  = 'none';
            chartEmpty.style.display = '';
            chartWrap.style.display  = 'none';
          } else {
            chartSkel.style.display  = 'none';
            chartEmpty.style.display = 'none';
            chartWrap.style.display  = '';
            chartWrap.innerHTML = labels.map(day => {
              const val = buckets[day] || 0;
              const pct = Math.max(Math.round((val / maxVal) * 100), val > 0 ? 4 : 0);
              const lbl = _formatDayLabel(day, period);
              return `<div class="stats-chart-bar-wrap" style="--h:${pct}%" title="${lbl}: ${val}">
              <div class="stats-chart-bar">
                <div class="stats-chart-bar-fill" style="height:100%"></div>
                <span class="stats-chart-bar-label">${lbl}</span>
              </div>
            </div>`;
            }).join('');
          }

          const breakdownList  = document.getElementById('stats-breakdown-list');
          const breakdownEmpty = document.getElementById('stats-breakdown-empty');
          const sourceCounts   = {};
          filtered.forEach(s => {
            const type = s.type === 'gmaps' ? 'Google Maps' : s.type === 'csv' ? 'Bulk CSV' : 'Manual Scan';
            sourceCounts[type] = (sourceCounts[type] || 0) + (s.contacts ? s.contacts.length : 0);
          });
          const sourceEntries = Object.entries(sourceCounts).sort((a, b) => b[1] - a[1]);
          const totalSource   = sourceEntries.reduce((acc, [, v]) => acc + v, 0) || 1;
          const _srcModifier  = { 'Manual Scan': 'email', 'Bulk CSV': 'social', 'Google Maps': 'maps' };

          if (sourceEntries.length === 0) {
            breakdownList.innerHTML      = '';
            breakdownEmpty.style.display = '';
          } else {
            breakdownEmpty.style.display = 'none';
            breakdownList.innerHTML = sourceEntries.map(([label, count]) => {
              const pct = Math.round((count / totalSource) * 100);
              const mod = _srcModifier[label] || 'email';
              return `<div class="stats-breakdown-row">
              <span class="stats-breakdown-pill stats-breakdown-pill--${mod}">${label}</span>
              <div class="stats-breakdown-bar-track"><div class="stats-breakdown-bar-fill stats-breakdown-bar-fill--${mod}" style="width:${pct}%"></div></div>
              <span class="stats-breakdown-count">${count} <span class="stats-breakdown-pct">${pct}%</span></span>
            </div>`;
            }).join('');
          }

          const topsitesList  = document.getElementById('stats-topsites-list');
          const topsitesEmpty = document.getElementById('stats-topsites-empty');
          const topsitesMeta  = document.getElementById('stats-topsites-meta');
          const domainCounts  = {};
          filtered.forEach(s => {
            (s.contacts || []).forEach(c => {
              if (!c.sourceUrl) return;
              try {
                const domain = new URL(c.sourceUrl).hostname.replace(/^www\./, '');
                domainCounts[domain] = (domainCounts[domain] || 0) + 1;
              } catch (_) {}
            });
          });
          const topEntries = Object.entries(domainCounts).sort((a, b) => b[1] - a[1]).slice(0, 10);

          if (topsitesMeta) topsitesMeta.textContent = topEntries.length ? `${topEntries.length} site${topEntries.length !== 1 ? 's' : ''}` : '';

          if (topEntries.length === 0) {
            topsitesList.innerHTML      = '';
            topsitesEmpty.style.display = '';
          } else {
            topsitesEmpty.style.display = 'none';
            topsitesList.innerHTML = topEntries.map(([domain, count]) => {
              return `<div class="stats-topsite-row">
              <div class="stats-topsite-favicon"><img src="https://www.google.com/s2/favicons?domain=${domain}&sz=16" width="16" height="16" onerror="this.style.display='none'"></div>
              <span class="stats-topsite-domain">${domain}</span>
              <span class="stats-topsite-count">${count}</span>
            </div>`;
            }).join('');
          }

          loading.style.display = 'none';
          content.style.display = '';

        } catch (err) {
          console.error('[Stats] render error', err);
          loading.style.display = 'none';
          error.style.display   = '';
          const errMsg = document.getElementById('stats-error-msg');
          if (errMsg) errMsg.textContent = err.message || 'Something went wrong.';
        }
      });
    } catch (err) {
      loading.style.display = 'none';
      error.style.display   = '';
    }
  }

  function _setKpi(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val >= 1000 ? (val / 1000).toFixed(1) + 'k' : String(val);
  }

  function _setDelta(id, current, prev) {
    const el = document.getElementById(id);
    if (!el) return;
    const diff = current - prev;
    el.classList.remove('hidden', 'delta-up', 'delta-down', 'delta-flat');
    if (diff > 0) {
      el.textContent = `+${diff}`;
      el.classList.add('delta-up');
    } else if (diff < 0) {
      el.textContent = String(diff);
      el.classList.add('delta-down');
    } else {
      el.textContent = '—';
      el.classList.add('delta-flat');
    }
  }

  function _formatDayLabel(key, period) {
    if (period === 'all') {
      const [y, m] = key.split('-');
      return new Date(+y, +m - 1, 1).toLocaleString('default', { month: 'short', year: '2-digit' });
    }
    const d = new Date(key + 'T00:00:00');
    return d.toLocaleString('default', { month: 'short', day: 'numeric' });
  }

  function _bindEvents() {
    document.getElementById('btn-stats')?.addEventListener('click', () => {
      showScreen('screen-stats');
      statsScreenInit();
    });

    document.querySelectorAll('.stats-period-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.stats-period-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        _activePeriod = tab.dataset.period;
        statsScreenInit();
      });
    });

    document.getElementById('btn-stats-retry')?.addEventListener('click', () => {
      statsScreenInit();
    });
  }

  _bindEvents();

  return { statsScreenInit };
})();


/* ── popup/modules/scan.js ── */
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


/* ── popup/modules/csv-bulk.js ── */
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


/* ── popup/modules/gmaps.js ── */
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


/* ── popup/modules/outreach-ui.js ── */
/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — popup/modules/outreach-ui.js
   Outreach Builder: issue picker, message generator UI, quota
═══════════════════════════════════════════════════════════ */

'use strict';

window.OutreachUI = (() => {
  const FREE_OUTREACH_MONTH_LIMIT = window.Config?.FREE_OUTREACH_MONTH_LIMIT ?? 25;

  /** Fallback current page hostname from main-screen UI. */
  function _pageHostname() {
    const txt = document.getElementById('current-page-url')?.textContent?.trim();
    return txt && txt !== '—' ? txt : '';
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
  const atLimit = capped >= FREE_OUTREACH_MONTH_LIMIT;

  _setMainQuotaRingsVisible(unlimited);
  _updateQuotaRing('outreach-quota-ring', 'outreach-quota-used', 'outreach-quota-total', used, FREE_OUTREACH_MONTH_LIMIT);

  const screenBar = document.getElementById('outreach-screen-quota-bar');
  const screenUsed = document.getElementById('outreach-screen-quota-used');
  const screenTotal = document.getElementById('outreach-screen-quota-total');
  const screenFill = document.getElementById('outreach-screen-quota-fill');
  if (screenBar) {
    screenBar.style.display = unlimited ? 'none' : '';
    if (screenUsed) screenUsed.textContent = capped;
    if (screenTotal) screenTotal.textContent = FREE_OUTREACH_MONTH_LIMIT;
    if (screenFill) {
      const pct = FREE_OUTREACH_MONTH_LIMIT > 0 ? (capped / FREE_OUTREACH_MONTH_LIMIT) * 100 : 0;
      screenFill.style.width = `${Math.min(pct, 100)}%`;
    }
  }

  const mainDesc = document.getElementById('outreach-action-desc');
  if (mainDesc && unlimited) {
    mainDesc.textContent = 'Generate cold outreach from scan results — scale your pipeline';
  }

  const limitTotalEls = document.querySelectorAll('#outreach-limit-total');
  limitTotalEls.forEach(el => { el.textContent = FREE_OUTREACH_MONTH_LIMIT; });

  window.QuotaUX?.applyLimitUX('outreach', !unlimited && atLimit, unlimited);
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
  window.QuotaUX?.onBlockedAction('outreach');
}

/**
 * Lock / unlock Outreach Builder when monthly quota is exhausted.
 */
function applyOutreachLimitLockout(lock) {
  _storageGet(window.Subscription.STORAGE_KEYS, data => {
    const unlimited = window.Subscription.computeAccess(data).hasAccess;
    window.QuotaUX?.applyLimitUX('outreach', lock, unlimited);
    const overlay = document.getElementById('outreach-limit-overlay');
    if (overlay) overlay.classList.toggle('visible', lock && !unlimited);
  });
}

// ─── Outreach Builder Screen ──────────────────────────────

/**
 * Last scan context — persisted so the Outreach Builder can pick it up
 * even after the user navigates back to the main screen.
 * Updated by _populateResults() on every successful scan.
 */
/**
 * Current outreach context — rebuilt on each generate/regenerate.
 * Populated from the scan's detector results when the screen opens.
 * window._outreachDetectorResults / window._lastScanBusinessName set by scan.js
 */
let _outreachSiteUrl          = '';
let _outreachBusinessName     = '';
let _outreachLastResult       = null;
let _outreachHasGenerated     = false;
let _outreachPreviousMessage  = '';
let _outreachPreviousSubject  = '';
let _outreachIsModified       = false;
let _outreachIssuesDirty      = false;
let _outreachIssueBlocks      = [];

const OUTREACH_PREFS_KEYS = ['le_outreach_recipient', 'le_outreach_sender', 'le_outreach_offer'];

function _loadOutreachPrefs() {
  _storageGet(OUTREACH_PREFS_KEYS, data => {
    const r = document.getElementById('outreach-recipient');
    const s = document.getElementById('outreach-sender');
    const o = document.getElementById('outreach-offer');
    if (r && data.le_outreach_recipient) r.value = data.le_outreach_recipient;
    if (s && data.le_outreach_sender) s.value = data.le_outreach_sender;
    if (o && data.le_outreach_offer) o.value = data.le_outreach_offer;
  });
}

function _persistOutreachField(key, value) {
  _storageSet({ [key]: (value || '').trim() });
}

function _updateOutreachContextCard() {
  const badge = document.getElementById('outreach-context-badge');
  const siteEl = document.getElementById('outreach-context-site');
  const bizEl = document.getElementById('outreach-context-business');
  const findingsEl = document.getElementById('outreach-context-findings');

  const detectors = window._outreachDetectorResults || [];
  const ready = window._outreachDetectorsReady !== false;
  const hasSite = !!_outreachSiteUrl;

  if (badge) {
    if (!hasSite) {
      badge.textContent = 'No scan';
      badge.className = 'outreach-context-badge is-empty';
    } else if (!ready) {
      badge.textContent = 'Analyzing…';
      badge.className = 'outreach-context-badge is-pending';
    } else if (detectors.length > 0) {
      badge.textContent = 'Scan ready';
      badge.className = 'outreach-context-badge is-ready';
    } else {
      badge.textContent = 'Generic';
      badge.className = 'outreach-context-badge is-generic';
    }
  }

  if (siteEl) siteEl.textContent = _outreachSiteUrl || 'Scan a site first for personalized outreach';
  if (bizEl) {
    bizEl.textContent = _outreachBusinessName && _outreachBusinessName !== _outreachSiteUrl
      ? _outreachBusinessName
      : '';
    bizEl.style.display = bizEl.textContent ? '' : 'none';
  }

  if (findingsEl) {
    if (!detectors.length) {
      findingsEl.textContent = hasSite ? 'No specific issues detected — message will use general templates.' : '';
    } else {
      const top = detectors.slice(0, 3).map(r => (r.message || r.type.replace(/-/g, ' ')));
      findingsEl.textContent = top.join(' · ');
    }
  }
}

function _waitForOutreachDetectors(maxMs, cb) {
  if (window._outreachDetectorsReady !== false) { cb(); return; }
  const start = Date.now();
  const tick = () => {
    if (window._outreachDetectorsReady !== false || Date.now() - start >= maxMs) {
      cb();
      return;
    }
    setTimeout(tick, 120);
  };
  tick();
}

function _preselectIssuesFromDetectors() {
  const C = window.Outreach?.Config;
  const cats = window.Outreach?.IssueCategories;
  if (!C?.getIssuesForDetectors || !cats) return;

  const issueIds = C.getIssuesForDetectors(window._outreachDetectorResults || []);
  if (!issueIds.length) return;

  cats.forEach(cat => {
    issueIds.forEach(id => {
      const opt = cat.options.find(o => o.id === id);
      if (opt && _issueSelections[cat.id]) {
        _issueSelections[cat.id].add(id);
      }
    });
  });

  _outreachIssueBlocks.forEach(({ block, cat, preview }) => {
    issueIds.forEach(id => {
      const btn = block.querySelector(`.issue-option[data-opt-id="${id}"]`);
      if (btn) btn.classList.add('is-selected');
    });
    _updateCategoryState(block, cat, preview);
  });
}

function _showIssueDirtyBanner(show) {
  _outreachIssuesDirty = show;
  const banner = document.getElementById('outreach-issue-banner');
  if (banner) banner.style.display = show ? '' : 'none';
}

/**
 * Open the outreach screen, optionally pre-seeding it with detector data
 * from the most recent scan.
 *
 * @param {{ detectorResults?: object[], siteUrl?: string, businessName?: string }} [opts]
 */
function openOutreachScreen(opts = {}) {
  window._outreachDetectorResults = opts.detectorResults || window._outreachDetectorResults || [];
  _outreachSiteUrl         = opts.siteUrl || window._lastScanSiteUrl || _pageHostname() || '';
  _outreachBusinessName    = opts.businessName || window._lastScanBusinessName || '';

  _outreachHasGenerated    = false;
  _outreachPreviousMessage = '';
  _outreachPreviousSubject = '';
  _outreachIsModified      = false;
  _showIssueDirtyBanner(false);

  const genBtn   = document.getElementById('btn-outreach-generate');
  const regenBtn = document.getElementById('btn-outreach-regen-bottom');
  if (genBtn)   genBtn.style.display   = '';
  if (regenBtn) regenBtn.style.display = 'none';
  const undoBtn = document.getElementById('btn-outreach-undo');
  if (undoBtn) undoBtn.style.display = 'none';
  document.getElementById('btn-outreach-regenerate')?.classList.remove('has-modified-dot');

  const subjectWrap = document.getElementById('outreach-subject-wrap');
  if (subjectWrap) subjectWrap.style.display = 'none';
  const subjectInput = document.getElementById('outreach-subject');
  if (subjectInput) subjectInput.value = '';

  const output = document.getElementById('outreach-output');
  if (output) output.value = '';

  const partsWrap = document.getElementById('outreach-parts-wrap');
  if (partsWrap) partsWrap.style.display = 'none';

  showScreen('screen-outreach');
  _loadOutreachPrefs();
  _updateOutreachContextCard();

  _waitForOutreachDetectors(2500, () => {
    _updateOutreachContextCard();
    _preselectIssuesFromDetectors();
  });

  _storageGet(window.Subscription.STORAGE_KEYS.concat(['le_outreach_count', 'le_outreach_month']), data => {
    const { hasAccess: unlimited } = window.Subscription.computeAccess(data);
    const month = _getCurrentMonth();
    const used  = data.le_outreach_month === month
      ? parseInt(data.le_outreach_count || 0, 10)
      : 0;
    _updateOutreachQuotaBar(used, unlimited);
    applyOutreachLimitLockout(!unlimited && used >= FREE_OUTREACH_MONTH_LIMIT);
  });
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

function _outreachChannel() {
  return document.querySelector('#outreach-channel-chips .outreach-chip.active')?.dataset.channel || 'email';
}

function _outreachCtaIntent() {
  return document.querySelector('#outreach-cta-intent-chips .outreach-chip.active')?.dataset.ctaIntent || 'reply';
}

function _outreachBuildContext() {
  return {
    detectorResults: window._outreachDetectorResults || [],
    tone:            _outreachTone(),
    length:          _outreachLength(),
    siteUrl:         _outreachSiteUrl,
    businessName:    _outreachBusinessName,
    recipientName:   _outreachElRecipient?.value.trim() || '',
    senderName:      _outreachElSender?.value.trim() || '',
    manualIssues:    _getSelectedIssueIds(),
    customIssues:    _getCustomIssueLabels(),
    pageData:        window._outreachPageData || null,
    pageSignals:     window._outreachPageSignals || [],
    offerText:       document.getElementById('outreach-offer')?.value.trim() || '',
    ctaIntent:       _outreachCtaIntent(),
  };
}

/** Preview regeneration — no quota consumed (persona/length/channel tweaks). */
function _outreachPreview() {
  if (!_outreachHasGenerated) return;
  _outreachGenerateCore(true);
}

function _outreachGenerate() {
  _checkAndConsumeOutreachQuota(allowed => {
    if (!allowed) return;
    _showIssueDirtyBanner(false);
    _outreachGenerateCore(false);
  });
}

// Cached DOM refs for outreach screen — set once in _initOutreachBuilder.
let _outreachElOutput    = null;
let _outreachElBadge     = null;
let _outreachElCopyBtn   = null;
let _outreachElRecipient = null;
let _outreachElSender    = null;
let _outreachElSubject   = null;

function _outreachGenerateCore(isPreview) {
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

  if (!isPreview) {
    _persistOutreachField('le_outreach_recipient', recipientName);
    _persistOutreachField('le_outreach_sender', senderName);
    _persistOutreachField('le_outreach_offer', document.getElementById('outreach-offer')?.value.trim() || '');
  }

  const builder = window.OutreachBuilder.buildWithSubject || window.OutreachBuilder.build;
  const channel = _outreachChannel();
  const result  = builder(_outreachBuildContext());

  _outreachLastResult = result;
  _outreachIsModified = false;

  // #1 Populate subject line
  const subjectWrap = document.getElementById('outreach-subject-wrap');
  const showSubject = channel === 'email' && result.subject;
  if (_outreachElSubject && showSubject) {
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
  _outreachUpdateWordCount(result.message, channel);
  _renderOutreachParts(result);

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
function _outreachUpdateWordCount(text, channel) {
  const el = document.getElementById('outreach-word-count');
  if (!el) return;
  if (!text || !text.trim()) { el.style.display = 'none'; return; }

  const ch = channel || _outreachChannel();
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const chars = text.trim().length;
  let hint = '';
  let cls  = '';

  if (ch === 'linkedin') {
    if      (words <= 60 && chars <= 300) { hint = 'Good for LinkedIn DM'; cls = ''; }
    else if (chars <= 300)                { hint = 'Trim for LinkedIn DM'; cls = 'wc-warning'; }
    else                                  { hint = 'Too long for LinkedIn'; cls = 'wc-danger'; }
  } else if (ch === 'whatsapp') {
    if      (words <= 80 && chars <= 500) { hint = 'Good for WhatsApp'; cls = ''; }
    else                                   { hint = 'Too long for WhatsApp'; cls = 'wc-warning'; }
  } else if (words <= 60)  { hint = 'Short email / DM length'; cls = ''; }
  else if (words <= 120) { hint = 'Good for cold email'; cls = ''; }
  else if (words <= 200) { hint = 'Long — consider trimming'; cls = 'wc-warning'; }
  else                   { hint = 'Too long for cold outreach'; cls = 'wc-danger'; }

  el.textContent   = `~${words} words · ${hint}`;
  el.className     = `outreach-word-count ${cls}`.trim();
  el.style.display = 'block';
}

function _renderOutreachParts(result) {
  const wrap = document.getElementById('outreach-parts-wrap');
  const container = document.getElementById('outreach-parts');
  if (!wrap || !container || !result?.parts) return;

  wrap.style.display = '';
  const slots = ['intro', 'compliment', 'observation', 'problem', 'transition', 'cta'];
  container.innerHTML = slots
    .filter(s => result.parts[s])
    .map(s => `<div class="outreach-part"><span class="outreach-part-label">${s}</span><span class="outreach-part-text">${result.parts[s]}</span></div>`)
    .join('');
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
      siteUrl:      window._lastScanSiteUrl || _pageHostname() || '',
      businessName: window._lastScanBusinessName || '',
    });
  });

  document.getElementById('btn-scan-outreach')?.addEventListener('click', () => {
    openOutreachScreen({
      siteUrl:      window._lastScanSiteUrl || _pageHostname() || '',
      businessName: window._lastScanBusinessName || '',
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
      if (_outreachHasGenerated) _outreachPreview();
    });
  });

  const _lengthChips = document.querySelectorAll('#outreach-length-chips .outreach-chip');
  _lengthChips.forEach(chip => {
    chip.addEventListener('click', () => {
      _lengthChips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      if (_outreachHasGenerated) _outreachPreview();
    });
  });

  document.querySelectorAll('#outreach-channel-chips .outreach-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('#outreach-channel-chips .outreach-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      if (_outreachHasGenerated) {
        _outreachPreview();
        _outreachUpdateWordCount(_outreachElOutput?.value || '', chip.dataset.channel);
        const subjectWrap = document.getElementById('outreach-subject-wrap');
        if (subjectWrap) subjectWrap.style.display = chip.dataset.channel === 'email' ? '' : 'none';
      }
    });
  });

  document.querySelectorAll('#outreach-cta-intent-chips .outreach-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('#outreach-cta-intent-chips .outreach-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      if (_outreachHasGenerated) _outreachPreview();
    });
  });

  document.getElementById('outreach-offer')?.addEventListener('blur', e => {
    _persistOutreachField('le_outreach_offer', e.target.value.trim());
    if (_outreachHasGenerated) _outreachPreview();
  });

  _outreachElRecipient?.addEventListener('blur', e => {
    _persistOutreachField('le_outreach_recipient', e.target.value.trim());
  });
  _outreachElSender?.addEventListener('blur', e => {
    _persistOutreachField('le_outreach_sender', e.target.value.trim());
  });

  document.getElementById('btn-outreach-parts-toggle')?.addEventListener('click', () => {
    const parts = document.getElementById('outreach-parts');
    const btn = document.getElementById('btn-outreach-parts-toggle');
    if (!parts || !btn) return;
    const hidden = parts.style.display === 'none';
    parts.style.display = hidden ? '' : 'none';
    btn.textContent = hidden ? 'Hide message parts' : 'Show message parts';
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

    if (_outreachHasGenerated) _outreachPreview();

    const nicheLabel = niche ? ` for ${niche}` : '';
    const reason = niche ? `detected ${niche} niche` : 'site context';
    showToast(`Suggested: ${personas[suggested]?.label || suggested} (${reason})`);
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

function _getCustomIssueLabels() {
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
      }
    });
  });
  return labels;
}

/**
 * Returns a flat array of issue ID strings for all currently selected issues.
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

  _outreachIssueBlocks = [];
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
        if (_outreachHasGenerated) _showIssueDirtyBanner(true);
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
        if (_outreachHasGenerated) _showIssueDirtyBanner(true);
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
    _outreachIssueBlocks.push({ block, cat, preview });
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
      if (_outreachHasGenerated) _showIssueDirtyBanner(true);
    });
    preview.appendChild(tag);
  });
}

  document.getElementById('btn-outreach-limit-upgrade')?.addEventListener('click', openStripeCheckout);

  return {
    initQuota: initOutreachQuota,
    init: _initOutreachBuilder,
    openScreen: openOutreachScreen,
  };
})();


/* ── popup/modules/account.js ── */
/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — popup/modules/account.js
   Plan badge, referral modal, ZeroBounce widget
═══════════════════════════════════════════════════════════ */

'use strict';

window.Account = (() => {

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

// ═══════════════════════════════════════════════════════════
//  STEP 4 — Email Verification
// ═══════════════════════════════════════════════════════════

let zbVerificationRunning = false;

const EMAIL_VERIF_PAID_LIMIT = window.Config?.EMAIL_VERIF_PAID_LIMIT ?? 250;

// ═══════════════════════════════════════════════════════════
// ── ZeroBounce Widget ──────────────────────────────────────
// ═══════════════════════════════════════════════════════════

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
  // ZeroBounce controls live on Settings / Account — not in scan/csv/gmaps results UI.
  widget.style.display = 'none';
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
  if (zbVerificationRunning || window.Scan?.isVerifying?.()) {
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
      const card = window.Scan.findRowByEmail(email);
      window.Scan.applyVerifyResult(card, status, email);
    },

    onComplete(summary) {
      zbVerificationRunning = false;
      progressRow?.classList.remove('visible');
      window.Scan.updateSummaryBar(summary);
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

/** ZeroBounce auto-verify after scan — paid only, OFF by default, no confirm prompt. */
async function _zbAutoVerify() {
  const isPremium = await _zbGetPremiumAccess();
  if (!isPremium) return;

  const autoOn = await _zbGetAutoVerif();
  if (!autoOn) return;

  const emails = _collectEmailsForVerify('unverified');
  if (!emails.length) return;
  if (zbVerificationRunning || window.Scan?.isVerifying?.()) return;

  await _runZeroBounceVerify(emails, { skipConfirm: true });
}

  function init() {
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
  }

  // Legacy globals
  window._applyMainScreenPlanState = _applyMainScreenPlanState;
  window._zbUpdateWidget = _zbUpdateWidget;
  window._zbAutoVerify = _zbAutoVerify;
  window._syncZbWidgetVisibility = _syncZbWidgetVisibility;
  window.closeReferralModal = closeReferralModal;
  window.openReferralModal = openReferralModal;
  window.initReferralStats = initReferralStats;

  return {
    init,
    initReferralStats,
    applyMainScreenPlanState: _applyMainScreenPlanState,
    updateZbWidget: _zbUpdateWidget,
    zbAutoVerify: _zbAutoVerify,
    syncZbWidgetVisibility: _syncZbWidgetVisibility,
    openReferralModal,
    closeReferralModal,
  };
})();
