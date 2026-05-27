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
