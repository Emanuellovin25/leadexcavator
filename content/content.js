/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — content.js
   Injected into every page. Listens for extraction requests
   from the popup and returns the page HTML/text for parsing.
═══════════════════════════════════════════════════════════ */

'use strict';

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'EXTRACT_PAGE') {
    try {
      // ── Expand hidden interactive elements before capturing HTML ──
      // Track every mutation so we can restore the page to its original state
      // after the snapshot. Without cleanup the user sees accordions/tabs
      // permanently open after a scan.

      const _restored = [];

      // 1. Open all <details> elements (native HTML disclosure widget)
      document.querySelectorAll('details:not([open])').forEach(d => {
        d.setAttribute('open', '');
        _restored.push(() => d.removeAttribute('open'));
      });

      // 2. Bootstrap / Tailwind collapse — add "show" to hidden panels
      document.querySelectorAll(
        '.collapse:not(.show), .tab-pane:not(.show):not(.active)'
      ).forEach(el => {
        el.classList.add('show');
        _restored.push(() => el.classList.remove('show'));
      });

      // 3. aria-hidden sections that look contact-related — unhide them
      document.querySelectorAll('[aria-hidden="true"]').forEach(el => {
        const sig = ((el.id || '') + ' ' + (el.className || '')).toLowerCase();
        if (/contact|about|team|address|location|phone|email|reach|touch/.test(sig)) {
          const prevDisplay = el.style.display;
          el.setAttribute('aria-hidden', 'false');
          if (prevDisplay === 'none') el.style.display = '';
          _restored.push(() => {
            el.setAttribute('aria-hidden', 'true');
            if (prevDisplay === 'none') el.style.display = prevDisplay;
          });
        }
      });

      // 4. Click "Show contact" / "Reveal email" style buttons
      //    Only elements whose visible text clearly signals a contact reveal.
      //    We cannot undo a click, but these are one-shot reveal buttons — the
      //    resulting DOM change is what we want captured in the HTML snapshot.
      document.querySelectorAll('button, [role="button"], a').forEach(el => {
        const txt = (el.textContent || el.getAttribute('aria-label') || '').toLowerCase().trim();
        if (/show (email|phone|contact|number)|reveal|display contact/.test(txt)) {
          try { el.click(); } catch (_) {}
        }
      });

      // 5. Scroll to trigger lazy-loaded content (IntersectionObserver-gated sections,
      //    sticky footers, scroll-revealed contact blocks). Done before the MutationObserver
      //    is set up so mutations from lazy-hydration are captured in the stability window.
      try {
        const totalH = Math.max(
          document.body.scrollHeight,
          document.documentElement.scrollHeight
        );
        if (totalH > window.innerHeight + 200) {
          window.scrollTo({ top: Math.floor(totalH * 0.4), behavior: 'instant' });
          window.scrollTo({ top: Math.floor(totalH * 0.75), behavior: 'instant' });
          window.scrollTo({ top: totalH, behavior: 'instant' });
          window.scrollTo({ top: 0, behavior: 'instant' }); // restore
        }
      } catch (_) {}

      // 6. Collect shadow DOM content — web components (Angular, Lit, Stencil, etc.)
      //    hide contact info inside shadow roots which document.innerHTML misses.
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

      // Wait for DOM to stabilize (no mutations for 150ms) before snapshot.
      // Hard cap at 1500ms for SPAs with slow async hydration (Next.js, Vue fetch).
      const MAX_WAIT    = 1000;
      const STABLE_MS   = 150;
      const startedAt   = Date.now();
      let lastMutation  = Date.now();

      function takeSnapshot() {
        observer.disconnect();
        clearTimeout(hardCap);
        try {
          const shadowHtml = _collectShadowHtml(document, 0);
          const snapshot = {
            ok:        true,
            html:      document.documentElement.innerHTML +
                       (shadowHtml ? '\n<!-- le-shadow-dom -->\n' + shadowHtml : ''),
            text:      document.body?.innerText || '',
            pageTitle: document.title || '',
            pageUrl:   location.href,
          };
          _restored.forEach(fn => { try { fn(); } catch (_) {} });
          sendResponse(snapshot);
        } catch (err) {
          _restored.forEach(fn => { try { fn(); } catch (_) {} });
          sendResponse({ ok: false, error: err.message });
        }
      }

      const observer = new MutationObserver(() => { lastMutation = Date.now(); });
      observer.observe(document.body || document.documentElement,
        { childList: true, subtree: true, characterData: true });

      const hardCap = setTimeout(takeSnapshot, MAX_WAIT);

      (function pollStable() {
        if (Date.now() - lastMutation >= STABLE_MS || Date.now() - startedAt >= MAX_WAIT) {
          takeSnapshot();
        } else {
          setTimeout(pollStable, 50);
        }
      })();

    } catch (err) {
      sendResponse({ ok: false, error: err.message });
    }
    return true; // keep message channel open for async response
  }

  if (msg.type === 'PING') {
    sendResponse({ ok: true });
    return true;
  }
});
