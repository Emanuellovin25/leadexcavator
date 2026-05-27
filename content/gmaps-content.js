/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — gmaps-content.js
   Primary path  : parallel fetch → parse JSON-LD / embedded data
   Fallback path : sequential click → panel extract
   Guarantee     : EVERY business emits GMAPS_RESULT, no exceptions.
═══════════════════════════════════════════════════════════ */

'use strict';

// Always remove old listener before re-registering (handles extension reload without tab refresh)
if (window._leGmapsListener) {
  try { chrome.runtime.onMessage.removeListener(window._leGmapsListener); } catch (_) {}
}
window._leGmapsLoaded = true;

{
  let _aborted = false;

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
  function post(msg) { try { chrome.runtime.sendMessage(msg); } catch (_) {} }

  function _cfg(key, fallback) {
    return window.Config?.[key] ?? fallback;
  }

  function _parsePlaceHtml(html, previewName) {
    if (window.GmapsParse?.parsePlaceHtml) {
      return window.GmapsParse.parsePlaceHtml(html, previewName);
    }
    return { name: previewName || '', phone: '', website: '', email: '', address: '', socialLinks: [] };
  }

  // ─────────────────────────────────────────────────────────
  // SOCIAL LINK EXTRACTION (shared patterns in social-patterns.js)
  // ─────────────────────────────────────────────────────────

  const _socialDefs = () => window.SocialPatterns?.SOCIAL_DEFS || [];

  function extractSocialLinksFromHtml(html) {
    if (window.SocialPatterns?.extractSocialLinksFromHtml) {
      return window.SocialPatterns.extractSocialLinksFromHtml(html);
    }
    return [];
  }

  function extractSocialLinksFromDOM() {
    const results = [];
    const seen    = new Set();
    const candidates = [
      ...document.querySelectorAll('[data-item-id*="social"] a[href]'),
      ...document.querySelectorAll('a[data-item-id*="social"][href]'),
    ];
    if (!candidates.length) {
      candidates.push(
        ...document.querySelectorAll('[data-item-id] a[href^="http"]'),
        ...document.querySelectorAll('a[data-item-id][href^="http"]'),
      );
    }
    for (const a of candidates) {
      const href = (a.href || '').split('?')[0].replace(/\/$/, '');
      for (const { platform, re } of _socialDefs()) {
        if (re.test(href) && !seen.has(platform)) {
          seen.add(platform);
          results.push({ platform, url: href });
          break;
        }
      }
    }
    return results;
  }

  // ─────────────────────────────────────────────────────────
  // PHONE — universal international extraction & validation
  // ─────────────────────────────────────────────────────────

  /**
   * Matches any plausible international phone number in a string.
   * Covers: E.164, NANP, EU, RO, IN, CN, BR, JP, AU, ME/Gulf, etc.
   * Rules: optional + prefix, 6–15 digits total, common separators.
   */
  const PHONE_RE = /(?<!\d)(\+?(?:\d{1,4}[\s\-.])?(?:\(0?\d{1,4}\)[\s\-.]?)?\d{1,4}(?:[\s\-.·•]\d{1,5}){1,5})(?!\d)/;

  /** Strip a raw phone string to digits only, return count. */
  function _digitCount(s) { return (s.match(/\d/g) || []).length; }

  /**
   * Decode HTML numeric entities that obfuscate phone digits.
   * e.g. "&#43;&#52;&#48;" → "+40", "&nbsp;" → " "
   */
  function _decodeHtmlEntities(s) {
    if (!s || !s.includes('&')) return s;
    return s
      .replace(/&#(\d+);/g,   (_, c) => String.fromCharCode(Number(c)))
      .replace(/&#x([0-9a-f]+);/gi, (_, c) => String.fromCharCode(parseInt(c, 16)))
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g,  '&')
      .replace(/&lt;/g,   '<')
      .replace(/&gt;/g,   '>');
  }

  /**
   * Clean and validate a phone candidate.
   * Returns the normalised string if it has 6–15 digits, else ''.
   */
  function _cleanPhone(raw) {
    if (!raw) return '';
    const decoded = _decodeHtmlEntities(String(raw));
    // Keep only: digits, +, space, hyphen, dot, parens, middle-dot, slash
    const cleaned = decoded.replace(/[^\d+\s\-().·•\/]/g, '').trim();
    // Strip leading/trailing non-digit noise
    const trimmed = cleaned.replace(/^[^\d+]+/, '').replace(/[^\d)]+$/, '');
    const digits  = _digitCount(trimmed);
    // Valid range: 6 (local short) – 15 (E.164 max)
    return (digits >= 6 && digits <= 15) ? trimmed : '';
  }

  /**
   * Scan a text node / short string for a phone number.
   * Returns cleaned phone or ''.
   */
  function _extractPhoneFromText(text) {
    if (!text) return '';
    const decoded = _decodeHtmlEntities(text);
    const m = decoded.match(PHONE_RE);
    return m ? _cleanPhone(m[0]) : '';
  }

  /**
   * Extract phone from a Maps search-result listing row (sidebar feed).
   * Phones are often plain text, not tel: links.
   */
  function _phoneFromListingNode(startNode, feed) {
    if (!startNode) return '';
    let node = startNode;
    for (let depth = 0; depth < 10 && node && node !== feed; depth++) {
      const tel = node.querySelector('a[href^="tel:"]');
      if (tel) {
        const p = _cleanPhone(tel.getAttribute('href').replace(/^tel:/i, ''));
        if (p) return p;
      }
      for (const el of node.querySelectorAll('[data-item-id^="phone:"], [data-item-id^="tel:"]')) {
        const id = el.getAttribute('data-item-id') || '';
        const fromId = _cleanPhone(id.replace(/^(?:phone|tel):/i, ''));
        if (fromId) return fromId;
        const fromLabel = _extractPhoneFromText(el.getAttribute('aria-label') || '');
        if (fromLabel) return fromLabel;
      }
      for (const el of node.querySelectorAll('[aria-label]')) {
        const label = (el.getAttribute('aria-label') || '').trim();
        if (/^(?:Phone|Tel|Telefon|Telephone|Fax|Call|Apel)\s*:/i.test(label)) {
          const p = _extractPhoneFromText(label.replace(/^[^:]+:\s*/i, '')) ||
            _cleanPhone(label.replace(/^[^:]+:\s*/i, ''));
          if (p) return p;
        }
      }
      for (const btn of node.querySelectorAll('button[aria-label], [data-tooltip]')) {
        const p = _extractPhoneFromText(btn.getAttribute('aria-label') || '') ||
          _extractPhoneFromText(btn.getAttribute('data-tooltip') || '');
        if (p) return p;
      }
      node = node.parentElement;
    }

    const article = startNode.closest?.('div.Nv2PK, [role="article"]') || startNode.parentElement;
    if (article) {
      for (const el of article.querySelectorAll('span, div, button')) {
        const t = (el.textContent || '').trim();
        if (t.length < 8 || t.length > 28) continue;
        if (!/\d/.test(t)) continue;
        const p = _extractPhoneFromText(t);
        if (p && _digitCount(p) >= 9) return p;
      }
    }
    return '';
  }

  /**
   * Extract a phone from URL query parameters
   * e.g. ?phone=+40752667733  ?tel=0752667733
   */
  function _phoneFromUrl(url) {
    if (!url) return '';
    try {
      const params = new URL(url).searchParams;
      for (const key of ['phone', 'tel', 'telephone', 'number', 'mobile', 'contact', 'gsm', 'fax']) {
        const v = params.get(key);
        if (v) { const p = _cleanPhone(v); if (p) return p; }
      }
    } catch (_) {}
    // Also try raw query string regex
    const m = url.match(/[?&](?:phone|tel|telephone|mobile|gsm)=([^&]+)/i);
    return m ? _cleanPhone(decodeURIComponent(m[1])) : '';
  }

  /**
   * Extract email address from a string.
   * Returns first valid email or ''.
   */
  const EMAIL_RE = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/;
  function _extractEmail(text) {
    if (!text) return '';
    const m = _decodeHtmlEntities(text).match(EMAIL_RE);
    return m ? m[0] : '';
  }

  // ─────────────────────────────────────────────────────────
  // HELPERS
  // ─────────────────────────────────────────────────────────

  function findFeed() {
    return (
      document.querySelector('div[role="feed"]') ||
      document.querySelector('.m6QErb[aria-label]') ||
      document.querySelector('.m6QErb[data-value]') ||
      document.querySelector('[role="main"] div[tabindex="-1"]') ||
      document.querySelector('.m6QErb')
    );
  }

  /**
   * Find the actual scrollable results container.
   * Returns the element that, when scrolled, loads more results.
   * May differ from findFeed() on newer Maps versions.
   */
  function findScrollable() {
    // Candidate selectors for the scrollable side panel
    const candidates = [
      document.querySelector('div[role="feed"]'),
      document.querySelector('.m6QErb[aria-label]'),
      document.querySelector('.m6QErb[data-value]'),
      document.querySelector('.m6QErb'),
      // New Maps: the panel container itself may be scrollable
      document.querySelector('[role="main"]'),
      document.querySelector('#QA0Szd'),
      document.querySelector('.bJzME'),
      document.querySelector('.TFQHme'),
      document.querySelector('[jsrenderer="yLiGnf"]'),
    ].filter(Boolean);

    // Prefer the one that is actually scrollable (scrollHeight > clientHeight)
    for (const el of candidates) {
      if (el.scrollHeight > el.clientHeight + 20) return el;
    }
    return candidates[0] || null;
  }

  /**
   * Walk up from a /maps/place/ link to find its card container
   * (direct child of the feed element).
   */
  function _getCardContainer(link, feed) {
    let n = link && link.parentElement;
    for (let i = 0; i < 14 && n && n !== feed && n !== document.body; i++) {
      if (n.parentElement === feed) return n;
      n = n.parentElement;
    }
    return null;
  }

  function findCardByHref(feed, href) {
    if (!href || !feed) return null;
    const cards = _collectCards(feed);
    for (const card of cards) {
      const link = card.querySelector?.('a[href*="/maps/place/"]') ||
        (card.matches?.('a[href*="/maps/place/"]') ? card : null);
      if (link && link.href === href) return card;
    }
    const link = Array.from(feed.querySelectorAll('a[href*="/maps/place/"]')).find(a => a.href === href);
    return link ? (_getCardContainer(link, feed) || link.closest('li') || link.parentElement) : null;
  }

  function _cleanGoogleUrl(url) {
    if (window.GmapsParse?._cleanGoogleUrl) return window.GmapsParse._cleanGoogleUrl(url);
    if (!url) return '';
    if (url.includes('google.com/url') || url.includes('/url?')) {
      const m = url.match(/[?&](?:q|url)=([^&]+)/);
      if (m) return decodeURIComponent(m[1]);
    }
    try { return decodeURIComponent(url); } catch (_) { return url; }
  }

  function _isGoogleUrl(url) {
    if (window.GmapsParse?._isGoogleUrl) return window.GmapsParse._isGoogleUrl(url);
    return /google\.|goo\.gl|maps\.app/i.test(url);
  }

  function _isEndOfResults(feed) {
    const endSel = window.Config?.GMAPS_SELECTORS?.endOfList || '.HlvSq, .lXJj5c, .PbZDve';
    if (document.querySelector(endSel)) return true;
    const root = feed || findFeed();
    if (!root) return false;
    const text = root.textContent || '';
    return /(?:reached the end|you'?ve seen all|ai ajuns la final|ende der liste|fin de la lista|fin de los resultados)/i.test(text);
  }

  // ─────────────────────────────────────────────────────────
  // PHASE 1 — scroll feed, collect card data
  // ─────────────────────────────────────────────────────────

  /**
   * Extract a business name from a card element.
   * Tries multiple selectors (obfuscated classes first, then semantic fallbacks).
   */
  function _extractCardName(card) {
    // ── aria-label on the card container itself (very reliable in newer Maps) ──
    const cardLabel = card.getAttribute('aria-label');
    if (cardLabel?.trim() && cardLabel.length < 120) return cardLabel.trim();

    // ── Known obfuscated class selectors ──────────────────
    const byClass = (
      card.querySelector('.qBF1Pd') ||
      card.querySelector('.fontHeadlineSmall') ||
      card.querySelector('[class*="fontHead"]') ||
      card.querySelector('[class*="NrDZNb"]') ||
      card.querySelector('[class*="qBF1Pd"]')
    );
    if (byClass?.textContent?.trim()) return byClass.textContent.trim();

    // ── Semantic: heading tags ─────────────────────────────
    const heading = card.querySelector('h1, h2, h3');
    if (heading?.textContent?.trim()) return heading.textContent.trim();

    // ── aria-label on the main place anchor ───────────────
    const mainLink = card.querySelector('a[href*="/maps/place/"]') || card.querySelector('a.hfpxzc');
    if (mainLink?.getAttribute('aria-label')?.trim()) return mainLink.getAttribute('aria-label').trim();

    // ── Extract business name from place URL path ──────────
    // URL: /maps/place/Business+Name/@lat,...
    if (mainLink?.href) {
      const m = mainLink.href.match(/\/maps\/place\/([^/@]+)/);
      if (m && m[1]) return decodeURIComponent(m[1].replace(/\+/g, ' '));
    }

    // ── Last resort: first meaningfully-sized text node ───
    for (const el of card.querySelectorAll('span[class], div[class]')) {
      const t = el.textContent?.trim() || '';
      if (t.length >= 3 && t.length <= 80 && !/^\d+(\.\d)?$/.test(t)) return t;
    }
    return '';
  }

  /**
   * Collect all unique place-card containers visible in the feed.
   * Tries 5 strategies in order of reliability so DOM changes don't break extraction.
   */
  function _collectCards(feed) {
    // ── Strategy 1: known obfuscated class (fastest) ──────
    const byClass = Array.from(feed.querySelectorAll('div.Nv2PK'));
    if (byClass.length) return byClass;

    // ── Strategy 2: <li> elements containing a place link ─
    const byLi = Array.from(feed.querySelectorAll('li')).filter(li =>
      li.querySelector('a[href*="/maps/place/"]')
    );
    if (byLi.length) return byLi;

    // ── Strategy 3: direct children of feed with place link
    const byDirectChild = Array.from(feed.children).filter(child =>
      child.nodeType === 1 && child.querySelector('a[href*="/maps/place/"]')
    );
    if (byDirectChild.length) return byDirectChild;

    // ── Strategy 4: walk up from each link to feed child ──
    const seen = new Set();
    const cards = [];
    for (const a of feed.querySelectorAll('a[href*="/maps/place/"]')) {
      if (seen.has(a.href)) continue;
      seen.add(a.href);
      const container = _getCardContainer(a, feed);
      if (container && !seen.has(container)) {
        seen.add(container);
        cards.push(container);
      }
    }
    if (cards.length) return cards;

    // ── Strategy 5: whole-document fallback via <li> only ────
    const seenHref = new Set();
    const globalCards = [];
    for (const a of document.querySelectorAll('a[href*="/maps/place/"]')) {
      if (seenHref.has(a.href)) continue;
      seenHref.add(a.href);
      const container = a.closest('li');
      if (container && !seenHref.has(container)) {
        seenHref.add(container);
        globalCards.push(container);
      }
    }
    return globalCards;
  }

  async function loadAllResults(feed) {
    const MAX_SCROLL_MS = _cfg('GMAPS_SCROLL_MS', 90_000);
    const SCROLL_TICK = _cfg('GMAPS_SCROLL_TICK_MS', 500);
    const STABLE_TICKS = _cfg('GMAPS_SCROLL_STABLE_TICKS', 5);
    const RETRY_WAIT = _cfg('GMAPS_SCROLL_RETRY_WAIT_MS', 3000);
    const RETRY_COUNT = _cfg('GMAPS_SCROLL_RETRY_COUNT', 2);

    async function _scrollUntilStable() {
      let prevCount = 0;
      let stable = 0;
      const scrollStart = Date.now();
      while (stable < STABLE_TICKS && !_aborted && (Date.now() - scrollStart) < MAX_SCROLL_MS) {
        const links = feed.querySelectorAll('a[href*="/maps/place/"]');
        const count = new Set(Array.from(links).map(a => a.href)).size;
        if (count === prevCount) { stable++; } else { stable = 0; prevCount = count; }
        post({ type: 'GMAPS_PROGRESS', phase: 'scrolling', count });
        if (_isEndOfResults(feed)) break;
        feed.scrollTop = feed.scrollHeight;
        await sleep(SCROLL_TICK);
      }
      return prevCount;
    }

    let prevCount = await _scrollUntilStable();
    if (!_isEndOfResults(feed) && prevCount > 0) {
      for (let r = 0; r < RETRY_COUNT && !_aborted && !_isEndOfResults(feed); r++) {
        post({ type: 'GMAPS_PROGRESS', phase: 'scroll_retry', count: prevCount, attempt: r + 1 });
        await sleep(RETRY_WAIT);
        prevCount = await _scrollUntilStable();
      }
    }

    feed.scrollTop = 0;
    await sleep(200);

    // ── Collect results directly from links (no card-container needed) ────
    const SKIP_NAMES = /^(results|sponsored|advertisement|more results|search results)$/i;
    const seenHref   = new Set();
    const results    = [];

    for (const a of feed.querySelectorAll('a[href*="/maps/place/"]')) {
      if (!a.href || seenHref.has(a.href)) continue;
      seenHref.add(a.href);

      // Name: aria-label on link → URL path decode → skip
      let name = (a.getAttribute('aria-label') || '').trim();
      // Strip Google Maps suffixes like "· Visited link", "· Saved"
      name = name.replace(/\s*[·•–]\s*(Visited link|Saved|Previously visited)[^]*$/i, '').trim();
      if (!name) {
        const m = a.href.match(/\/maps\/place\/([^/@?#]+)/);
        if (m) name = decodeURIComponent(m[1].replace(/\+/g, ' ')).trim();
      }
      if (!name || name.length < 2 || SKIP_NAMES.test(name)) continue;

      // Phone: sidebar listing (tel: link, aria-label, or visible number text)
      const listingRoot = a.closest('div.Nv2PK, [role="article"]') || a.parentElement;
      let phone = _phoneFromListingNode(listingRoot, feed);

      // Website: attempt from authority link in nearby container
      let website = '';
      let webNode = listingRoot;
      for (let i = 0; i < 8 && webNode && webNode !== feed; i++) {
        const web = webNode.querySelector('a[data-item-id="authority"]') ||
                    webNode.querySelector('a[aria-label*="website" i]');
        if (web) {
          const raw = _cleanGoogleUrl(web.href || '');
          if (raw && !_isGoogleUrl(raw)) { website = raw; break; }
        }
        webNode = webNode.parentElement;
      }

      results.push({ href: a.href, name, phone, website });
    }
    return results;
  }

  // ─────────────────────────────────────────────────────────
  // PHASE 2 — parallel fetch + parse
  // ─────────────────────────────────────────────────────────

  /**
   * Fetch a Maps place page.
   * Returns { data, httpOk } — data is always populated if httpOk,
   * null + httpOk:false on network error/timeout.
   */
  async function fetchPlace(href, previewName) {
    if (!href) return { data: null, httpOk: false };
    const timeoutMs = _cfg('GMAPS_FETCH_TIMEOUT_MS', 9000);
    try {
      const ctrl = new AbortController();
      const t    = setTimeout(() => ctrl.abort(), timeoutMs);
      const res  = await fetch(href, { credentials: 'include', signal: ctrl.signal });
      clearTimeout(t);
      if (!res.ok) return { data: null, httpOk: false };
      const html = await res.text();
      return { data: _parsePlaceHtml(html, previewName), httpOk: true };
    } catch (_) {
      return { data: null, httpOk: false };
    }
  }

  async function fetchPlaceWithRetry(href, previewName) {
    const retries = _cfg('GMAPS_FETCH_RETRY_COUNT', 1);
    const delayMs = _cfg('GMAPS_FETCH_RETRY_DELAY_MS', 2000);
    let result = await fetchPlace(href, previewName);
    for (let r = 0; r < retries && !result.httpOk && !_aborted; r++) {
      await sleep(delayMs);
      result = await fetchPlace(href, previewName);
    }
    return result;
  }

  /**
   * Run parallel fetches for all cards.
   * GUARANTEE: every card gets a GMAPS_RESULT before this function returns.
   * Returns fetched[]: null = still needs click fallback, object = done.
   */
  async function parallelFetch(cardData) {
    const total   = cardData.length;
    const fetched = new Array(total).fill(null);
    const BATCH = _cfg('GMAPS_FETCH_BATCH', 8);

    for (let i = 0; i < total && !_aborted; i += BATCH) {
      const slice = cardData.slice(i, i + BATCH);
      await Promise.all(slice.map(async (card, j) => {
        const idx = i + j;

        const { data, httpOk } = await fetchPlaceWithRetry(card.href, card.name);

        if (httpOk && data) {
          // HTTP fetch succeeded — merge with card data
          data._listName = card.name;
          data._href     = card.href;
          if (!data.name)    data.name    = card.name;
          if (!data.phone   && card.phone)   data.phone   = card.phone;
          if (!data.website && card.website) data.website = card.website;

          fetched[idx] = data;
          post({ type: 'GMAPS_RESULT', business: data, index: idx, total });

          // Retry via click fallback if still missing phone or website
          if (!data.phone || !data.website) fetched[idx] = null;
        } else {
          // Network failure — emit what we know from the card immediately
          const partial = {
            name:        card.name,
            phone:       card.phone || '',
            website:     card.website || '',
            email:       '',
            address:     '',
            socialLinks: [],
            _listName:   card.name,
            _href:       card.href,
          };
          post({ type: 'GMAPS_RESULT', business: partial, index: idx, total });
          // Retry via click fallback if phone or website still missing
          if (!card.phone || !card.website) fetched[idx] = null;
        }
      }));
    }

    return fetched;
  }

  // ─────────────────────────────────────────────────────────
  // PANEL WAIT HELPERS
  // ─────────────────────────────────────────────────────────

  function waitForPanelChange(prevUrl, prevName, timeout = 1500) {
    return new Promise(resolve => {
      const start = Date.now();
      function check() {
        if (location.href !== prevUrl) { resolve('url'); return; }
        const el = document.querySelector('h1.DUwDvf, .fontHeadlineLarge, h1[jslog], h1');
        if (el?.textContent?.trim() && el.textContent.trim() !== prevName) { resolve('name'); return; }
        if (Date.now() - start > timeout) { resolve(null); return; }
        setTimeout(check, 20);
      }
      setTimeout(check, 15);
    });
  }

  function waitForPanelData(timeout = 2000) {
    return new Promise(resolve => {
      const start = Date.now();
      function check() {
        // Resolve immediately on any phone indicator
        if (document.querySelector('a[href^="tel:"]'))             { resolve(); return; }
        for (const b of document.querySelectorAll('[data-item-id]')) {
          const id = b.getAttribute('data-item-id') || '';
          if (id.startsWith('phone:') || id.startsWith('tel:'))   { resolve(); return; }
        }
        if (document.querySelector('[aria-label*="Phone" i]'))     { resolve(); return; }
        if (document.querySelector('[aria-label*="Telefon" i]'))   { resolve(); return; }
        // Resolve immediately on any website indicator
        if (document.querySelector('a[data-item-id="authority"]')) { resolve(); return; }
        if (document.querySelector('a[aria-label*="website" i]'))  { resolve(); return; }
        // Resolve immediately on address indicator
        if (document.querySelector('[data-item-id="address"]'))    { resolve(); return; }
        if (document.querySelector('[data-item-id="oloc"]'))       { resolve(); return; }
        // Panel content loaded (name visible) — resolve quickly, don't wait for more
        const name = document.querySelector('h1, [role="heading"]')?.textContent?.trim();
        if (name && Date.now() - start > 400)                      { resolve(); return; }
        if (Date.now() - start > timeout)                          { resolve(); return; }
        setTimeout(check, 25);
      }
      setTimeout(check, 40);
    });
  }

  function extractDetailFromPanel() {
    const d = { phone: '', website: '', socialLinks: [] };

    // ── Name ─────────────────────────────────────────────
    d.name = (
      document.querySelector('h1.DUwDvf') ||
      document.querySelector('.fontHeadlineLarge') ||
      document.querySelector('h1[jslog]') ||
      document.querySelector('h1')
    )?.textContent?.trim() || '';

    // ── Phone ────────────────────────────────────────────
    // 1. <a href="tel:..."> — most reliable, unlikely to change
    for (const telLink of document.querySelectorAll('a[href^="tel:"]')) {
      const p = _cleanPhone(telLink.getAttribute('href').replace('tel:', ''));
      if (p) { d.phone = p; break; }
    }
    // 2. data-item-id starts with "phone:" or "tel:"
    if (!d.phone) {
      for (const b of document.querySelectorAll('[data-item-id]')) {
        const id = b.getAttribute('data-item-id') || '';
        if (id.startsWith('phone:') || id.startsWith('tel:')) {
          const label = b.getAttribute('aria-label') || '';
          const p = _cleanPhone(label.replace(/^[Pp]hone:\s*/i, '')) ||
            _cleanPhone(b.textContent?.trim() || '');
          if (p) { d.phone = p; break; }
        }
      }
    }
    // 3. aria-label "Phone: ..." in multiple languages
    if (!d.phone) {
      const phoneBtn = document.querySelector(
        '[aria-label^="Phone:"], [aria-label^="phone:"], ' +
        '[aria-label^="Tel:"], [aria-label^="Téléphone:"], ' +
        '[aria-label^="Telefono:"], [aria-label^="Telefon:"], ' +
        '[aria-label^="Telefoane:"], [aria-label^="Fax:"]'
      );
      if (phoneBtn) d.phone = _cleanPhone((phoneBtn.getAttribute('aria-label') || '').replace(/^[^:]+:\s*/, ''));
    }
    // 4. Any element with data-item-id containing "phone"
    if (!d.phone) {
      for (const el of document.querySelectorAll('[data-item-id*="phone"], [data-item-id*="tel"]')) {
        const p = _extractPhoneFromText(el.textContent?.trim() || '');
        if (p) { d.phone = p; break; }
      }
    }
    // 5. Scan ALL text nodes with phone-shaped content (semantic + class fallback)
    if (!d.phone) {
      const candidates = document.querySelectorAll(
        '[role="main"] span, [role="main"] div, ' +
        '.Io6YTe, .fontBodyMedium, .rogA2c, [class*="fontBody"], .DkEaL, .UsdlK'
      );
      for (const el of candidates) {
        if (el.children.length > 2) continue; // skip containers
        const t = el.textContent?.trim() || '';
        if (t.length <= 30) {
          const p = _extractPhoneFromText(t);
          if (p) { d.phone = p; break; }
        }
      }
    }

    // ── Website ──────────────────────────────────────────
    const webSelectors = [
      'a[data-item-id="authority"]',
      '[data-item-id="authority"] a',
      'a[aria-label*="website" i]',
      'a[aria-label*="Website" i]',
      'a[aria-label*="webpage" i]',
      'a[aria-label*="homepage" i]',
      'a[aria-label*="sito" i]',
      'a[aria-label*="sitio" i]',
      'a[aria-label*="сайт" i]',
      'a[aria-label*="网站" i]',
      'a[data-value*="Website" i]',
      'a[data-tooltip*="website" i]',
      'a[jsaction*="website" i]',
      'a[jsaction*="pane.place.website"]',
      'a[href^="http"]:not([href*="google."])[data-item-id]',
      '[role="main"] a[href^="http"]:not([href*="google."]):not([href*="maps.app"])',
      '.CsEnBe a[href^="http"]:not([href*="google."])',
      '.widget-pane-link[href^="http"]:not([href*="google."])',
    ];
    for (const sel of webSelectors) {
      try {
        const el = document.querySelector(sel);
        if (el) {
          const url = _cleanGoogleUrl(el.href || el.getAttribute('href') || '');
          if (url && !_isGoogleUrl(url) && url.startsWith('http')) { d.website = url; break; }
        }
      } catch (_) {}
    }

    // ── Email from Maps panel ────────────────────────────
    d.email = '';
    // 1. data-item-id starts with "email:"
    for (const b of document.querySelectorAll('[data-item-id]')) {
      const id = b.getAttribute('data-item-id') || '';
      if (id.startsWith('email:') || id.includes(':email')) {
        const label = b.getAttribute('aria-label') || b.textContent || '';
        const e = _extractEmail(label);
        if (e) { d.email = e; break; }
      }
    }
    // 2. <a href="mailto:...">
    if (!d.email) {
      const mailLink = document.querySelector('a[href^="mailto:"]');
      if (mailLink) d.email = _extractEmail(mailLink.getAttribute('href').replace('mailto:', '').split('?')[0]);
    }
    // 3. aria-label "Email: ..."
    if (!d.email) {
      const emailBtn = document.querySelector('[aria-label*="@"]');
      if (emailBtn) d.email = _extractEmail(emailBtn.getAttribute('aria-label') || '');
    }
    // 4. Scan visible text for email (last resort — short text nodes only)
    if (!d.email) {
      for (const el of document.querySelectorAll('.Io6YTe, .fontBodyMedium, .rogA2c, [class*="fontBody"]')) {
        const t = el.textContent?.trim() || '';
        if (t.includes('@') && t.length < 80) {
          const e = _extractEmail(t);
          if (e) { d.email = e; break; }
        }
      }
    }

    // ── Phone from URL params (website link in panel) ────
    if (!d.phone && d.website) {
      const p = _phoneFromUrl(d.website);
      if (p) d.phone = p;
    }

    // ── Phone from data-* attributes in DOM ──────────────
    if (!d.phone) {
      for (const el of document.querySelectorAll('[data-phone],[data-tel],[data-telephone],[data-mobile],[data-gsm]')) {
        const v = el.getAttribute('data-phone') || el.getAttribute('data-tel') ||
                  el.getAttribute('data-telephone') || el.getAttribute('data-mobile') ||
                  el.getAttribute('data-gsm') || '';
        const p = _cleanPhone(v);
        if (p) { d.phone = p; break; }
      }
    }

    // ── Address from Maps panel ────────────────────────
    d.address = '';
    // 1. data-item-id="address" or "oloc" (address / location)
    for (const b of document.querySelectorAll('[data-item-id]')) {
      const id = b.getAttribute('data-item-id') || '';
      if (id === 'address' || id === 'oloc' || id.startsWith('address:') || id.startsWith('oloc:')) {
        const label = (b.getAttribute('aria-label') || '').replace(/^(?:Address|Adresă|Adresse|Indirizzo|Dirección):\s*/i, '').trim();
        if (label && label.length >= 5) { d.address = label; break; }
        const txt = (b.textContent || '').trim();
        if (txt && txt.length >= 5 && txt.length <= 200) { d.address = txt; break; }
      }
    }
    // 2. aria-label "Address: ..." patterns
    if (!d.address) {
      const addrBtn = document.querySelector(
        '[aria-label^="Address:"], [aria-label^="address:"], ' +
        '[aria-label^="Adresă:"], [aria-label^="Adresse:"], ' +
        '[aria-label^="Indirizzo:"], [aria-label^="Dirección:"]'
      );
      if (addrBtn) {
        d.address = (addrBtn.getAttribute('aria-label') || '').replace(/^[^:]+:\s*/, '').trim();
      }
    }
    // 3. Semantic: text near map pin icon or in address-classed elements
    if (!d.address) {
      for (const el of document.querySelectorAll('.Io6YTe, .rogA2c, [class*="fontBody"]')) {
        const t = (el.textContent || '').trim();
        if (t.length >= 10 && t.length <= 200 && /\d/.test(t) && /[A-Za-z]/.test(t)) {
          const parent = el.closest('[data-item-id]');
          if (parent) {
            const pid = parent.getAttribute('data-item-id') || '';
            if (pid === 'address' || pid === 'oloc' || pid.startsWith('address') || pid.startsWith('oloc')) {
              d.address = t;
              break;
            }
          }
        }
      }
    }

    d.socialLinks = extractSocialLinksFromDOM();
    return d;
  }

  // ─────────────────────────────────────────────────────────
  // PHASE 3 — click fallback (supplement missing website/phone)
  // ─────────────────────────────────────────────────────────

  async function clickFallback(cardData, missingIndices, total) {
    if (!missingIndices.length) return;

    const feed        = findFeed();
    let prevUrl       = location.href;
    let prevName      = '';
    const budgetStart = Date.now();
    const BUDGET_MS   = _cfg('GMAPS_CLICK_BUDGET_MS', 60_000);

    for (const i of missingIndices) {
      if (_aborted) break;
      if (Date.now() - budgetStart > BUDGET_MS) break;

      const { href, name: previewName } = cardData[i];
      post({ type: 'GMAPS_PROGRESS', phase: 'extracting', current: i + 1, total, name: previewName });

      if (!href) continue;

      const freshFeed = findFeed() || feed;
      let card = freshFeed ? findCardByHref(freshFeed, href) : null;

      if (!card && freshFeed) {
        const link = Array.from(freshFeed.querySelectorAll('a[href*="/maps/place/"]')).find(a => a.href === href);
        if (link) {
          link.scrollIntoView({ block: 'center' });
          await sleep(150);
          card = findCardByHref(freshFeed, href) || _getCardContainer(link, freshFeed) || link.closest('li') || link.parentElement;
        }
      }

      let clicked = false;
      if (!card) {
        try {
          const panelLink = document.querySelector(`a[href="${href}"]`) ||
                            document.querySelector(`a[href*="${href.split('/place/')[1]?.split('/')[0]}"]`);
          if (panelLink) { panelLink.click(); clicked = true; }
        } catch (_) {}
      } else {
        card.scrollIntoView({ block: 'center' });
        const clickTarget =
          card.querySelector('a[href*="/maps/place/"]') ||
          card.querySelector('a.hfpxzc') ||
          card.querySelector('a[href]') ||
          card;
        try { clickTarget.click(); clicked = true; } catch (_) {}
      }

      if (!clicked) {
        // Nothing clickable — skip, GMAPS_RESULT already emitted by parallelFetch
        continue;
      }

      // Wait for panel to open (URL or name change). Timeout is generous — Maps can be slow.
      await waitForPanelChange(prevUrl, prevName, 2500);
      await waitForPanelData();

      const detail = extractDetailFromPanel();
      detail._listName = previewName;
      detail._href     = href;

      if (!detail.name || /^(results|google maps|search results|find a place)$/i.test(detail.name)) {
        detail.name = previewName;
      }

      // Guard against stale panel data: check that at least one significant word in the
      // extracted name matches the expected business name before emitting the supplement.
      // This prevents the "same data for all" bug when clicks don't open new panels.
      const _norm  = s => (s || '').toLowerCase().replace(/[^a-z0-9]/g, ' ').trim();
      const _words = s => _norm(s).split(/\s+/).filter(w => w.length > 3);
      const extractedWords = _words(detail.name);
      const expectedWords  = _words(previewName);
      const namesOverlap   = extractedWords.length === 0 || expectedWords.length === 0 ||
                             extractedWords.some(w => expectedWords.includes(w));

      // Always advance tracking state so next iteration detects a real change
      prevUrl  = location.href;
      prevName = document.querySelector('h1.DUwDvf, .fontHeadlineLarge, h1[jslog], h1')?.textContent?.trim() || detail.name;

      if (!namesOverlap) {
        // Panel still shows a different business — skip to avoid poisoning this record
        continue;
      }

      post({ type: 'GMAPS_SUPPLEMENT', business: detail, index: i });
      await sleep(100);
    }
  }

  // ─────────────────────────────────────────────────────────
  // MAIN
  // ─────────────────────────────────────────────────────────

  let _clickCapOverride = null;

  async function run(clickCap) {
    _aborted = false;
    _clickCapOverride = clickCap || null;
    post({ type: 'GMAPS_PROGRESS', phase: 'init', count: 0 });

    let feed = findFeed();
    if (!feed) {
      feed = document.querySelector('[role="main"]');
      if (!feed) {
        post({ type: 'GMAPS_ERROR', error: 'No search results found. Please search for businesses on Google Maps first.' });
        return;
      }
    }

    // Phase 1 — scroll
    post({ type: 'GMAPS_PROGRESS', phase: 'scrolling', count: 0 });
    const cardData = await loadAllResults(feed);
    const total    = cardData.length;
    if (!total) {
      post({ type: 'GMAPS_ERROR', error: 'No businesses found in the results panel.' });
      return;
    }

    // Announce all cards as "processing"
    cardData.forEach((c, i) => {
      post({ type: 'GMAPS_PROGRESS', phase: 'extracting', current: i, total, name: c.name });
    });

    // Phase 2 — parallel fetch (GUARANTEES every item gets GMAPS_RESULT)
    const fetched = await parallelFetch(cardData);

    // Phase 3 — click fallback only for items still needing website
    const missing = fetched.map((r, i) => r === null ? i : -1).filter(i => i >= 0);
    if (missing.length) {
      const clickCap = _clickCapOverride ?? _cfg('GMAPS_CLICK_CAP_FREE', 50);
      if (missing.length > clickCap) {
        post({ type: 'GMAPS_PROGRESS', phase: 'cap_warning', skipped: missing.length - clickCap, total });
      }
      await clickFallback(cardData, missing.slice(0, clickCap), total);
    }

    post({ type: 'GMAPS_DONE', results: [], total });
  }

  // ─────────────────────────────────────────────────────────
  // MESSAGE LISTENER
  // ─────────────────────────────────────────────────────────

  window._leGmapsListener = (msg, _sender, sendResponse) => {
    if (msg.type === 'GMAPS_EXTRACT') {
      run(msg.clickCap).catch(err => post({ type: 'GMAPS_ERROR', error: 'Error: ' + (err?.message || err) }));
      sendResponse({ ok: true });
      return true;
    }
    if (msg.type === 'GMAPS_ABORT') {
      _aborted = true;
      sendResponse({ ok: true });
      return true;
    }
  };
  chrome.runtime.onMessage.addListener(window._leGmapsListener);
}
