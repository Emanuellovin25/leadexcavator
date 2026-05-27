/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — content.js
   Injected into every page. Listens for extraction requests
   from the popup and returns the page HTML/text for parsing.
   EXTRACT_INLINE (Faza 6.50): scan live DOM in-page — no HTML
   transfer for Phase A (optional fast path).
═══════════════════════════════════════════════════════════ */

'use strict';

const _DOM_STABLE_MAX_WAIT  = 1000;
const _DOM_STABLE_QUIET_MS  = 80;
const _DOM_STABLE_POLL_MS   = 20;

function _restorePageMutations(restored) {
  restored.forEach(fn => { try { fn(); } catch (_) {} });
}

function _unwrapCssContent(raw) {
  if (!raw || raw === 'none' || raw === 'normal') return '';
  const trimmed = String(raw).trim();
  if (/^url\s*\(/i.test(trimmed)) return '';
  const parts = [];
  const re = /"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'/g;
  let m;
  while ((m = re.exec(trimmed))) {
    parts.push(m[1] ?? m[2] ?? '');
  }
  if (parts.length) return parts.join('');
  const unquoted = trimmed.replace(/^["']|["']$/g, '');
  return unquoted === 'none' || unquoted === 'normal' ? '' : unquoted;
}

function _collectShadowHtml(root, depth) {
  if (depth > 4) return '';
  const parts = [];
  try {
    root.querySelectorAll('*').forEach(el => {
      if (el.shadowRoot) {
        parts.push(el.shadowRoot.innerHTML || '');
        parts.push(_collectShadowHtml(el.shadowRoot, depth + 1));
      }
    });
  } catch (_) {}
  return parts.join('\n');
}

function _collectCssPseudoContent() {
  const found = [];
  const seen = new Set();
  try {
    document.querySelectorAll('.email, [data-email]').forEach(el => {
      ['::before', '::after'].forEach(pseudo => {
        let content = '';
        try {
          content = window.getComputedStyle(el, pseudo).content || '';
        } catch (_) {}
        const text = _unwrapCssContent(content);
        if (text && text.length > 1 && text.length < 200 && !seen.has(text)) {
          seen.add(text);
          found.push(text);
        }
      });
      const dataEmail = el.getAttribute('data-email');
      if (dataEmail && dataEmail.length > 1 && dataEmail.length < 200 && !seen.has(dataEmail)) {
        seen.add(dataEmail);
        found.push(dataEmail);
      }
    });
  } catch (_) {}
  return found;
}

function _collectSameOriginIframeHtml(maxIframes) {
  const parts = [];
  let count = 0;
  try {
    document.querySelectorAll('iframe').forEach(fr => {
      if (count >= maxIframes) return;
      try {
        const fd = fr.contentDocument || (fr.contentWindow && fr.contentWindow.document);
        if (!fd || !fd.documentElement) return;
        const inner = fd.documentElement.innerHTML || '';
        if (!inner.trim()) return;
        const src = String(fr.src || fr.getAttribute('src') || 'about:blank')
          .slice(0, 200)
          .replace(/-->/g, '');
        parts.push('\n<!-- le-iframe src="' + src + '" -->\n' + inner);
        count++;
      } catch (_) {}
    });
  } catch (_) {}
  return parts.join('\n');
}

/** Expand hidden contact blocks before snapshot / inline scan. */
function _preparePageForExtract() {
  const restored = [];

  document.querySelectorAll('details:not([open])').forEach(d => {
    d.setAttribute('open', '');
    restored.push(() => d.removeAttribute('open'));
  });

  document.querySelectorAll(
    '.collapse:not(.show), .tab-pane:not(.show):not(.active)'
  ).forEach(el => {
    el.classList.add('show');
    restored.push(() => el.classList.remove('show'));
  });

  document.querySelectorAll('[aria-hidden="true"]').forEach(el => {
    const sig = ((el.id || '') + ' ' + (el.className || '')).toLowerCase();
    if (/contact|about|team|address|location|phone|email|reach|touch/.test(sig)) {
      const prevDisplay = el.style.display;
      el.setAttribute('aria-hidden', 'false');
      if (prevDisplay === 'none') el.style.display = '';
      restored.push(() => {
        el.setAttribute('aria-hidden', 'true');
        if (prevDisplay === 'none') el.style.display = prevDisplay;
      });
    }
  });

  if (typeof ContactReveal !== 'undefined' && ContactReveal.clickContactRevealTriggers) {
    ContactReveal.clickContactRevealTriggers(document);
  }

  try {
    const totalH = Math.max(
      document.body.scrollHeight,
      document.documentElement.scrollHeight
    );
    if (totalH > window.innerHeight + 200) {
      window.scrollTo({ top: Math.floor(totalH * 0.4), behavior: 'instant' });
      window.scrollTo({ top: Math.floor(totalH * 0.75), behavior: 'instant' });
      window.scrollTo({ top: totalH, behavior: 'instant' });
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  } catch (_) {}

  return restored;
}

function _buildFullPageHtml() {
  const shadowHtml = _collectShadowHtml(document, 0);
  const iframeHtml = _collectSameOriginIframeHtml(8);
  const cssContent = _collectCssPseudoContent();
  return {
    html: document.documentElement.innerHTML +
      (shadowHtml ? '\n<!-- le-shadow-dom -->\n' + shadowHtml : '') +
      (iframeHtml ? iframeHtml : '') +
      (cssContent.length ? '\n<!-- le-css-content -->\n' + cssContent.join('\n') : ''),
    cssContent,
  };
}

/**
 * Wait for DOM quiescence, then run fn with { spaHydrating, waitMs }.
 * @param {(ctx: { spaHydrating: boolean, waitMs: number }) => void} fn
 */
function _waitForStableDom(fn) {
  const startedAt  = Date.now();
  let lastMutation = Date.now();
  let spaHydrating = false;

  const finish = () => {
    observer.disconnect();
    clearTimeout(hardCap);
    clearTimeout(pollTimer);
    fn({ spaHydrating, waitMs: Date.now() - startedAt });
  };

  const observer = new MutationObserver(() => {
    const now = Date.now();
    if (now - lastMutation < _DOM_STABLE_QUIET_MS && now - startedAt >= _DOM_STABLE_QUIET_MS) {
      spaHydrating = true;
    }
    lastMutation = now;
  });
  observer.observe(document.body || document.documentElement,
    { childList: true, subtree: true, characterData: true });

  const hardCap = setTimeout(finish, _DOM_STABLE_MAX_WAIT);
  let pollTimer;

  (function pollStable() {
    const elapsed = Date.now() - startedAt;
    const quiet   = Date.now() - lastMutation >= _DOM_STABLE_QUIET_MS;
    if (quiet || elapsed >= _DOM_STABLE_MAX_WAIT) {
      finish();
    } else {
      pollTimer = setTimeout(pollStable, _DOM_STABLE_POLL_MS);
    }
  })();
}

function _handleExtractPage(sendResponse) {
  const restored = _preparePageForExtract();
  _waitForStableDom(({ spaHydrating, waitMs }) => {
    try {
      const { html, cssContent } = _buildFullPageHtml();
      _restorePageMutations(restored);
      sendResponse({
        ok: true,
        html,
        cssContent,
        text: document.body?.innerText || '',
        pageTitle: document.title || '',
        pageUrl: location.href,
        spaHydrating,
        waitMs,
      });
    } catch (err) {
      _restorePageMutations(restored);
      sendResponse({ ok: false, error: err.message });
    }
  });
}

function _handleExtractInline(msg, sendResponse) {
  const restored = _preparePageForExtract();
  _waitForStableDom(({ spaHydrating, waitMs }) => {
    try {
      const Extractor = typeof LeadExtractor !== 'undefined'
        ? LeadExtractor
        : (typeof window !== 'undefined' ? window.LeadExtractor : null);

      if (!Extractor) {
        _restorePageMutations(restored);
        sendResponse({ ok: false, error: 'LeadExtractor not loaded' });
        return;
      }

      const sourceUrl = msg.sourceUrl || location.href;
      const blacklist = Array.isArray(msg.blacklist) ? msg.blacklist : [];
      const extractor = new Extractor({ sourceUrl, blacklist });

      // Raw HTML stays in-page — avoids serializing across the extension boundary.
      let rawHtml = '';
      try {
        rawHtml = document.documentElement.outerHTML || '';
      } catch (_) {}

      extractor.scanPage(document, rawHtml);
      const results = extractor.getResults();
      const relevantPages = Extractor.detectRelevantPages(document, sourceUrl);

      _restorePageMutations(restored);
      sendResponse({
        ok: true,
        inline: true,
        emails: results.emails,
        phones: results.phones,
        faxes: results.faxes,
        socialLinks: results.socialLinks,
        businessName: results.businessName,
        address: results.address,
        counts: results.counts,
        relevantPages,
        pageTitle: document.title || '',
        pageUrl: location.href,
        spaHydrating,
        waitMs,
      });
    } catch (err) {
      _restorePageMutations(restored);
      sendResponse({ ok: false, error: err.message });
    }
  });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'EXTRACT_PAGE') {
    try {
      _handleExtractPage(sendResponse);
    } catch (err) {
      sendResponse({ ok: false, error: err.message });
    }
    return true;
  }

  if (msg.type === 'EXTRACT_INLINE') {
    try {
      _handleExtractInline(msg, sendResponse);
    } catch (err) {
      sendResponse({ ok: false, error: err.message });
    }
    return true;
  }

  if (msg.type === 'PING') {
    sendResponse({ ok: true });
    return true;
  }
});
