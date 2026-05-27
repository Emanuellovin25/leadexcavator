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

      // CSS ::before/::after content — emails hidden via content: on .email / [data-email]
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

      // Same-origin iframes (HubSpot forms, CallRail widgets) — inner document
      // is not included in documentElement.innerHTML; snapshot it separately.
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

      // Wait for DOM quiescence (no mutations for STABLE_MS) before snapshot.
      // Static pages typically snapshot in ~80–120ms. SPAs that keep mutating
      // never reach quiescence — hard-cap at MAX_WAIT and snapshot anyway.
      const MAX_WAIT     = 1000;
      const STABLE_MS    = 80;
      const POLL_MS      = 20;
      const startedAt    = Date.now();
      let lastMutation   = Date.now();
      let spaHydrating   = false;

      function takeSnapshot() {
        observer.disconnect();
        clearTimeout(hardCap);
        clearTimeout(pollTimer);
        try {
          const shadowHtml   = _collectShadowHtml(document, 0);
          const iframeHtml   = _collectSameOriginIframeHtml(8);
          const cssContent   = _collectCssPseudoContent();
          const snapshot = {
            ok:        true,
            html:      document.documentElement.innerHTML +
                       (shadowHtml ? '\n<!-- le-shadow-dom -->\n' + shadowHtml : '') +
                       (iframeHtml ? iframeHtml : '') +
                       (cssContent.length ? '\n<!-- le-css-content -->\n' + cssContent.join('\n') : ''),
            cssContent,
            text:      document.body?.innerText || '',
            pageTitle: document.title || '',
            pageUrl:   location.href,
            spaHydrating,
            waitMs:    Date.now() - startedAt,
          };
          _restored.forEach(fn => { try { fn(); } catch (_) {} });
          sendResponse(snapshot);
        } catch (err) {
          _restored.forEach(fn => { try { fn(); } catch (_) {} });
          sendResponse({ ok: false, error: err.message });
        }
      }

      const observer = new MutationObserver(() => {
        const now = Date.now();
        // Mutations still arriving after the first stability window → SPA hydration
        if (now - lastMutation < STABLE_MS && now - startedAt >= STABLE_MS) {
          spaHydrating = true;
        }
        lastMutation = now;
      });
      observer.observe(document.body || document.documentElement,
        { childList: true, subtree: true, characterData: true });

      const hardCap = setTimeout(takeSnapshot, MAX_WAIT);
      let pollTimer;

      (function pollStable() {
        const elapsed = Date.now() - startedAt;
        const quiet   = Date.now() - lastMutation >= STABLE_MS;
        if (quiet || elapsed >= MAX_WAIT) {
          takeSnapshot();
        } else {
          pollTimer = setTimeout(pollStable, POLL_MS);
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
