/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — utils/gmaps-parse.js
   Parse Google Maps place-page HTML (JSON-LD + embedded data)
   Shared by gmaps-content.js (injected) and Vitest.
═══════════════════════════════════════════════════════════ */

'use strict';

(function () {
  const PHONE_RE = /(?<!\d)(\+?(?:\d{1,4}[\s\-.])?(?:\(0?\d{1,4}\)[\s\-.]?)?\d{1,4}(?:[\s\-.·•]\d{1,5}){1,5})(?!\d)/;
  const EMAIL_RE = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/;

  function _digitCount(s) { return (s.match(/\d/g) || []).length; }

  function _decodeHtmlEntities(s) {
    if (!s || !s.includes('&')) return s;
    return s
      .replace(/&#(\d+);/g, (_, c) => String.fromCharCode(Number(c)))
      .replace(/&#x([0-9a-f]+);/gi, (_, c) => String.fromCharCode(parseInt(c, 16)))
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
  }

  function _cleanPhone(raw) {
    if (!raw) return '';
    const decoded = _decodeHtmlEntities(String(raw));
    const cleaned = decoded.replace(/[^\d+\s\-().·•\/]/g, '').trim();
    const trimmed = cleaned.replace(/^[^\d+]+/, '').replace(/[^\d)]+$/, '');
    const digits = _digitCount(trimmed);
    return (digits >= 6 && digits <= 15) ? trimmed : '';
  }

  function _extractEmail(text) {
    if (!text) return '';
    const m = _decodeHtmlEntities(text).match(EMAIL_RE);
    return m ? m[0] : '';
  }

  function _phoneFromUrl(url) {
    if (!url) return '';
    try {
      const params = new URL(url).searchParams;
      for (const key of ['phone', 'tel', 'telephone', 'number', 'mobile', 'contact', 'gsm', 'fax']) {
        const v = params.get(key);
        if (v) { const p = _cleanPhone(v); if (p) return p; }
      }
    } catch (_) {}
    const m = url.match(/[?&](?:phone|tel|telephone|mobile|gsm)=([^&]+)/i);
    return m ? _cleanPhone(decodeURIComponent(m[1])) : '';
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

  function parsePlaceHtml(html, previewName) {
    const social = typeof globalThis.SocialPatterns !== 'undefined'
      ? globalThis.SocialPatterns
      : (typeof window !== 'undefined' ? window.SocialPatterns : null);

    const d = { name: '', phone: '', website: '', email: '', address: '', socialLinks: [] };

    const ldRe = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
    let m;
    while ((m = ldRe.exec(html)) !== null) {
      try {
        const obj = JSON.parse(m[1]);
        const items = Array.isArray(obj) ? obj : [obj];
        for (const it of items) {
          if (!d.name && it.name) d.name = it.name;
          if (!d.phone && it.telephone) d.phone = _cleanPhone(it.telephone);
          if (!d.website && it.url && !_isGoogleUrl(it.url)) d.website = it.url;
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

    if (!d.phone) {
      const phonePats = [
        /href="tel:([^"]+)"/,
        /href='tel:([^']+)'/,
        /["']tel:(\+?[\d\s\-(). ]{6,20})["']/,
        /"telephone"\s*:\s*"([^"]{6,25})"/,
        /"phone"\s*:\s*"([^"]{6,25})"/,
        /"phoneNumber"\s*:\s*"([^"]{6,25})"/,
        /"phoneNumbers?"\s*:\s*\["([^"]{6,25})"\]/,
        /"contactPoint"[\s\S]{0,200}"telephone"\s*:\s*"([^"]{6,25})"/,
        /data-item-id="phone:[^"]*"[^>]*aria-label="([^"]+)"/,
        /aria-label="([^"]+)"[^>]*data-item-id="phone:[^"]*"/,
        /data-item-id="phone:(\+?[\d\s\-(). ]{6,20})"/,
        /\["(?:phone|phoneNumber|telephone|fax)",\s*"(\+?[\d\s\-(). ]{6,20})"\]/,
        /\\u0040phone[^"]{0,30}"([^"]{6,25})"/,
        /aria-label="(?:Phone|Tel|Telefon|Téléphone|Telefono|Telefoane|Fax):\s*([^"]{6,25})"/i,
        /itemprop="telephone"[^>]*>([^<]{6,25})</,
        /content="(\+?[\d\s\-(). ]{6,20})"[^>]*itemprop="telephone"/,
        /<meta[^>]*property="og:phone_number"[^>]*content="([^"]{6,20})"/i,
        /<meta[^>]*name="(?:phone|telephone)"[^>]*content="([^"]{6,20})"/i,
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

    if (!d.website) {
      const websitePats = [
        /data-item-id="authority"[^>]*href="([^"]+)"/,
        /href="([^"]+)"[^>]*data-item-id="authority"/,
        /aria-label="[^"]*[Ww]eb[Ss]ite[^"]*"[^>]*href="([^"]+)"/,
        /href="([^"]+)"[^>]*aria-label="[^"]*[Ww]eb[Ss]ite[^"]*"/,
        /"website"\s*:\s*"([^"]+)"/,
        /"url"\s*:\s*"(https?:\/\/[^"]{4,})"/,
        /"primaryUrl"\s*:\s*"([^"]+)"/,
        /"officialUrl"\s*:\s*"([^"]+)"/,
        /"siteUrl"\s*:\s*"([^"]+)"/,
        /"homepageUrl"\s*:\s*"([^"]+)"/,
        /<meta[^>]*property="og:url"[^>]*content="([^"]+)"/i,
        /href="(https?:\/\/(?:www\.)?google\.com\/url\?[^"]*(?:q|url)=([^&"]+)[^"]*)"/,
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

    if (!d.email) {
      const emailPats = [
        /href="mailto:([^"?]+)"/,
        /href='mailto:([^'?]+)'/,
        /"email"\s*:\s*"([^"]+@[^"]+)"/,
        /"contactEmail"\s*:\s*"([^"]+@[^"]+)"/,
        /itemprop="email"[^>]*content="([^"]+@[^"]+)"/,
        /itemprop="email"[^>]*>([^<]+@[^<]+)</,
        /<meta[^>]*name="email"[^>]*content="([^"]+@[^"]+)"/i,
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

    if (!d.phone && d.website) {
      const p = _phoneFromUrl(d.website);
      if (p) d.phone = p;
    }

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

    d.socialLinks = social?.extractSocialLinksFromHtml
      ? social.extractSocialLinksFromHtml(html)
      : [];

    if (!d.name) d.name = previewName || '';
    return d;
  }

  const api = Object.freeze({
    parsePlaceHtml,
    _cleanPhone,
    _cleanGoogleUrl,
    _isGoogleUrl,
    _decodeHtmlEntities,
    _extractEmail,
    _phoneFromUrl,
  });

  if (typeof globalThis !== 'undefined') {
    globalThis.GmapsParse = api;
  }
  if (typeof window !== 'undefined') {
    window.GmapsParse = api;
  }
})();
