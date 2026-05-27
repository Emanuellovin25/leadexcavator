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
