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
