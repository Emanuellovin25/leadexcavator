/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — utils/basic-email-check.js

   Free basic email validation — no ZeroBounce credits consumed.
   Checks format locally; optional MX/DNS via /check-email-basic Edge Function.

   Status vocabulary (distinct from ZeroBounce valid/invalid/bounce):
     unverified     — never checked
     basic_valid    — format OK (+ MX when backend available)
     basic_invalid  — bad format or domain/MX signals
     unknown        — could not determine (network/backend)
     valid/invalid/bounce — reserved for ZeroBounce (see Verifier)

   Public API (window.BasicEmailCheck):
     checkFormat(email)           — sync format check
     checkSingle(email)           — format + optional MX
     checkAll(emails, callbacks)  — batch with progress
     isZeroBounceStatus(status)
     statusLabel(status)
═══════════════════════════════════════════════════════════ */

'use strict';

(function () {

  var ZB_STATUSES = ['valid', 'invalid', 'bounce'];

  var STATUS_LABELS = {
    unverified:     'Unverified',
    basic_valid:    'Basic valid',
    basic_invalid:  'Basic invalid',
    unknown:        'Unknown',
    valid:          'Verified (ZeroBounce)',
    invalid:        'Invalid (ZeroBounce)',
    bounce:         'Bounce (ZeroBounce)',
  };

  // ─── Helpers ───────────────────────────────────────────

  function isZeroBounceStatus(status) {
    return ZB_STATUSES.indexOf((status || '').toLowerCase()) >= 0;
  }

  function statusLabel(status) {
    var key = (status || 'unverified').toLowerCase();
    return STATUS_LABELS[key] || STATUS_LABELS.unverified;
  }

  function normalizeEmail(email) {
    return String(email || '').trim().toLowerCase();
  }

  function getCheckUrl() {
    return window.Config?.CHECK_EMAIL_BASIC_URL ?? '';
  }

  async function _fetchWithTimeout(url, options, timeoutMs) {
    var ctrl  = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 12000);
    try {
      var resp = await fetch(url, Object.assign({}, options, { signal: ctrl.signal }));
      clearTimeout(timer);
      return resp;
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  // ─── Format check (sync, no network) ───────────────────

  function checkFormat(email) {
    var normalized = normalizeEmail(email);
    if (!normalized) {
      return { status: 'basic_invalid', reason: 'empty' };
    }

    if (normalized.length > 254) {
      return { status: 'basic_invalid', reason: 'too_long' };
    }

    var at = normalized.lastIndexOf('@');
    if (at <= 0 || at === normalized.length - 1) {
      return { status: 'basic_invalid', reason: 'bad_format' };
    }

    var local  = normalized.slice(0, at);
    var domain = normalized.slice(at + 1);

    if (local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.indexOf('..') >= 0) {
      return { status: 'basic_invalid', reason: 'bad_local_part' };
    }

    if (!/^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?$/.test(local)) {
      return { status: 'basic_invalid', reason: 'bad_local_part' };
    }

    if (domain.startsWith('.') || domain.endsWith('.') || domain.indexOf('..') >= 0) {
      return { status: 'basic_invalid', reason: 'bad_domain' };
    }

    if (!/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(domain)) {
      return { status: 'basic_invalid', reason: 'bad_domain' };
    }

    return { status: 'basic_valid', reason: 'format_ok' };
  }

  // ─── MX/DNS via Edge Function ──────────────────────────

  async function checkMx(email) {
    var url = getCheckUrl();
    if (!url) return null;

    var anonKey = window.Config?.SUPABASE_ANON_KEY || '';
    var resp = await _fetchWithTimeout(url, {
      method:  'POST',
      headers: {
        'Content-Type':  'application/json',
        'apikey':        anonKey,
        'Authorization': 'Bearer ' + anonKey,
      },
      body: JSON.stringify({ email: normalizeEmail(email) }),
    });

    var data;
    try { data = await resp.json(); } catch (_) { data = {}; }

    if (!resp.ok || !data.status) {
      return { status: 'unknown', reason: data.error || 'backend_error' };
    }

    return { status: data.status, reason: data.reason || '' };
  }

  // ─── Single email (format + optional MX) ───────────────

  async function checkSingle(email) {
    var fmt = checkFormat(email);
    if (fmt.status === 'basic_invalid') return fmt;

    try {
      var mx = await checkMx(email);
      if (mx) return mx;
    } catch (_) {
      return { status: 'unknown', reason: 'network_error' };
    }

    // Backend not configured — format-only pass (no credits, not ZeroBounce)
    return { status: 'basic_valid', reason: 'format_only' };
  }

  // ─── Batch check ───────────────────────────────────────

  /**
   * @param {string[]} emails
   * @param {object} callbacks
   *   onProgress(done, total)
   *   onResult(email, status)
   *   onComplete(summary) — { basic_valid, basic_invalid, unknown, total }
   */
  async function checkAll(emails, callbacks) {
    callbacks = callbacks || {};
    var onProgress = callbacks.onProgress;
    var onResult   = callbacks.onResult;
    var onComplete = callbacks.onComplete;

    var list = (emails || []).filter(function (e) { return e && String(e).includes('@'); });
    var unique = [];
    var seen = {};
    list.forEach(function (e) {
      var key = normalizeEmail(e);
      if (!seen[key]) { seen[key] = true; unique.push(e); }
    });

    var total   = unique.length;
    var done    = 0;
    var summary = { basic_valid: 0, basic_invalid: 0, unknown: 0, total: total };

    for (var i = 0; i < unique.length; i++) {
      var email  = unique[i];
      var result;

      try {
        result = await checkSingle(email);
      } catch (_) {
        result = { status: 'unknown', reason: 'network_error' };
      }

      var status = result.status || 'unknown';
      if (summary[status] != null) summary[status]++;
      else summary.unknown++;

      done++;
      if (onProgress) onProgress(done, total);
      if (onResult)   onResult(email, status);
    }

    if (onComplete) onComplete(summary);
  }

  // ─── Public API ────────────────────────────────────────

  window.BasicEmailCheck = {
    checkFormat:          checkFormat,
    checkSingle:          checkSingle,
    checkAll:             checkAll,
    isZeroBounceStatus:   isZeroBounceStatus,
    statusLabel:          statusLabel,
    ZB_STATUSES:          ZB_STATUSES.slice(),
  };

})();
