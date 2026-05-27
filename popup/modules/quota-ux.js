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
