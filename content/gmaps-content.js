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

  // ─────────────────────────────────────────────────────────
  // SOCIAL LINK EXTRACTION
  // ─────────────────────────────────────────────────────────

  const SOCIAL_DEFS = [
    // ── Major social networks ─────────────────────────────
    { platform: 'Facebook',     re: /https?:\/\/(?:www\.|m\.|web\.|l\.)?(?:facebook|fb)\.com\/(?!sharer|share\/|dialog\/|plugins\/|photo|video|story\.php|groups\/create|events\/create|pages\/create|ads\/|marketplace\/|watch\/|gaming\/)([a-zA-Z0-9._%+\-]{3,})/i },
    { platform: 'Instagram',    re: /https?:\/\/(?:www\.|m\.)?instagram\.com\/(?!p\/|reel\/|explore\/|stories\/|tv\/|igtv\/|direct\/|accounts\/|legal\/|_u\/)([a-zA-Z0-9_.]{1,30})\/?(?:\?|$|")/i },
    { platform: 'Twitter/X',    re: /https?:\/\/(?:www\.)?(?:twitter|x)\.com\/(?!intent\/|share\/|home|search|hashtag|i\/|compose\/|login|signup|oauth|en\/)([a-zA-Z0-9_]{1,50})/i },
    { platform: 'LinkedIn',     re: /https?:\/\/(?:www\.|[a-z]{2}\.)?linkedin\.com\/(?:company|in|school|pub|showcase|organization)\/([a-zA-Z0-9\-_.]+)/i },
    { platform: 'TikTok',       re: /https?:\/\/(?:www\.|vm\.)?tiktok\.com\/@([a-zA-Z0-9_.]{1,50})/i },
    { platform: 'YouTube',      re: /https?:\/\/(?:www\.|m\.)?youtube\.com\/(?:@|channel\/|user\/|c\/|embed\/)([a-zA-Z0-9\-_]{2,})/i },
    { platform: 'Pinterest',    re: /https?:\/\/(?:www\.|[a-z]{2}\.)?pinterest\.(?:com|[a-z]{2,3})\/([a-zA-Z0-9_\-]{3,})\/?(?:\?|$|")/i },
    { platform: 'Snapchat',     re: /https?:\/\/(?:www\.)?snapchat\.com\/add\/([a-zA-Z0-9_.\-]{3,})/i },
    { platform: 'Tumblr',       re: /https?:\/\/(?:([a-zA-Z0-9\-]{3,})\.tumblr\.com|(?:www\.)?tumblr\.com\/([a-zA-Z0-9_\-]{3,}))/i },
    { platform: 'Reddit',       re: /https?:\/\/(?:www\.|old\.)?reddit\.com\/(?:r|u|user)\/([a-zA-Z0-9_\-]{3,})/i },
    // ── Video / streaming ────────────────────────────────
    { platform: 'Vimeo',        re: /https?:\/\/(?:www\.)?vimeo\.com\/(?!video\/)([a-zA-Z0-9_\-]+)/i },
    { platform: 'Twitch',       re: /https?:\/\/(?:www\.)?twitch\.tv\/([a-zA-Z0-9_]{3,})/i },
    { platform: 'Dailymotion',  re: /https?:\/\/(?:www\.)?dailymotion\.com\/([a-zA-Z0-9_\-]{3,})/i },
    { platform: 'Rumble',       re: /https?:\/\/(?:www\.)?rumble\.com\/(?:c\/|user\/)([a-zA-Z0-9_\-]+)/i },
    // ── Music / audio ────────────────────────────────────
    { platform: 'Spotify',      re: /https?:\/\/open\.spotify\.com\/(?:artist|show|user|playlist)\/([a-zA-Z0-9]+)/i },
    { platform: 'SoundCloud',   re: /https?:\/\/(?:www\.)?soundcloud\.com\/([a-zA-Z0-9_\-]{3,})/i },
    { platform: 'Bandcamp',     re: /https?:\/\/(?:([a-zA-Z0-9\-]+)\.bandcamp\.com|(?:www\.)?bandcamp\.com\/([a-zA-Z0-9_\-]+))/i },
    { platform: 'Mixcloud',     re: /https?:\/\/(?:www\.)?mixcloud\.com\/([a-zA-Z0-9_\-]{3,})/i },
    { platform: 'Deezer',       re: /https?:\/\/(?:www\.)?deezer\.com\/(?:[a-z]{2}\/)?(?:artist|show|profile)\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Apple Music',  re: /https?:\/\/music\.apple\.com\/(?:[a-z]{2}\/)?(?:artist|album|playlist)\/([a-zA-Z0-9_\-]+)/i },
    // ── Messaging / communication ─────────────────────────
    { platform: 'WhatsApp',     re: /https?:\/\/(?:wa\.me|api\.whatsapp\.com\/send|wa\.link|chat\.whatsapp\.com)\/([a-zA-Z0-9?&=+%\-]+)/i },
    { platform: 'Telegram',     re: /https?:\/\/(?:t\.me|telegram\.me|telegram\.dog)\/([a-zA-Z0-9_]{4,})/i },
    { platform: 'Viber',        re: /https?:\/\/(?:www\.)?(?:chats\.viber\.com|viber\.com\/[a-z]+)\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Discord',      re: /https?:\/\/(?:www\.)?discord\.(?:gg|com\/invite)\/([a-zA-Z0-9_\-]{2,})/i },
    { platform: 'WeChat',       re: /https?:\/\/(?:www\.)?weixin\.qq\.com\/r\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Line',         re: /https?:\/\/(?:line\.me|lin\.ee)\/(?:R\/ti\/p\/|ti\/p\/)?([a-zA-Z0-9_@\-]+)/i },
    { platform: 'Signal',       re: /https?:\/\/signal\.me\/#p\/([a-zA-Z0-9+\/=]+)/i },
    // ── Creative / design / dev ───────────────────────────
    { platform: 'Behance',      re: /https?:\/\/(?:www\.)?behance\.net\/([a-zA-Z0-9_\-]{3,})/i },
    { platform: 'Dribbble',     re: /https?:\/\/(?:www\.)?dribbble\.com\/([a-zA-Z0-9_\-]{3,})/i },
    { platform: 'GitHub',       re: /https?:\/\/(?:www\.)?github\.com\/(?!marketplace|sponsors|features|enterprise|pricing|about|login|join|organizations\/)([a-zA-Z0-9_\-]{1,39})/i },
    { platform: 'GitLab',       re: /https?:\/\/(?:www\.)?gitlab\.com\/([a-zA-Z0-9_.\-]{3,})/i },
    { platform: 'Figma',        re: /https?:\/\/(?:www\.)?figma\.com\/@([a-zA-Z0-9_\-]+)/i },
    { platform: 'DeviantArt',   re: /https?:\/\/(?:www\.)?deviantart\.com\/([a-zA-Z0-9_\-]{3,})/i },
    { platform: 'ArtStation',   re: /https?:\/\/(?:www\.)?artstation\.com\/([a-zA-Z0-9_\-]{3,})/i },
    { platform: '500px',        re: /https?:\/\/(?:www\.)?500px\.com\/(?:p\/)?([a-zA-Z0-9_\-]{3,})/i },
    { platform: 'Flickr',       re: /https?:\/\/(?:www\.)?flickr\.com\/(?:photos|people)\/([a-zA-Z0-9@_\-]+)/i },
    // ── Blogging / content ────────────────────────────────
    { platform: 'Medium',       re: /https?:\/\/(?:(?:www\.)?medium\.com\/@?|([a-zA-Z0-9\-]{3,})\.medium\.com\/)([a-zA-Z0-9_\-]{3,})?/i },
    { platform: 'Substack',     re: /https?:\/\/(?:([a-zA-Z0-9\-]{3,})\.substack\.com|(?:www\.)?substack\.com\/(@[a-zA-Z0-9_]+))/i },
    { platform: 'WordPress',    re: /https?:\/\/(?:([a-zA-Z0-9\-]{3,})\.wordpress\.com|(?:www\.)?wordpress\.com\/([a-zA-Z0-9_\-]+))/i },
    // ── E-commerce / marketplace ──────────────────────────
    { platform: 'Etsy',         re: /https?:\/\/(?:www\.)?etsy\.com\/shop\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Amazon',       re: /https?:\/\/(?:www\.)?amazon\.(?:com|co\.uk|de|fr|it|es|ca|com\.au)\/(?:shops|s\?seller=|seller-profile)\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'eBay',         re: /https?:\/\/(?:www\.)?ebay\.(?:com|co\.uk|de|fr|it|es)\/usr\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Shopify',      re: /https?:\/\/([a-zA-Z0-9\-]+)\.myshopify\.com/i },
    // ── Professional / reviews ────────────────────────────
    { platform: 'Yelp',         re: /https?:\/\/(?:www\.|[a-z]{2}\.)?yelp\.(?:com|[a-z]{2,3})\/biz\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Trustpilot',   re: /https?:\/\/(?:www\.)?trustpilot\.com\/review\/([a-zA-Z0-9._\-]+)/i },
    { platform: 'Tripadvisor',  re: /https?:\/\/(?:www\.)?tripadvisor\.(?:com|[a-z]{2,3})\/(?:Hotel|Restaurant|Attraction)_Review[^"'\s]*/i },
    { platform: 'Booking',      re: /https?:\/\/(?:www\.)?booking\.com\/hotel\/[a-z]{2}\/([a-zA-Z0-9\-_.]+)/i },
    { platform: 'Airbnb',       re: /https?:\/\/(?:www\.)?airbnb\.(?:com|[a-z]{2,3})\/(?:rooms|users\/show)\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Glassdoor',    re: /https?:\/\/(?:www\.)?glassdoor\.(?:com|[a-z]{2,3})\/(?:Overview|employer)\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Clutch',       re: /https?:\/\/(?:www\.)?clutch\.co\/profile\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'G2',           re: /https?:\/\/(?:www\.)?g2\.com\/products\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Capterra',     re: /https?:\/\/(?:www\.)?capterra\.com\/p\/\d+\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'ProductHunt',  re: /https?:\/\/(?:www\.)?producthunt\.com\/(?:posts|products)\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Foursquare',   re: /https?:\/\/(?:www\.)?(?:foursquare|swarmapp)\.com\/(?:v\/|venue\/)([a-zA-Z0-9_\-]+)/i },
    { platform: 'Houzz',        re: /https?:\/\/(?:www\.)?houzz\.(?:com|[a-z]{2,3})\/pro\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Wellfound',    re: /https?:\/\/(?:www\.)?(?:wellfound|angel)\.co\/(?:company|u)\/([a-zA-Z0-9_\-]+)/i },
    // ── Regional / CIS / Asia ────────────────────────────
    { platform: 'VKontakte',    re: /https?:\/\/(?:www\.)?vk\.com\/([a-zA-Z0-9_.\-]{2,})/i },
    { platform: 'Odnoklassniki',re: /https?:\/\/(?:www\.)?ok\.ru\/(?:group\/|profile\/)?([a-zA-Z0-9_\-]+)/i },
    { platform: 'Xing',         re: /https?:\/\/(?:www\.)?xing\.com\/(?:companies|profile)\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Weibo',        re: /https?:\/\/(?:www\.)?weibo\.com\/(?:u\/)?([a-zA-Z0-9_\-]+)/i },
    { platform: 'Douyin',       re: /https?:\/\/(?:www\.)?douyin\.com\/user\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Bilibili',     re: /https?:\/\/(?:www\.)?bilibili\.com\/(?:video\/|space\/)([a-zA-Z0-9_\-]+)/i },
    { platform: 'KakaoTalk',    re: /https?:\/\/(?:pf\.)?kakao\.com\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Naver',        re: /https?:\/\/(?:blog|cafe|post)\.naver\.com\/([a-zA-Z0-9_\-]+)/i },
    // ── Podcast ──────────────────────────────────────────
    { platform: 'Apple Podcast',re: /https?:\/\/podcasts\.apple\.com\/(?:[a-z]{2}\/)?podcast\/[^\/]+\/id(\d+)/i },
    { platform: 'Google Podcast',re: /https?:\/\/podcasts\.google\.com\/feed\/([a-zA-Z0-9_=+\/\-]+)/i },
  ];

  function extractSocialLinksFromHtml(html) {
    const results = [];
    const seen    = new Set();
    for (const { platform, re } of SOCIAL_DEFS) {
      const m = html.match(re);
      if (m && !seen.has(platform)) {
        seen.add(platform);
        const url = m[0].replace(/['"<>\s\\].*$/, '').replace(/\/$/, '');
        results.push({ platform, url });
      }
    }
    return results;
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
      for (const { platform, re } of SOCIAL_DEFS) {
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
    // Primary: obfuscated class selector
    const byClass = Array.from(feed.querySelectorAll('div.Nv2PK')).find(card => {
      const a = card.querySelector('a[href*="/maps/place/"]') || card.querySelector('a.hfpxzc');
      return a && a.href === href;
    });
    if (byClass) return byClass;
    // Fallback: find the link directly and walk up
    const link = Array.from(feed.querySelectorAll('a[href*="/maps/place/"]')).find(a => a.href === href);
    return link ? _getCardContainer(link, feed) : null;
  }

  function _cleanGoogleUrl(url) {
    if (!url) return '';
    if (url.includes('google.com/url') || url.includes('/url?')) {
      const m = url.match(/[?&](?:q|url)=([^&]+)/);
      if (m) return decodeURIComponent(m[1]);
    }
    try { return decodeURIComponent(url); } catch (_) { return url; }
  }

  function _isGoogleUrl(url) {
    return /google\.|goo\.gl|maps\.app/i.test(url);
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
    // ── Scroll to load all results ────────────────────────
    let prevCount = 0, stable = 0;
    const scrollStart = Date.now();
    const MAX_SCROLL_MS = 90_000; // hard cap — never scroll more than 90 s
    while (stable < 5 && !_aborted && (Date.now() - scrollStart) < MAX_SCROLL_MS) {
      // Count unique place links — works regardless of DOM class changes
      const links = feed.querySelectorAll('a[href*="/maps/place/"]');
      const count = new Set(Array.from(links).map(a => a.href)).size;
      if (count === prevCount) { stable++; } else { stable = 0; prevCount = count; }
      post({ type: 'GMAPS_PROGRESS', phase: 'scrolling', count });
      if (document.querySelector('.HlvSq, .lXJj5c, .PbZDve')) break;
      feed.scrollTop = feed.scrollHeight;
      await sleep(500);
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

  function parsePlaceHtml(html, previewName) {
    const d = { name: previewName, phone: '', website: '', email: '', address: '', socialLinks: [] };

    // ── JSON-LD ───────────────────────────────────────────
    const ldRe = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
    let m;
    while ((m = ldRe.exec(html)) !== null) {
      try {
        const obj   = JSON.parse(m[1]);
        const items = Array.isArray(obj) ? obj : [obj];
        for (const it of items) {
          if (!d.name    && it.name)                                                           d.name    = it.name;
          if (!d.phone   && it.telephone)                                      d.phone   = _cleanPhone(it.telephone);
          if (!d.website && it.url && !_isGoogleUrl(it.url))                                  d.website = it.url;
          if (!d.website && Array.isArray(it.sameAs)) {
            const ext = it.sameAs.find(u => !_isGoogleUrl(u));
            if (ext) d.website = ext;
          }
          if (!d.address && it.address) {
            if (typeof it.address === 'string') {
              d.address = it.address.trim();
            } else if (typeof it.address === 'object') {
              const parts = [
                it.address.streetAddress,
                it.address.addressLocality,
                it.address.addressRegion,
                it.address.postalCode,
                it.address.addressCountry,
              ].filter(x => typeof x === 'string' && x.trim()).map(x => x.trim());
              if (parts.length) d.address = parts.join(', ');
            }
          }
        }
      } catch (_) {}
      if (d.phone && d.website && d.address) break;
    }

    // ── Phone patterns (ordered: most specific → most generic) ──
    if (!d.phone) {
      const phonePats = [
        // HTML attribute — tel: href (most reliable)
        /href="tel:([^"]+)"/,
        /href='tel:([^']+)'/,
        // JS / JSON string tel: values
        /["']tel:(\+?[\d\s\-(). ]{6,20})["']/,
        // Schema.org JSON-LD / JSON props
        /"telephone"\s*:\s*"([^"]{6,25})"/,
        /"phone"\s*:\s*"([^"]{6,25})"/,
        /"phoneNumber"\s*:\s*"([^"]{6,25})"/,
        /"phoneNumbers?"\s*:\s*\["([^"]{6,25})"\]/,
        /"contactPoint"[\s\S]{0,200}"telephone"\s*:\s*"([^"]{6,25})"/,
        // Maps data-item-id (both attribute orders)
        /data-item-id="phone:[^"]*"[^>]*aria-label="([^"]+)"/,
        /aria-label="([^"]+)"[^>]*data-item-id="phone:[^"]*"/,
        /data-item-id="phone:(\+?[\d\s\-(). ]{6,20})"/,
        // Maps embedded JS arrays
        /\["(?:phone|phoneNumber|telephone|fax)",\s*"(\+?[\d\s\-(). ]{6,20})"\]/,
        // Unicode escape sequences (Maps sometimes encodes phone digits)
        /\\u0040phone[^"]{0,30}"([^"]{6,25})"/,
        // aria-label="Phone: ..." pattern
        /aria-label="(?:Phone|Tel|Telefon|Téléphone|Telefono|Telefoane|Fax):\s*([^"]{6,25})"/i,
        // Micro-data / RDFa
        /itemprop="telephone"[^>]*>([^<]{6,25})</,
        /content="(\+?[\d\s\-(). ]{6,20})"[^>]*itemprop="telephone"/,
        // Open Graph / meta tags
        /<meta[^>]*property="og:phone_number"[^>]*content="([^"]{6,20})"/i,
        /<meta[^>]*name="(?:phone|telephone)"[^>]*content="([^"]{6,20})"/i,
        // Fallback: any tel: appearing in script/data blobs
        /tel:(\+?[\d]{6,15})/,
      ];
      for (const re of phonePats) {
        const pm = html.match(re);
        if (pm && pm[1]) {
          const cleaned = _cleanPhone(pm[1].replace(/^(?:Phone|Tel|Fax):\s*/i, ''));
          if (cleaned) { d.phone = cleaned; break; }
        }
      }
    }

    // ── Website patterns ──────────────────────────────────
    if (!d.website) {
      const websitePats = [
        // Maps data-item-id="authority" (both attribute orders)
        /data-item-id="authority"[^>]*href="([^"]+)"/,
        /href="([^"]+)"[^>]*data-item-id="authority"/,
        // aria-label website
        /aria-label="[^"]*[Ww]eb[Ss]ite[^"]*"[^>]*href="([^"]+)"/,
        /href="([^"]+)"[^>]*aria-label="[^"]*[Ww]eb[Ss]ite[^"]*"/,
        // JSON / Schema.org props
        /"website"\s*:\s*"([^"]+)"/,
        /"url"\s*:\s*"(https?:\/\/[^"]{4,})"/,
        /"primaryUrl"\s*:\s*"([^"]+)"/,
        /"officialUrl"\s*:\s*"([^"]+)"/,
        /"siteUrl"\s*:\s*"([^"]+)"/,
        /"homepageUrl"\s*:\s*"([^"]+)"/,
        // Open Graph
        /<meta[^>]*property="og:url"[^>]*content="([^"]+)"/i,
        // Google /url? redirect wrapper
        /href="(https?:\/\/(?:www\.)?google\.com\/url\?[^"]*(?:q|url)=([^&"]+)[^"]*)"/,
        // Micro-data
        /itemprop="url"[^>]*(?:href|content)="([^"]+)"/,
      ];
      for (const re of websitePats) {
        const wm = html.match(re);
        if (wm) {
          const raw = wm[2] || wm[1];
          const url = _cleanGoogleUrl(raw);
          if (url && !_isGoogleUrl(url) && url.startsWith('http')) {
            d.website = url; break;
          }
        }
      }
    }

    // ── Name fallbacks ────────────────────────────────────
    if (!d.name) {
      const namePats = [
        /<h1[^>]*class="[^"]*DUwDvf[^"]*"[^>]*>([^<]+)<\/h1>/,
        /<h1[^>]*>([^<]{3,80})<\/h1>/,
        /"name"\s*:\s*"([^"]{3,80})"/,
      ];
      for (const re of namePats) {
        const nm = html.match(re);
        if (nm && nm[1].trim()) { d.name = nm[1].trim(); break; }
      }
    }

    // ── Email ────────────────────────────────────────────
    if (!d.email) {
      const emailPats = [
        /href="mailto:([^"?]+)"/,
        /href='mailto:([^'?]+)'/,
        /"email"\s*:\s*"([^"]+@[^"]+)"/,
        /"contactEmail"\s*:\s*"([^"]+@[^"]+)"/,
        /itemprop="email"[^>]*content="([^"]+@[^"]+)"/,
        /itemprop="email"[^>]*>([^<]+@[^<]+)</,
        /<meta[^>]*name="email"[^>]*content="([^"]+@[^"]+)"/i,
        // Encoded as HTML entity obfuscation
        /&#(?:109|77);&#(?:97|65);&#(?:105|73);&#(?:108|76);&#(?:116|84);&#(?:111|79);&#58;([^&<"']{6,80})/,
      ];
      for (const re of emailPats) {
        const em = html.match(re);
        if (em && em[1]) {
          const e = _extractEmail(_decodeHtmlEntities(em[1]));
          if (e) { d.email = e; break; }
        }
      }
    }

    // ── Phone from URL params (fallback) ──────────────────
    if (!d.phone && d.website) {
      const p = _phoneFromUrl(d.website);
      if (p) d.phone = p;
    }

    // ── Phone from data-* attributes in HTML ─────────────
    if (!d.phone) {
      const dataPats = [
        /data-(?:phone|tel|telephone|mobile|gsm|fax)="([^"]{6,25})"/i,
        /data-(?:phone|tel|telephone|mobile|gsm|fax)='([^']{6,25})'/i,
      ];
      for (const re of dataPats) {
        const dm = html.match(re);
        if (dm && dm[1]) { const p = _cleanPhone(dm[1]); if (p) { d.phone = p; break; } }
      }
    }

    // ── Address ──────────────────────────────────────────
    if (!d.address) {
      const addrPats = [
        /data-item-id="address"[^>]*aria-label="([^"]+)"/,
        /aria-label="([^"]+)"[^>]*data-item-id="address"/,
        /data-item-id="oloc"[^>]*aria-label="([^"]+)"/,
        /aria-label="([^"]+)"[^>]*data-item-id="oloc"/,
        /"address"\s*:\s*"([^"]{5,120})"/,
        /"formattedAddress"\s*:\s*"([^"]{5,120})"/,
        /"fullAddress"\s*:\s*"([^"]{5,120})"/,
        /"streetAddress"\s*:\s*"([^"]{5,120})"/,
        /itemprop="address"[^>]*content="([^"]+)"/,
        /aria-label="(?:Address|Adresă|Adresse|Indirizzo|Dirección):\s*([^"]{5,120})"/i,
      ];
      for (const re of addrPats) {
        const am = html.match(re);
        if (am && am[1]) {
          const addr = _decodeHtmlEntities(am[1]).replace(/^(?:Address|Adresă|Adresse):\s*/i, '').trim();
          if (addr.length >= 5 && addr.length <= 200) { d.address = addr; break; }
        }
      }
    }

    d.socialLinks = extractSocialLinksFromHtml(html);
    return d;
  }

  /**
   * Fetch a Maps place page.
   * Returns { data, httpOk } — data is always populated if httpOk,
   * null + httpOk:false on network error/timeout.
   */
  async function fetchPlace(href, previewName) {
    if (!href) return { data: null, httpOk: false };
    try {
      const ctrl = new AbortController();
      const t    = setTimeout(() => ctrl.abort(), 9000);
      const res  = await fetch(href, { credentials: 'include', signal: ctrl.signal });
      clearTimeout(t);
      if (!res.ok) return { data: null, httpOk: false };
      const html = await res.text();
      return { data: parsePlaceHtml(html, previewName), httpOk: true };
    } catch (_) {
      return { data: null, httpOk: false };
    }
  }

  /**
   * Run parallel fetches for all cards.
   * GUARANTEE: every card gets a GMAPS_RESULT before this function returns.
   * Returns fetched[]: null = still needs click fallback, object = done.
   */
  async function parallelFetch(cardData) {
    const total   = cardData.length;
    const fetched = new Array(total).fill(null);
    const BATCH   = 8;

    for (let i = 0; i < total && !_aborted; i += BATCH) {
      const slice = cardData.slice(i, i + BATCH);
      await Promise.all(slice.map(async (card, j) => {
        const idx = i + j;

        const { data, httpOk } = await fetchPlace(card.href, card.name);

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
    const BUDGET_MS   = 60_000; // hard cap: never spend more than 60 s in click fallback

    for (const i of missingIndices) {
      if (_aborted) break;
      if (Date.now() - budgetStart > BUDGET_MS) break; // time budget exhausted — move on

      const { href, name: previewName } = cardData[i];
      post({ type: 'GMAPS_PROGRESS', phase: 'extracting', current: i + 1, total, name: previewName });

      if (!href) continue;

      // Try to find the card in the feed and click it
      const freshFeed = findFeed() || feed;
      let card = null;
      if (freshFeed) {
        card = findCardByHref(freshFeed, href);
        if (!card) {
          // Scroll to approximate position and retry (no extra sleep — just one shot)
          freshFeed.scrollTop = freshFeed.scrollHeight * (i / Math.max(total - 1, 1));
          card = findCardByHref(freshFeed, href) || freshFeed.querySelectorAll('div.Nv2PK')[i] || null;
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

  async function run() {
    _aborted = false;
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
      const CLICK_CAP = 50;
      if (missing.length > CLICK_CAP) {
        post({ type: 'GMAPS_PROGRESS', phase: 'cap_warning', skipped: missing.length - CLICK_CAP, total });
      }
      await clickFallback(cardData, missing.slice(0, CLICK_CAP), total);
    }

    post({ type: 'GMAPS_DONE', results: [], total });
  }

  // ─────────────────────────────────────────────────────────
  // MESSAGE LISTENER
  // ─────────────────────────────────────────────────────────

  window._leGmapsListener = (msg, _sender, sendResponse) => {
    if (msg.type === 'GMAPS_EXTRACT') {
      run().catch(err => post({ type: 'GMAPS_ERROR', error: 'Error: ' + (err?.message || err) }));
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
