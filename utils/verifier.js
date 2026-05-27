/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — utils/verifier.js

   Email verification via /verify-email Edge Function (ZeroBounce).
   Plan-gated:
     - Free plan:               ZeroBounce not included (basic check only)
     - Unlimited / unlimited_paid: 250 verificări / 30 de zile + topup

   Public API (window.Verifier):
     verifyAll(emails, callbacks)   — batch verify cu progress callbacks
     checkUsage()                   — { used, limit, topup_credits }
     startTopup()                   — deschide Stripe Checkout pentru +500 credite
     exportCSV()                    — descarcă istoricul verificărilor
═══════════════════════════════════════════════════════════ */

'use strict';

(function () {

  // ─── Helpers ───────────────────────────────────────────

  function getInstallId() {
    return new Promise(resolve => {
      if (typeof chrome === 'undefined' || !chrome.storage) return resolve('')
      chrome.storage.local.get(['le_install_id'], r => resolve(r.le_install_id || ''))
    })
  }

  function getVerifyUrl()  { return window.Config?.VERIFY_EMAIL_URL        ?? '' }
  function getExportUrl()  { return window.Config?.EXPORT_VERIFICATIONS_URL ?? '' }
  function getTopupUrl()   { return window.Config?.TOPUP_SESSION_URL        ?? '' }

  /** fetch() with a hard timeout via AbortController. Throws on timeout. */
  async function _fetchWithTimeout(url, options, timeoutMs = 15000) {
    const ctrl  = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeoutMs)
    try {
      const resp = await fetch(url, { ...options, signal: ctrl.signal })
      clearTimeout(timer)
      return resp
    } catch (err) {
      clearTimeout(timer)
      throw err
    }
  }

  // ─── Single email via Edge Function ────────────────────

  async function verifySingleEmail(email, installId, meta) {
    var url = getVerifyUrl()
    if (!url) return { status: 'unknown', reason: 'not_configured', used: 0, limit: 50, topup_credits: 0 }

    var payload = { email: email, installId: installId }
    if (meta && meta.sourceUrl)    payload.sourceUrl    = meta.sourceUrl
    if (meta && meta.businessName) payload.businessName = meta.businessName

    var resp = await _fetchWithTimeout(url, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(payload),
    })

    // Guard against non-JSON error responses (e.g. Cloudflare 503 HTML page)
    var data
    try { data = await resp.json() } catch (_) { data = {} }

    if (!resp.ok) {
      return {
        status:        null,
        error:         data.error || 'server_error',
        used:          data.used          ?? 0,
        limit:         data.limit         ?? 50,
        topup_credits: data.topup_credits ?? 0,
      }
    }

    return {
      status:        data.status,
      reason:        data.reason,
      used:          data.used          ?? 0,
      limit:         data.limit         ?? 50,
      topup_credits: data.topup_credits ?? 0,
      cycleStart:    data.cycleStart,
      nextReset:     data.nextReset,
    }
  }

  // ─── Persist usage local ────────────────────────────────

  function _cacheUsage(used, limit, topupCredits, cycleStart) {
    if (typeof chrome === 'undefined' || !chrome.storage) return
    chrome.storage.local.set({
      le_verif_used:        used,
      le_verif_limit:       limit,
      le_verif_topup:       topupCredits,
      le_verif_cycle_start: cycleStart,
    })
  }

  // ─── Usage check (din cache local) ─────────────────────

  async function checkUsage() {
    return new Promise(resolve => {
      if (typeof chrome === 'undefined' || !chrome.storage) {
        return resolve({ used: 0, limit: 50, topup_credits: 0 })
      }
      chrome.storage.local.get(
        ['le_verif_used', 'le_verif_limit', 'le_verif_topup'],
        function (r) {
          resolve({
            used:          r.le_verif_used  ?? 0,
            limit:         r.le_verif_limit ?? 50,
            topup_credits: r.le_verif_topup ?? 0,
          })
        }
      )
    })
  }

  // ─── Topup: deschide Stripe Checkout ───────────────────

  async function startTopup() {
    var installId = await getInstallId()
    if (!installId) return { error: 'install_id_missing' }

    var url = getTopupUrl()
    if (!url) { console.warn('[Verifier] TOPUP_SESSION_URL not configured'); return { error: 'not_configured' } }

    try {
      var resp = await _fetchWithTimeout(url, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ installId: installId }),
      })
      var data
      try { data = await resp.json() } catch (_) { data = {} }
      if (data.url) chrome.tabs.create({ url: data.url })
    } catch (e) {
      console.error('[Verifier] startTopup error:', e.message)
    }
  }

  // ─── Export CSV ────────────────────────────────────────

  async function exportCSV() {
    var installId = await getInstallId()
    if (!installId) return

    var url = getExportUrl()
    if (!url) { console.warn('[Verifier] EXPORT_VERIFICATIONS_URL not configured'); return }

    try {
      var resp = await _fetchWithTimeout(url, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ installId: installId }),
      }, 30000) // export poate dura mai mult — 30 s

      if (!resp.ok) {
        var errData
        try { errData = await resp.json() } catch (_) { errData = {} }
        console.error('[Verifier] Export error:', errData.error || resp.status)
        return
      }

      var blob    = await resp.blob()
      var blobUrl = URL.createObjectURL(blob)
      chrome.downloads.download({ url: blobUrl, filename: 'verifications.csv' }, function() {
        URL.revokeObjectURL(blobUrl)
      })
    } catch (e) {
      console.error('[Verifier] exportCSV error:', e.message)
    }
  }

  // ─── Batch verification ────────────────────────────────

  /**
   * Verify an array of email strings, one at a time.
   *
   * @param {string[]} emails
   * @param {object}   callbacks
   * @param {object}   [contextMap]  email (lowercase) → { sourceUrl, businessName }
   *
   * Callbacks:
   *   onNoPlan()               — user fără plan / installId lipsă
   *   onLimitReached(used,lim) — monthly cap + topup epuizat
   *   onApiError(msg)          — network / server error
   *   onProgress(done, total)  — după fiecare verificare
   *   onResult(email, status)  — 'valid' | 'invalid' | 'bounce' | 'unknown'
   *   onComplete(summary)      — { valid, invalid, bounce, unknown, total }
   *
   *   (onNoKey = alias pentru onNoPlan, backward compat)
   */
  async function verifyAll(emails, callbacks, contextMap) {
    callbacks = callbacks || {}
    var onNoPlan       = callbacks.onNoPlan || callbacks.onNoKey
    var onLimitReached = callbacks.onLimitReached
    var onApiError     = callbacks.onApiError
    var onProgress     = callbacks.onProgress
    var onResult       = callbacks.onResult
    var onComplete     = callbacks.onComplete

    var installId = await getInstallId()
    if (!installId) {
      if (onNoPlan) onNoPlan()
      if (onComplete) onComplete({ valid: 0, invalid: 0, bounce: 0, unknown: 0, total: emails.length })
      return
    }

    var total   = emails.length
    var done    = 0
    var summary = { valid: 0, invalid: 0, bounce: 0, unknown: 0, total: total }

    for (var i = 0; i < emails.length; i++) {
      var email  = emails[i]
      var result

      try {
        result = await verifySingleEmail(email, installId, contextMap && contextMap[email.toLowerCase()])
      } catch (err) {
        // Network / fetch failure — skip this email and continue with the rest.
        // Calling onApiError here would abort the batch; instead treat as unknown.
        summary.unknown = (summary.unknown || 0) + 1
        done++
        if (onProgress) onProgress(done, total)
        if (onResult)   onResult(email, 'unknown')
        continue
      }

      // Account-level conditions — no point continuing, stop immediately.
      if (result.error === 'upgrade_required') {
        if (onNoPlan) onNoPlan()
        if (onComplete) onComplete(summary)
        return
      }

      if (result.error === 'monthly_limit_reached') {
        if (onLimitReached) onLimitReached(result.used, result.limit)
        if (onComplete) onComplete(summary)
        return
      }

      // Transient server error — skip this email, keep going.
      if (result.error) {
        if (onApiError) onApiError(result.error)
        summary.unknown = (summary.unknown || 0) + 1
        done++
        if (onProgress) onProgress(done, total)
        if (onResult)   onResult(email, 'unknown')
        continue
      }

      var status = ['valid', 'invalid', 'bounce', 'unknown'].indexOf(result.status) >= 0
        ? result.status
        : 'unknown'

      summary[status] = (summary[status] || 0) + 1
      done++

      _cacheUsage(result.used, result.limit, result.topup_credits, result.cycleStart)

      if (onProgress) onProgress(done, total)
      if (onResult)   onResult(email, status)
    }

    if (onComplete) onComplete(summary)
  }

  // ─── Public API ────────────────────────────────────────

  window.Verifier = {
    verifyAll:  verifyAll,
    checkUsage: checkUsage,
    startTopup: startTopup,
    exportCSV:  exportCSV,
  }

})()
