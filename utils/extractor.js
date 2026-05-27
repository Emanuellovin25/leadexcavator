/**
 * Lead Excavator — Extraction Engine
 * /utils/extractor.js
 *
 * Covers every known method of email / phone presence on a website.
 * Normalises phones to E.164. Tags emails by type. Deduplicates.
 * Handles bulk CSV mode with rate-limiting, user-agent rotation,
 * 403/429 detection, resume-on-crash, and domain blacklisting.
 */

'use strict';

// ─────────────────────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────────────────────

const DEFAULT_BLACKLIST_DOMAINS = [
  'noreply', 'donotreply', 'no-reply', 'do-not-reply',
  'privacy', 'gdpr', 'cookie', 'cookies',
  'abuse', 'spam', 'mailer-daemon', 'bounce', 'bounces',
  'postmaster', 'webmaster', 'hostmaster',
  'example.com', 'test.com', 'mailinator.com', 'tempmail.com',
  'guerrillamail.com', 'throwam.com', 'sharklasers.com',
  'domain.com', 'yourdomain.com', 'your-domain.com', 'mydomain.com',
  'website.com', 'company.com', 'email.com', 'siteurl.com',
  'doe.com', 'sample.com', 'placeholder.com', 'fake.com', 'nomail.com'
];

// Footer-link keywords that hint at relevant pages (DOM discovery only)
const RELEVANT_LINK_KEYWORDS = [
  'contact', 'about', 'team', 'reach', 'touch', 'connect',
  'despre', 'echipa', 'staff', 'people', 'hello',
  'location', 'office', 'find', 'directions', 'clinic',
  'practice', 'doctor', 'book', 'appointment', 'schedule',
];

// Max 5 fallback paths probed when not already known via sitemap/nav/relevantPages
const FALLBACK_PROBE_PATHS = [
  { path: '/contact',     keywords: ['contact', 'reach', 'touch', 'get-in-touch'] },
  { path: '/contact-us',  keywords: ['contact', 'reach', 'touch', 'get-in-touch'] },
  { path: '/about',       keywords: ['about'] },
  { path: '/team',        keywords: ['team', 'staff', 'people'] },
  { path: '/locations',   keywords: ['location', 'office', 'find', 'direction'] },
];

// NOTE: User-Agent rotation was previously attempted here, but the `User-Agent`
// header is forbidden by the Fetch spec in browsers — Chrome silently drops it.
// The array and getRandomUserAgent() have been removed to avoid dead code.

// Core email regex (used everywhere)
// Lookahead (?=[^a-zA-Z]|$) prevents matching "info@domain.comlong" — TLD must end at a
// non-letter or end-of-string (space, digit, quote, tag, etc.).
const EMAIL_RE = /[a-zA-Z0-9._%+\-]{1,64}@[a-zA-Z0-9.\-]{1,255}\.[a-zA-Z]{2,18}(?=[^a-zA-Z]|$)/g;

// Bulk progress storage key
const BULK_PROGRESS_KEY = 'le_bulk_progress';

// Maps ISO-3166 country codes → E.164 calling-code prefix.
// Used to canonicalise local numbers for deduplication when page locale is detected.
const LOCALE_CC_MAP = {
  fr: '+33', de: '+49', gb: '+44', it: '+39', es: '+34',
  nl: '+31', be: '+32', ch: '+41', at: '+43', pl: '+48',
  pt: '+351', se: '+46', no: '+47', dk: '+45', fi: '+358',
  hu: '+36', cz: '+420', sk: '+421', bg: '+359', gr: '+30',
  hr: '+385', rs: '+381', ua: '+380', tr: '+90',
  au: '+61', nz: '+64', in: '+91', jp: '+81',
  br: '+55', mx: '+52', za: '+27',
};

// Valid 2-char TLDs (ISO 3166-1 ccTLDs) — rejects fabricated 2-letter TLDs like ".we"
const VALID_CC_TLDS = new Set('ac ad ae af ag ai al am ao aq ar as at au aw ax az ba bb bd be bf bg bh bi bj bm bn bo bq br bs bt bw by bz ca cc cd cf cg ch ci ck cl cm cn co cr cu cv cw cx cy cz de dj dk dm do dz ec ee eg er es et eu fi fj fk fm fo fr ga gb gd ge gf gg gh gi gl gm gn gp gq gr gs gt gu gw gy hk hm hn hr ht hu id ie il im in io iq ir is it je jm jo jp ke kg kh ki km kn kp kr kw ky kz la lb lc li lk lr ls lt lu lv ly ma mc md me mf mg mh mk ml mm mn mo mp mq mr ms mt mu mv mw mx my mz na nc ne nf ng ni nl no np nr nu nz om pa pe pf pg ph pk pl pm pn pr ps pt pw py qa re ro rs ru rw sa sb sc sd se sg sh si sj sk sl sm sn so sr ss st su sv sx sy sz tc td tf tg th tj tk tl tm tn to tr tt tv tw tz ua ug uk us uy uz va vc ve vg vi vn vu wf ws ye yt za zm zw'.split(' '));

/** ccTLDs that are not usable as libphonenumber default countries. */
const NON_PHONE_CCTLD = new Set(['eu', 'su', 'aq']);

/** ccTLD → ISO-3166 when they differ (libphonenumber expects GB, not UK). */
const CCTLD_COUNTRY_OVERRIDE = { uk: 'gb' };

// Valid gTLDs with 4+ characters — rejects fabricated long TLDs like ".vanessa"
const VALID_LONG_TLDS = new Set('info name mobi asia jobs aero coop post club site shop blog tech link life live work news plus page host zone vote wiki chat city fail fish fund gift gold golf guru help land land love menu navy pics pink show surf taxi team tips town toys tube wine yoga beer best buzz camp care cars casa cash cool deal farm film game haus immo limo loan luxe meet moda open play prod rent rich sale rest date wang email world today media group space store cloud dance earth games glass green guide house legal money movie ninja parts party photo pizza place press rocks salon shoes solar sport style tools tours trade video watch works build cheap click coach codes deals dream drive event faith gives homes horse hotel lease loans poker promo rehab rodeo rugby tokyo vegas online studio design agency expert center global church social market health dental casino coffee degree direct doctor energy estate family garden gratis insure lawyer london luxury museum nature photos repair report review school search soccer stream supply tattoo tennis travel vision voyage webcam dating kaufen academy auction bargain capital careers catering charity cleaning clothing college community company computer condos consulting contractors cooking country coupons cruises delivery democrat dentist diamonds digital directory discount domains download education engineer engineering enterprises equipment exchange express fashion finance financial fishing fitness flights florist flowers football forsale foundation furniture gallery graphics guitars healthcare heating holdings holiday hospital hosting industries insurance international investments jewelry kitchen lawyers leather lending limited management marketing memorial monster mortgage network organic partners pharmacy photography pictures plumbing productions properties property protection realestate recipes rentals repairs republican restaurant reviews science security services singles software solutions storage supplies support surgery systems technology theater theatre tickets training university vacations ventures viajes villas watches weather website wedding'.split(' '));


// ─────────────────────────────────────────────────────────────
// LeadExtractor — single-page extraction
// ─────────────────────────────────────────────────────────────

class LeadExtractor {

  /**
   * @param {object} options
   * @param {string[]} options.blacklist      - domains/prefixes to skip
   * @param {string}   options.phoneFormat    - 'international' | 'local'
   * @param {string}   options.sourceUrl      - URL being scanned
   */
  constructor(options = {}) {
    this.blacklist    = options.blacklist   || [...DEFAULT_BLACKLIST_DOMAINS];
    this.phoneFormat  = options.phoneFormat || 'international';
    this.sourceUrl    = options.sourceUrl   || (typeof window !== 'undefined' ? window.location.href : '');

    // Dedup maps – keyed by normalised value
    this._emails = new Map();       // email → contact object
    this._phones = new Map();       // phone canonical key → contact object
    this._faxes = new Map();        // fax canonical key → { phone, kind: 'fax', … }
    this._socialLinks = new Map();  // platform key → { platform, url }

    // Business name extracted from the page
    this._businessName = '';

    // Physical address extracted from Schema.org LocalBusiness markup
    this._address = '';

    // Person context — populated by _scanSchemaOrg, _scanVcard, _scanPersonContext
    this._personsByEmail = new Map(); // email → { name, title }

    // Detected page locale (ISO-3166 country code, lowercase)
    this._countryCode = '';
  }


  // ───────────────────────────────────────────────────────────
  // 1. PLAIN TEXT — TreeWalker over all text nodes
  // Skips script/style/noscript/template/code/pre and hidden elements
  // to avoid extracting false-positive numbers from JS, CSS, trackers, etc.
  // ───────────────────────────────────────────────────────────
  _scanPlainText(root) {
    // Only skip code/script/style tags — NOT hidden/aria-hidden/display:none.
    // Collapsed accordions, mobile menus, hidden tabs all contain real contact data.
    const EXCLUDED_TAGS = new Set(['script', 'style', 'noscript', 'template', 'code', 'pre']);

    // IMPORTANT: use root.ownerDocument (not the global `document`) so this works
    // correctly on DOMParser-created documents fetched in the background.
    const ownerDoc = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (!ownerDoc) return;

    try {
      const walker = ownerDoc.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      let node;
      while ((node = walker.nextNode())) {
        let el = node.parentElement;
        let skip = false;
        while (el && el !== root) {
          if (EXCLUDED_TAGS.has(el.tagName.toLowerCase())) { skip = true; break; }
          el = el.parentElement;
        }
        if (skip) continue;
        const t = node.textContent;
        this._ingestText(t, 'text');
      }
    } catch (_) {
      // Fallback: if TreeWalker fails (e.g. detached document edge case),
      // extract text from innerHTML directly via regex — slower but reliable.
      try {
        const clone = root.cloneNode(true);
        clone.querySelectorAll('script, style, noscript, template, code, pre').forEach(el => el.remove());
        this._ingestText(clone.textContent || '', 'text-fallback');
      } catch (_2) {}
    }
  }


  // ───────────────────────────────────────────────────────────
  // 2. MAILTO LINKS — <a href="mailto:…">
  // ───────────────────────────────────────────────────────────
  _scanMailtoLinks(doc) {
    doc.querySelectorAll('a[href^="mailto:"], a[href^="MAILTO:"]').forEach(el => {
      const raw = el.getAttribute('href').replace(/^mailto:/i, '').split('?')[0].trim();
      if (raw) this._addEmail(raw, 'mailto');
    });
  }


  // ───────────────────────────────────────────────────────────
  // 2b. FORMS — mailto: action + hidden name="email"
  // ───────────────────────────────────────────────────────────
  _scanForms(doc) {
    try {
      doc.querySelectorAll('form[action]').forEach(form => {
        const action = (form.getAttribute('action') || '').trim();
        if (!/^mailto:/i.test(action)) return;
        const raw = action.replace(/^mailto:/i, '').split('?')[0].split('#')[0].trim();
        if (raw) this._addEmail(raw, 'form-mailto');
      });
      doc.querySelectorAll('input[type="hidden"][name="email"], input[type="hidden"][name="Email"]').forEach(inp => {
        const val = (inp.getAttribute('value') || '').trim();
        if (val && val.includes('@')) this._addEmail(val, 'form-hidden-email');
      });
    } catch (_) {}
  }


  // ───────────────────────────────────────────────────────────
  // 3 + 4. OBFUSCATED TEXT (spaces / words)
  //   "ion @ company . ro"  →  plain regex with whitespace stripped
  //   "ion [at] company [dot] ro"  →  decode then regex
  // ───────────────────────────────────────────────────────────
  /**
   * Decode HTML entity obfuscation (&#64; → @, &#46; → ., hex variants, &commat;).
   * Used before email/phone regex so entity-encoded contacts are found in scripts,
   * attributes, and stripped HTML — not only in DOM text nodes (already decoded).
   */
  static decodeHtmlEntities(s) {
    if (!s || typeof s !== 'string' || !s.includes('&')) return s;
    return s
      .replace(/&#(\d+);/g, (_, c) => String.fromCharCode(Number(c)))
      .replace(/&#x([0-9a-f]+);/gi, (_, c) => String.fromCharCode(parseInt(c, 16)))
      .replace(/&nbsp;/gi, ' ')
      .replace(/&commat;/gi, '@')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&apos;/gi, '\'');
  }

  /** Zero-width / bidi marks that break regex and hide obfuscated emails. */
  static ZERO_WIDTH_RE =
    /[\u200B-\u200D\u2060\uFEFF\u00AD\u034F\u061C\u180E\u202A-\u202E\u2061-\u2064\u2066-\u2069]/g;

  static stripZeroWidthChars(s) {
    if (!s || typeof s !== 'string') return s;
    return s.replace(LeadExtractor.ZERO_WIDTH_RE, '');
  }

  /** Cyrillic/Greek/fullwidth lookalikes → ASCII (email local part obfuscation). */
  static _EMAIL_HOMOGLYPH_MAP = {
    '\u0430': 'a', '\u0410': 'a', '\u03B1': 'a',
    '\u0435': 'e', '\u0415': 'e', '\u03B5': 'e',
    '\u043E': 'o', '\u041E': 'o', '\u03BF': 'o',
    '\u0440': 'p', '\u0420': 'p',
    '\u0441': 'c', '\u0421': 'c',
    '\u0445': 'x', '\u0425': 'x',
    '\u0443': 'y', '\u0423': 'y',
    '\u0456': 'i', '\u0406': 'i',
    '\u0458': 'j',
    '\u0455': 's', '\u0405': 's',
    '\u0432': 'b', '\u0412': 'b',
    '\u043D': 'h', '\u041D': 'h',
    '\u043A': 'k', '\u041A': 'k',
    '\u043C': 'm', '\u041C': 'm',
    '\u0442': 't', '\u0422': 't',
    '\uFF20': '@', '\uFF0E': '.',
  };

  static _EMAIL_HOMOGLYPH_RE = /[\u0400-\u045F\u0370-\u03FF\uFF20\uFF0E]/;

  static normalizeHomoglyphText(s) {
    if (!s || typeof s !== 'string' || !LeadExtractor._EMAIL_HOMOGLYPH_RE.test(s)) return s;
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      const mapped = LeadExtractor._EMAIL_HOMOGLYPH_MAP[ch];
      if (mapped) {
        out += mapped;
        continue;
      }
      const code = ch.charCodeAt(0);
      if (code >= 0xff01 && code <= 0xff5e) {
        out += String.fromCharCode(code - 0xfee0);
        continue;
      }
      out += ch;
    }
    return out;
  }

  /** Strip zero-width chars and normalize homoglyphs on the local part only. */
  static normalizeEmailLocalPart(local) {
    if (!local) return local;
    return LeadExtractor.normalizeHomoglyphText(LeadExtractor.stripZeroWidthChars(local));
  }

  /** True when a domain label is ASCII punycode (xn--…). */
  static isPunycodeLabel(label) {
    return typeof label === 'string' && /^xn--[a-z0-9-]{4,}$/i.test(label);
  }

  /**
   * Normalize IDN/Unicode domain labels to ASCII punycode via URL.hostname.
   * Already-ASCII domains (including xn--) are lowercased and returned as-is.
   */
  static normalizeEmailDomain(domain) {
    if (!domain || typeof domain !== 'string') return '';
    let d = domain.trim().toLowerCase().replace(/\.+$/, '');
    if (!d) return '';
    if (/[^\x21-\x7e]/.test(d)) {
      try {
        if (typeof URL !== 'undefined') {
          d = new URL(`http://${d}`).hostname;
        } else {
          return '';
        }
      } catch (_) {
        return '';
      }
    }
    return d;
  }

  /** Normalize local + domain for validation and storage (IDN → punycode domain). */
  static normalizeEmailAddress(email) {
    if (!email || typeof email !== 'string') return '';
    const i = email.lastIndexOf('@');
    if (i < 1) return '';
    const local = LeadExtractor.normalizeEmailLocalPart(email.slice(0, i).toLowerCase());
    const domain = LeadExtractor.normalizeEmailDomain(email.slice(i + 1));
    if (!local || !domain) return '';
    return `${local}@${domain}`;
  }

  /** Preferred business inboxes — shown first in scan cards (task 6.35). */
  static EMAIL_PRIORITY_LOCALS = ['info', 'contact', 'office'];

  /**
   * Lower rank = higher priority. Non-priority locals share rank EMAIL_PRIORITY_LOCALS.length.
   * @param {string|{ email?: string }} email
   */
  static emailPriorityRank(email) {
    const addr = (typeof email === 'string' ? email : email?.email || '').toLowerCase();
    const at = addr.indexOf('@');
    if (at < 1) return 999;
    const local = addr.slice(0, at);
    for (let i = 0; i < LeadExtractor.EMAIL_PRIORITY_LOCALS.length; i++) {
      const prefix = LeadExtractor.EMAIL_PRIORITY_LOCALS[i];
      if (
        local === prefix ||
        local.startsWith(prefix + '.') ||
        local.startsWith(prefix + '-') ||
        local.startsWith(prefix + '_')
      ) {
        return i;
      }
    }
    return LeadExtractor.EMAIL_PRIORITY_LOCALS.length;
  }

  /** Sort email contact objects: info → contact → office → others (alphabetical). */
  static sortEmailsByPriority(emails) {
    return [...emails].sort((a, b) => {
      const ra = LeadExtractor.emailPriorityRank(a);
      const rb = LeadExtractor.emailPriorityRank(b);
      if (ra !== rb) return ra - rb;
      const ea = (a.email || '').toLowerCase();
      const eb = (b.email || '').toLowerCase();
      return ea.localeCompare(eb);
    });
  }

  _decodeObfuscatedText(text) {
    if (!text) return text;
    const entities = LeadExtractor.normalizeHomoglyphText(
      LeadExtractor.stripZeroWidthChars(LeadExtractor.decodeHtmlEntities(text))
    );
    return entities
      // [at] / (at) / " at " variants
      .replace(/\[\s*at\s*\]/gi, '@')
      .replace(/\(\s*at\s*\)/gi, '@')
      .replace(/\s+at\s+/gi, '@')
      // [dot] / (dot) / " dot " variants
      .replace(/\[\s*dot\s*\]/gi, '.')
      .replace(/\(\s*dot\s*\)/gi, '.')
      .replace(/\s+dot\s+/gi, '.')
      // [ @ ] or ( @ )
      .replace(/\[\s*@\s*\]/g, '@')
      .replace(/\(\s*@\s*\)/g, '@')
      // Remove spaces around @ and .  e.g. "ion @ company . ro"
      .replace(/\s*@\s*/g, '@')
      .replace(/(\w)\s+\.\s+(\w)/g, '$1.$2');
  }

  _scanObfuscated(text, source) {
    if (!text) return;
    const decoded = this._decodeObfuscatedText(text);
    if (decoded !== text) {
      const matches = decoded.match(EMAIL_RE) || [];
      matches.forEach(e => this._addEmail(e, source || 'obfuscated'));
    }
  }


  // ───────────────────────────────────────────────────────────
  // 5. HTML ATTRIBUTES — data-email, data-contact, aria-label, etc.
  // ───────────────────────────────────────────────────────────
  _scanAttributes(doc) {
    // Microdata structured phone — highest confidence signal
    doc.querySelectorAll('[itemprop="telephone"]').forEach(el => {
      const val = (el.getAttribute('content') || el.textContent || '').trim();
      if (val) this._addPhone(val, 'itemprop');
    });

    // data-phone / data-tel / data-telephone / data-phone-number HTML attributes
    doc.querySelectorAll('[data-phone], [data-tel], [data-telephone], [data-phone-number], [data-phonenumber]').forEach(el => {
      const val = (
        el.getAttribute('data-phone') ||
        el.getAttribute('data-tel') ||
        el.getAttribute('data-telephone') ||
        el.getAttribute('data-phone-number') ||
        el.getAttribute('data-phonenumber') || ''
      ).trim();
      if (val) this._addPhone(val, 'data-phone');
    });

    doc.querySelectorAll('[itemprop="faxNumber"]').forEach(el => {
      const val = (el.getAttribute('content') || el.textContent || '').trim();
      if (val) this._addFax(val, 'itemprop');
    });

    doc.querySelectorAll('[data-fax], [data-fax-number]').forEach(el => {
      const val = (el.getAttribute('data-fax') || el.getAttribute('data-fax-number') || '').trim();
      if (val) this._addFax(val, 'data-phone');
    });
    // Attributes processed as plain text (email + phone extraction)
    const TEXT_ATTR_LIST = [
      'data-email', 'data-mail', 'data-contact', 'data-address',
      'data-mailto',
      'aria-label', 'title', 'alt', 'placeholder', 'value',
      'data-content', 'data-value', 'data-info'
    ];
    // Cloudflare-encoded attributes — handled by _scanCloudflare, NOT via
    // _ingestText (the raw hex value must never be scanned as text because
    // it produces massive amounts of garbage phone numbers and fake emails).
    const CF_ATTR_LIST = ['data-cfemail', 'data-encoded-email'];

    doc.querySelectorAll('*').forEach(el => {
      // Plain-text attributes
      TEXT_ATTR_LIST.forEach(attr => {
        const val = el.getAttribute(attr);
        if (val) {
          this._ingestText(val, 'html-attribute');
          this._scanObfuscated(val, 'html-attribute');
        }
      });

      // Cloudflare encoded attributes — decode only, no text scan
      CF_ATTR_LIST.forEach(attr => {
        const val = el.getAttribute(attr);
        if (val) {
          const decoded = this._decodeCfEmail(val);
          if (decoded) this._addEmail(decoded, 'cloudflare');
        }
      });

      // tel:/callto:/sms:/facetime: — supports ;ext= (RFC 3966) and trailing x123 / ext. markers
      const href = el.getAttribute('href');
      const dialFromHref = href ? LeadExtractor._phoneDialFromHref(href) : null;
      if (dialFromHref) {
        this._addPhone(dialFromHref, 'tel-href');
      }

      // WhatsApp click-to-chat links — extract the actual phone number
      if (href && /wa\.me|api\.whatsapp\.com\/send|whatsapp\.com\/send/i.test(href)) {
        const waM = href.match(/wa\.me\/(\+?[\d]{6,15})/) ||
                    href.match(/[?&]phone=(\+?[\d]{6,15})/);
        if (waM) { const wn = this._normalizePhone(waM[1]); if (wn) this._addPhone(wn, 'whatsapp'); }
      }

      // Scan ALL data-* attributes generically
      for (const attr of el.attributes) {
        if (attr.name.startsWith('data-') && !TEXT_ATTR_LIST.includes(attr.name) && !CF_ATTR_LIST.includes(attr.name)) {
          const v = attr.value;
          if (!v) continue;
          if (v.includes('@')) this._ingestText(v, 'data-attribute');
          // Also scan phone-hinting data attributes
          const n = attr.name.toLowerCase();
          if (n.includes('phone') || n.includes('tel') || n.includes('mobile') || n.includes('call') || n.includes('whatsapp')) {
            this._addPhone(v, 'data-phone');
          }
        }
      }
    });
  }


  // ───────────────────────────────────────────────────────────
  // 5c. META TAG PHONES — contact:phone_number, og:telephone, etc.
  // ───────────────────────────────────────────────────────────
  static PHONE_META_KEYS = new Set([
    'contact:phone_number',
    'og:phone_number',
    'og:telephone',
    'telephone',
    'business:contact_data:phone_number',
  ]);

  /** Confidence scores for phone extraction sources (higher = more trustworthy). */
  static PHONE_SOURCE_SCORES = {
    'schema-org':        100,
    'tel-href':           95,
    'itemprop':           90,
    'meta':               85,
    'data-phone':         85,
    'vcard':              80,
    'json-data':          80,
    'fragmented-dom':     75,
    'raw-html-itemprop':  75,
    'whatsapp':           70,
    'javascript-e164':    70,
    'raw-html-tel':       65,
    'structured-section': 60,
    'page-section':       55,
    'pdf':                50,
    'merged':             50,
    'image-ocr':          45,
    'text':               40,
    'text-fallback':      40,
    'html-attribute':     35,
    'svg':                35,
    'html-comment':       30,
    'stripped-html':      30,
    'javascript':         25,
    'raw-html-json':      20,
    'css-obfuscated':     15,
  };

  /** Sources below this score get extra false-positive filtering. */
  static PHONE_LOW_CONFIDENCE_THRESHOLD = 50;

  static phoneSourceScore(source) {
    return LeadExtractor.PHONE_SOURCE_SCORES[source] ?? 35;
  }

  /**
   * Reject digit sequences from JS/CSS/raw HTML that look like timestamps,
   * CSS dimensions, semver, or other non-phone literals.
   */
  static looksLikePhoneFalsePositive(raw, source) {
    const score = LeadExtractor.phoneSourceScore(source);
    if (score >= LeadExtractor.PHONE_LOW_CONFIDENCE_THRESHOLD) return false;

    const s = String(raw || '').trim();
    if (!s) return true;
    const digits = s.replace(/\D/g, '');

    if (/px|em|rem|vh|vw|%|rgba?\(|hsl\(|#[0-9a-f]{3,8}\b|translate\s*\(|matrix\s*\(/i.test(s)) {
      return true;
    }

    if (/^\d{10,13}$/.test(digits) && !/[+\-().\s]/.test(s)) {
      const n = Number(digits);
      if (n >= 946684800 && n <= 4102444800) return true;
      if (n >= 946684800000 && n <= 4102444800000) return true;
    }

    if (/^(javascript|raw-html-json|css-obfuscated|html-attribute|stripped-html)/.test(source)) {
      if (/\b(function|return|const|var|let|=>|undefined|null|Math\.|Date\.now)\b/.test(s)) {
        return true;
      }
      if (/^\d+\.\d+\.\d+(?:\.\d+)?/.test(s)) return true;
      if (/^[0-9a-f]{10,}$/i.test(digits) && !/[+\-().\s]/.test(s)) return true;
    }

    if (digits.length >= 10 && !/[+\-().\s]/.test(s) && score <= 30) return true;

    return false;
  }

  _scanMetaPhoneTags(doc) {
    doc.querySelectorAll('meta[name], meta[property]').forEach((meta) => {
      const key = (
        meta.getAttribute('property') ||
        meta.getAttribute('name') ||
        ''
      ).trim().toLowerCase();
      if (!LeadExtractor.PHONE_META_KEYS.has(key)) return;
      const content = (meta.getAttribute('content') || '').trim();
      if (content) this._addPhone(content, 'meta');
    });
  }


  // ───────────────────────────────────────────────────────────
  // 5b. FRAGMENTED DOM PHONES — span-split numbers in phone/tel class containers
  // ───────────────────────────────────────────────────────────
  /** True when element class indicates a phone container (filters hotel/intel false positives on [class*=tel]). */
  static isPhoneContainerElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (LeadExtractor.isFaxContainerElement(el)) return false;
    if (el.classList?.contains('phone')) return true;
    const cls = (el.getAttribute('class') || '').trim();
    if (!cls) return false;
    return cls.split(/\s+/).some((token) => {
      const t = token.toLowerCase();
      if (!t) return false;
      if (t === 'phone' || t.includes('phone') || t.includes('telephone')) return true;
      if (t === 'tel') return true;
      if (/^tel[-_]/.test(t) || /[-_]tel$/.test(t) || /[-_]tel[-_]/.test(t)) return true;
      return false;
    });
  }

  /** True when element class indicates a fax line (not mixed phone containers). */
  static isFaxContainerElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.classList?.contains('fax')) return true;
    const cls = (el.getAttribute('class') || '').trim();
    if (!cls) return false;
    return cls.split(/\s+/).some((token) => {
      const t = token.toLowerCase();
      if (!t) return false;
      if (t === 'fax' || /^fax[-_]/.test(t) || /[-_]fax$/.test(t) || /[-_]fax[-_]/.test(t)) return true;
      return false;
    });
  }

  /** True when the match is immediately preceded by a fax label (e.g. "Fax: +1…"). */
  static _isFaxLabelBefore(text, matchIndex) {
    if (matchIndex <= 0) return false;
    const before = text.slice(Math.max(0, matchIndex - 48), matchIndex);
    return /\bfax\s*[:.\-–—]?\s*$/i.test(before) || /\bfacsimile\s*[:.\-–—]?\s*$/i.test(before);
  }

  /** Join descendant text nodes for numbers split across spans (e.g. (212) + 335 + -1846). */
  static aggregateFragmentedPhoneText(el) {
    if (!el) return '';
    const chunks = [];
    const collect = (node) => {
      if (node.nodeType === 3) {
        chunks.push(node.textContent || '');
      } else if (node.nodeType === 1) {
        const tag = node.tagName.toLowerCase();
        if (tag === 'script' || tag === 'style' || tag === 'noscript') return;
        node.childNodes.forEach(collect);
      }
    };
    collect(el);
    let text = chunks.join('').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    text = text.replace(
      /^(?:phone|tel(?:ephone)?|call(?:\s+us)?(?:\s+at)?|mobile|office|fax)\s*[:.\-–—]?\s*/i,
      '',
    );
    return text.trim();
  }

  _scanFragmentedPhones(doc) {
    const selector = '[class*="phone"], [class*="tel"], .phone';
    let candidates;
    try {
      candidates = [...doc.querySelectorAll(selector)];
    } catch (_) {
      return;
    }

    candidates = candidates.filter((el) => LeadExtractor.isPhoneContainerElement(el));
    const outer = candidates.filter(
      (el) => !candidates.some((other) => other !== el && other.contains(el)),
    );

    outer.forEach((el) => {
      const text = LeadExtractor.aggregateFragmentedPhoneText(el);
      if (text) this._addPhone(text, 'fragmented-dom');
    });
  }

  _scanFragmentedFaxes(doc) {
    const selector = '[class*="fax"], .fax';
    let candidates;
    try {
      candidates = [...doc.querySelectorAll(selector)];
    } catch (_) {
      return;
    }

    candidates = candidates.filter((el) => LeadExtractor.isFaxContainerElement(el));
    const outer = candidates.filter(
      (el) => !candidates.some((other) => other !== el && other.contains(el)),
    );

    outer.forEach((el) => {
      const text = LeadExtractor.aggregateFragmentedPhoneText(el);
      if (text) this._addFax(text);
    });
  }


  // ───────────────────────────────────────────────────────────
  // 5c. FRAGMENTED DOM EMAILS — span-split user + @ + domain
  // ───────────────────────────────────────────────────────────
  /** True when class token is an email container (avoids "female" false positive on [class*=email]). */
  static isEmailContainerToken(token) {
    const t = String(token || '').toLowerCase();
    if (!t) return false;
    if (t === 'email' || t === 'e-mail' || t === 'e_mail' || t === 'emailaddress') return true;
    if (t === 'contact-email' || t === 'footer-email' || t === 'email-address' || t === 'mail-address') {
      return true;
    }
    if (/^email[-_]/.test(t) || /[-_]email$/.test(t) || /[-_]email[-_]/.test(t)) return true;
    return false;
  }

  static isEmailContainerElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if ((el.getAttribute('itemprop') || '').trim().toLowerCase() === 'email') return true;
    if (el.classList?.contains('email')) return true;
    const cls = (el.getAttribute('class') || '').trim();
    if (!cls) return false;
    return cls.split(/\s+/).some((token) => LeadExtractor.isEmailContainerToken(token));
  }

  /** Join descendant text for emails split across spans (e.g. info + @ + acme.com). */
  static aggregateFragmentedEmailText(el) {
    if (!el) return '';
    const chunks = [];
    const collect = (node) => {
      if (node.nodeType === 3) {
        chunks.push(node.textContent || '');
      } else if (node.nodeType === 1) {
        const tag = node.tagName.toLowerCase();
        if (tag === 'script' || tag === 'style' || tag === 'noscript') return;
        node.childNodes.forEach(collect);
      }
    };
    collect(el);
    let text = chunks.join('').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    text = text.replace(
      /^(?:e-?mail|e-mail|mail)\s*[:.\-–—]?\s*/i,
      '',
    );
    return text.trim();
  }

  static EMAIL_SPLIT_INLINE_TAGS = new Set([
    'span', 'em', 'strong', 'b', 'i', 'small', 'font', 'label', 'a',
  ]);

  /** Parent has inline children and an @-only segment (anti-spam split pattern). */
  static isAdjacentEmailSplitParent(el) {
    if (!el || el.nodeType !== 1) return false;
    const kids = [...el.children];
    if (kids.length < 2 || kids.length > 12) return false;
    if (!kids.every((k) => LeadExtractor.EMAIL_SPLIT_INLINE_TAGS.has(k.tagName.toLowerCase()))) {
      return false;
    }
    const parts = kids.map((k) => (k.textContent || '').replace(/\u00a0/g, ' ').trim());
    const hasAtPart = parts.some((t) => {
      const d = LeadExtractor.decodeHtmlEntities(t).trim();
      return d === '@';
    });
    if (!hasAtPart) return false;
    const joined = LeadExtractor.aggregateFragmentedEmailText(el);
    return joined.includes('@');
  }

  _emailFromFragmentedText(text) {
    if (!text || !text.includes('@')) return null;
    const normalized = LeadExtractor.normalizeHomoglyphText(
      LeadExtractor.stripZeroWidthChars(LeadExtractor.decodeHtmlEntities(text)),
    );
    const matches = normalized.match(EMAIL_RE) || [];
    for (const candidate of matches) {
      if (this._isValidEmail(candidate)) return candidate;
    }
    return null;
  }

  _scanFragmentedEmails(doc) {
    const selector = '[class*="email"], .email, [itemprop="email"]';
    let candidates;
    try {
      candidates = [...doc.querySelectorAll(selector)];
    } catch (_) {
      candidates = [];
    }

    candidates = candidates.filter((el) => LeadExtractor.isEmailContainerElement(el));
    const outer = candidates.filter(
      (el) => !candidates.some((other) => other !== el && other.contains(el)),
    );

    const seenParents = new Set();
    outer.forEach((el) => {
      const email = this._emailFromFragmentedText(LeadExtractor.aggregateFragmentedEmailText(el));
      if (email) this._addEmail(email, 'fragmented-dom');
      seenParents.add(el);
    });

    try {
      doc.querySelectorAll('span, em, strong, i, b, font, label').forEach((atEl) => {
        if (atEl.children.length > 0) return;
        const raw = (atEl.textContent || '').replace(/\u00a0/g, ' ').trim();
        const decoded = LeadExtractor.decodeHtmlEntities(raw).trim();
        if (decoded !== '@') return;
        const parent = atEl.parentElement;
        if (!parent || seenParents.has(parent)) return;
        if (!LeadExtractor.isAdjacentEmailSplitParent(parent)) return;
        seenParents.add(parent);
        const email = this._emailFromFragmentedText(LeadExtractor.aggregateFragmentedEmailText(parent));
        if (email) this._addEmail(email, 'fragmented-dom');
      });
    } catch (_) {}
  }


  // ───────────────────────────────────────────────────────────
  // 6. HTML COMMENTS
  // ───────────────────────────────────────────────────────────
  _scanComments(doc) {
    const root = doc.documentElement || doc;
    // Use the parsed doc's own createNodeIterator to avoid cross-document issues
    const createIter = (typeof doc.createNodeIterator === 'function')
      ? doc.createNodeIterator.bind(doc)
      : document.createNodeIterator.bind(document);
    const iter = createIter(root, NodeFilter.SHOW_COMMENT, null);
    let node;
    while ((node = iter.nextNode())) {
      this._ingestText(node.textContent, 'html-comment');
    }
  }


  // ───────────────────────────────────────────────────────────
  // 7. JAVASCRIPT RENDERED CONTENT
  //    All scanners run on the live document object (after DOMContentLoaded
  //    + document_idle), so JS-rendered content is already in the DOM.
  //    Additionally we scan inline <script> tag text for emails embedded
  //    as string literals.
  // ───────────────────────────────────────────────────────────
  _scanInlineScripts(doc) {
    doc.querySelectorAll('script:not([src])').forEach(s => {
      const src = s.textContent;
      if (!src) return;

      // ── Emails ──────────────────────────────────────────
      const m = src.match(EMAIL_RE) || [];
      m.forEach(e => this._addEmail(e, 'javascript'));
      this._scanObfuscated(src, 'javascript');

      // ── base64 atob() decoded strings (email obfuscation) ─
      const atobRe = /atob\s*\(\s*['"]([A-Za-z0-9+/]{8,}={0,2})['"]\s*\)/g;
      let am;
      while ((am = atobRe.exec(src)) !== null) {
        try {
          const decoded = atob(am[1]);
          if (decoded.includes('@')) this._ingestText(decoded, 'javascript-base64');
        } catch (_) {}
      }

      // ── E.164 phone numbers in JSON string literals ──────
      // Very strict — only full international format to avoid false positives
      const e164Re = /"(\+1[2-9]\d{9})"|"(\+[2-9]\d{8,14})"|'(\+1[2-9]\d{9})'|'(\+[2-9]\d{8,14})'/g;
      let pm;
      while ((pm = e164Re.exec(src)) !== null) {
        const ph = (pm[1] || pm[2] || pm[3] || pm[4]);
        if (!ph) continue;
        const before = src.slice(Math.max(0, pm.index - 28), pm.index);
        if (/"fax(?:number|_number)?"\s*:\s*$/i.test(before) || /'fax(?:number|_number)?'\s*:\s*$/i.test(before)) {
          this._addFax(ph);
        } else {
          this._addPhone(ph, 'javascript-e164');
        }
      }

      // ── wa.me phone numbers embedded in JS ───────────────
      const waRe = /wa\.me\/(\+?[\d]{6,15})/g;
      let wm;
      while ((wm = waRe.exec(src)) !== null) this._addPhone(wm[1], 'whatsapp');

      // ── ROT13 email decoding ─────────────────────────────
      // Some obfuscators rotate chars by 13 and decode at runtime
      const rot13Re = /rot13\s*\(\s*['"]([a-zA-Z0-9._%+\-@]+)['"]\s*\)/g;
      let rm;
      while ((rm = rot13Re.exec(src)) !== null) {
        const decoded = rm[1].replace(/[a-zA-Z]/g, c =>
          String.fromCharCode(c.charCodeAt(0) + (c.toLowerCase() < 'n' ? 13 : -13)));
        if (decoded.includes('@')) this._ingestText(decoded, 'javascript-rot13');
      }
    });
  }


  // ───────────────────────────────────────────────────────────
  // 8. CLOUDFLARE EMAIL PROTECTION
  //    Hex-encoded XOR: first byte = key, rest = key ^ charCode
  // ───────────────────────────────────────────────────────────
  _decodeCfEmail(encoded) {
    if (!encoded || !/^[a-fA-F0-9]+$/.test(encoded.trim()) || encoded.length < 4) return null;
    try {
      const hex = encoded.trim();
      const key = parseInt(hex.substring(0, 2), 16);
      let email = '';
      for (let i = 2; i < hex.length; i += 2) {
        email += String.fromCharCode(parseInt(hex.substring(i, i + 2), 16) ^ key);
      }
      return email.includes('@') ? email : null;
    } catch (e) {
      return null;
    }
  }

  _scanCloudflare(doc) {
    // Pattern 1: data-cfemail attribute
    doc.querySelectorAll('[data-cfemail]').forEach(el => {
      const e = this._decodeCfEmail(el.getAttribute('data-cfemail'));
      if (e) this._addEmail(e, 'cloudflare');
    });

    // Pattern 2: /cdn-cgi/l/email-protection#HEXHEX in href
    doc.querySelectorAll('a[href*="email-protection"]').forEach(el => {
      const m = (el.getAttribute('href') || '').match(/#([a-fA-F0-9]{4,})/);
      if (m) {
        const e = this._decodeCfEmail(m[1]);
        if (e) this._addEmail(e, 'cloudflare');
      }
    });

    // Pattern 3: __cf_email__ class
    doc.querySelectorAll('[class*="__cf_email"]').forEach(el => {
      const encoded = el.getAttribute('data-cfemail') || el.textContent.trim();
      const e = this._decodeCfEmail(encoded);
      if (e) this._addEmail(e, 'cloudflare');
    });

    // Pattern 4: data-encoded-email attribute (alternative CF encoding attribute name)
    doc.querySelectorAll('[data-encoded-email]').forEach(el => {
      const val = el.getAttribute('data-encoded-email');
      if (val) {
        const e = this._decodeCfEmail(val);
        if (e) this._addEmail(e, 'cloudflare');
      }
    });
  }


  // ───────────────────────────────────────────────────────────
  // 9. CSS OBFUSCATION — direction:rtl reversed text,
  //    elements where class/id hint at email
  // ───────────────────────────────────────────────────────────
  _scanCssObfuscation(doc) {
    // RTL / bidi-override elements may display text reversed visually
    doc.querySelectorAll('[style*="direction"], [style*="unicode-bidi"]').forEach(el => {
      const s = (el.getAttribute('style') || '').toLowerCase();
      if (s.includes('rtl') || s.includes('bidi')) {
        const t = el.textContent.trim();
        // Try both original and reversed
        this._ingestText(t, 'css-obfuscated');
        this._ingestText(t.split('').reverse().join(''), 'css-obfuscated');
      }
    });

    // Elements whose class or id suggest they contain an email
    doc.querySelectorAll(
      '[class*="email"],[class*="mail"],[id*="email"],[id*="mail"],' +
      '[class*="contact"],[id*="contact"]'
    ).forEach(el => {
      const t = el.textContent;
      this._ingestText(t, 'css-obfuscated');
      this._scanObfuscated(t, 'css-obfuscated');
    });
  }


  // ───────────────────────────────────────────────────────────
  // 10. SVG TEXT ELEMENTS
  // ───────────────────────────────────────────────────────────
  _scanSvg(doc) {
    doc.querySelectorAll('svg text, svg tspan, svg textPath, svg title, svg desc').forEach(el => {
      const t = el.textContent;
      this._ingestText(t, 'svg');
      this._scanObfuscated(t, 'svg');
    });
  }


  // ───────────────────────────────────────────────────────────
  // 11. EMBEDDED PDF — fetch binary and regex raw text stream
  // ───────────────────────────────────────────────────────────
  async _scanPdfs(doc) {
    const pdfUrls = new Set();

    doc.querySelectorAll('embed[src], object[data], iframe[src], a[href]').forEach(el => {
      const url =
        el.getAttribute('src') ||
        el.getAttribute('data') ||
        el.getAttribute('href') || '';
      if (/\.pdf(\?|#|$)/i.test(url)) {
        try { pdfUrls.add(new URL(url, this.sourceUrl).href); } catch (_) {}
      }
    });

    for (const url of pdfUrls) {
      try {
        const resp = await fetch(url, { credentials: 'omit' });
        if (!resp.ok) continue;
        const buf = await resp.arrayBuffer();

        const _extractFromText = text => {
          const emails = text.match(EMAIL_RE) || [];
          emails.filter(e => this._isValidEmail(e)).forEach(e => this._addEmail(e, 'pdf'));
          this._extractPhonesFromText(text, 'pdf');
        };

        // Pass 1: raw latin1 (works for uncompressed / old PDFs)
        const latin1 = new TextDecoder('latin1').decode(buf);
        _extractFromText(latin1);

        // Pass 2: try to decompress FlateDecode streams (modern compressed PDFs)
        // Uses the built-in DecompressionStream API available in Chrome MV3 extensions.
        if (typeof DecompressionStream !== 'undefined') {
          // Each PDF stream object sits between "stream\r\n" and "\r\nendstream"
          const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
          let m;
          while ((m = streamRe.exec(latin1)) !== null) {
            try {
              // Re-encode chunk back to binary bytes via latin1 charCodes
              const raw = m[1];
              const bytes = new Uint8Array(raw.length);
              for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i) & 0xff;

              // Try deflate-raw (zlib without header) then deflate (with zlib header)
              for (const fmt of ['deflate-raw', 'deflate']) {
                try {
                  const ds     = new DecompressionStream(fmt);
                  const writer = ds.writable.getWriter();
                  const reader = ds.readable.getReader();
                  writer.write(bytes);
                  writer.close();
                  const chunks = [];
                  while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    chunks.push(value);
                  }
                  const total = chunks.reduce((n, c) => n + c.length, 0);
                  const merged = new Uint8Array(total);
                  let off = 0;
                  chunks.forEach(c => { merged.set(c, off); off += c.length; });
                  _extractFromText(new TextDecoder('latin1').decode(merged));
                  break; // success — no need to try the other format
                } catch (_) {}
              }
            } catch (_) {}
          }
        }
      } catch (_) {
        // Cross-origin or network failure — skip
      }
    }
  }


  // ───────────────────────────────────────────────────────────
  // 12. IMAGE OCR — Tesseract.js (loaded locally from extension)
  // ───────────────────────────────────────────────────────────
  async _scanImagesOcr(doc, onProgress) {
    // Dynamically load Tesseract.js from extension resources
    if (typeof Tesseract === 'undefined') {
      const tesseractScript = document.createElement('script');
      tesseractScript.src = chrome.runtime.getURL('libs/tesseract/dist/tesseract.min.js');
      document.head.appendChild(tesseractScript);
      await new Promise((resolve) => { tesseractScript.onload = resolve; });
    }

    if (typeof Tesseract === 'undefined') {
      console.warn('[LeadExtractor] Tesseract.js failed to load');
      return;
    }

    // Collect image URLs — resolve relative src against sourceUrl so this works
    // on DOMParser-created docs (no base URL / naturalWidth available there).
    const imgUrls = new Set();

    doc.querySelectorAll('img[src]').forEach(img => {
      const rawSrc = img.getAttribute('src') || '';
      if (!rawSrc || rawSrc.startsWith('data:')) return; // skip data URIs
      try {
        const resolved = new URL(rawSrc, this.sourceUrl).href;
        // Size filter: use HTML attrs if naturalWidth not available (DOMParser docs)
        const w = img.naturalWidth  || parseInt(img.getAttribute('width')  || '0', 10);
        const h = img.naturalHeight || parseInt(img.getAttribute('height') || '0', 10);
        // If no size info at all, include — better to over-scan than miss
        if (w === 0 && h === 0) { imgUrls.add(resolved); return; }
        if (w >= 80 && h >= 20) imgUrls.add(resolved);
      } catch (_) {}
    });

    // Also collect background-image URLs from inline styles
    doc.querySelectorAll('[style*="background"]').forEach(el => {
      const style = el.getAttribute('style') || '';
      const m = style.match(/background(?:-image)?\s*:[^;]*url\(\s*['"]?([^'")\s]+)['"]?\s*\)/i);
      if (m && m[1] && !m[1].startsWith('data:')) {
        try { imgUrls.add(new URL(m[1], this.sourceUrl).href); } catch (_) {}
      }
    });

    if (!imgUrls.size) return;

    const urlList = Array.from(imgUrls);
    const worker  = await Tesseract.createWorker('eng', 1, {
      workerPath: chrome.runtime.getURL('libs/tesseract/dist/worker.min.js'),
      corePath:   chrome.runtime.getURL('libs/tesseract/core/tesseract-core.wasm.js'),
      langPath:   chrome.runtime.getURL('libs/tesseract/lang'),
    });

    try {
      for (let i = 0; i < urlList.length; i++) {
        if (onProgress) onProgress(i + 1, urlList.length);
        try {
          const { data: { text } } = await worker.recognize(urlList[i]);
          this._ingestText(text, 'image-ocr');
          this._scanObfuscated(text, 'image-ocr');
        } catch (err) {
          console.warn(`[LeadExtractor] OCR failed for ${urlList[i]}:`, err.message);
        }
      }
    } finally {
      await worker.terminate();
    }
  }


  /**
   * LinkedIn company vs personal use separate storage slots (6.38).
   * @returns {'linkedin_company'|'linkedin_personal'|'linkedin_other'|null}
   */
  static linkedinStorageKeyFromUrl(url) {
    if (!url || typeof url !== 'string') return null;
    try {
      const u = new URL(url);
      const host = u.hostname.replace(/^(?:www|[a-z]{2})\./i, '');
      if (!/^linkedin\.com$/i.test(host)) return null;
      const path = u.pathname.toLowerCase();
      if (/\/company\/[^/]+/.test(path) || /\/showcase\/[^/]+/.test(path)) return 'linkedin_company';
      if (/\/in\/[^/]+/.test(path) || /\/pub\/[^/]+/.test(path)) return 'linkedin_personal';
      return 'linkedin_other';
    } catch (_) {
      return null;
    }
  }

  /** Map key for merging social links into a LeadExtractor instance. */
  static socialLinkStorageKey(link) {
    if (!link) return '';
    if (link.platform === 'LinkedIn' && link.url) {
      return LeadExtractor.linkedinStorageKeyFromUrl(link.url) || 'linkedin_other';
    }
    return link.platform || '';
  }

  /** Tracking query params stripped from canonical social URLs (6.40). */
  static SOCIAL_TRACKING_PARAMS = new Set([
    'fbclid', 'gclid', 'msclkid', 'mc_cid', 'mc_eid', '_ga', 'ref', 'ref_src', 'refid',
  ]);

  /**
   * Share / intent / widget URLs — not storable profile links (6.41).
   * @param {string} href
   * @returns {boolean}
   */
  static isSocialShareIntentUrl(href) {
    if (!href || typeof href !== 'string') return false;
    let u;
    try { u = new URL(href); } catch (_) { return false; }
    const host = u.hostname.replace(/^(?:www|m|web|mbasic|business|l|mobile)\./i, '').toLowerCase();
    const segments = u.pathname.replace(/\/$/, '').split('/').filter(Boolean).map((s) => s.toLowerCase());
    const first = segments[0] || '';
    const second = segments[1] || '';

    if (/^(?:facebook|fb)\.com$/.test(host)) {
      if (first === 'sharer' || first === 'sharer.php' || first === 'share' || first === 'share.php') return true;
      if (['dialog', 'plugins', 'login', 'oauth'].includes(first)) return true;
      return false;
    }
    if (/^(?:twitter|x)\.com$/.test(host)) {
      if (['intent', 'share', 'home', 'search', 'hashtag', 'compose', 'login', 'signup', 'oauth'].includes(first)) {
        return true;
      }
      if (first === 'i' && ['flow', 'redirect', 'oauth2'].includes(second)) return true;
      return false;
    }
    if (host === 'linkedin.com') {
      if (['sharing', 'sharearticle', 'feed', 'uas', 'login', 'oauth'].includes(first)) return true;
      return false;
    }
    if (/^pinterest\.[a-z.]+$/.test(host)) {
      if (first === 'pin' && ['create', 'builder'].includes(second)) return true;
      return false;
    }
    return false;
  }

  /**
   * Remove utm_* and common click-tracking params; keep meaningful query keys.
   * @param {URLSearchParams} params
   * @returns {URLSearchParams}
   */
  static stripSocialTrackingParams(params) {
    const kept = new URLSearchParams();
    for (const [key, value] of params.entries()) {
      const lower = key.toLowerCase();
      if (lower.startsWith('utm_')) continue;
      if (LeadExtractor.SOCIAL_TRACKING_PARAMS.has(lower)) continue;
      kept.append(key, value);
    }
    return kept;
  }

  /**
   * Canonical Google Business profile URLs (6.42): g.page slug, maps.app.goo.gl short links, maps?cid=.
   * @param {URL} u — hash already cleared
   * @returns {string|null}
   */
  static normalizeGoogleBusinessUrl(u) {
    const host = u.hostname.toLowerCase();

    if (host === 'g.page') {
      const path = u.pathname.replace(/\/$/, '');
      if (!path || path === '/') return null;
      return 'https://g.page' + path;
    }

    if (host === 'maps.app.goo.gl') {
      const path = u.pathname.replace(/\/$/, '');
      if (!path || path === '/') return null;
      return 'https://maps.app.goo.gl' + path;
    }

    if (host === 'maps.google.com') {
      const cid = u.searchParams.get('cid');
      if (cid && /^\d{10,25}$/.test(cid) && /\/maps/i.test(u.pathname)) {
        return `https://maps.google.com/maps?cid=${cid}`;
      }
    }

    if (host === 'business.google.com') {
      const path = u.pathname.replace(/\/$/, '') || '';
      if (!path || path === '/') return null;
      const kept = LeadExtractor.stripSocialTrackingParams(u.searchParams);
      const qs = kept.toString();
      return 'https://business.google.com' + path + (qs ? '?' + qs : '');
    }

    return null;
  }

  /**
   * Normalize a social profile URL for storage.
   * Facebook numeric profiles use /profile.php?id=… — the id query param must be kept.
   * Strips utm_*, fbclid, hash fragments, and trailing slashes (6.40).
   * @returns {string|null} canonical URL, or null when the URL is not a storable profile
   */
  _canonicalSocialUrl(href) {
    let abs;
    try { abs = new URL(href, this.sourceUrl).href; } catch (_) { return null; }
    if (LeadExtractor.isSocialShareIntentUrl(abs)) return null;
    try {
      const u = new URL(abs);
      u.hash = '';
      const host = u.hostname.replace(/^(?:www|m|web|mbasic|business)\./i, '');
      const isFb = /^(?:facebook|fb)\.com$/i.test(host);
      const path = u.pathname.replace(/\/$/, '') || '';
      if (isFb && /^\/profile\.php$/i.test(path)) {
        const id = u.searchParams.get('id');
        if (!id || !/^\d{5,20}$/.test(id)) return null;
        return u.origin + path + '?id=' + id;
      }
      const gbiz = LeadExtractor.normalizeGoogleBusinessUrl(u);
      if (gbiz) return gbiz;
      const kept = LeadExtractor.stripSocialTrackingParams(u.searchParams);
      const qs = kept.toString();
      return u.origin + path + (qs ? '?' + qs : '');
    } catch (_) {
      return abs;
    }
  }

  // ───────────────────────────────────────────────────────────
  // 13. SOCIAL LINKS — scan <a href> for known platform profile URLs
  // ───────────────────────────────────────────────────────────
  _scanSocialLinks(doc) {
    // ── Platform definitions ──────────────────────────────────
    // Each entry: { key, label, re }
    // re is tested against the absolute URL string.
    // First match per key wins; order matters for disambiguation.
    // ── Guard: URL must end (or continue) with [/?#] or string-end after the matched portion.
    // Used below as a suffix to prevent false-positives inside longer strings.
    // NOTE: regexes are tested against the raw absolute URL — no anchoring assumed.

    const PLATFORMS = [
      // ── Professional ─────────────────────────────────────────
      // linkedin.com/(company|in|school|pub|showcase)/slug  OR bare linkedin.com
      { key: 'linkedin',      label: 'LinkedIn',
        re: /linkedin\.com(?:\/(?:company|in|school|pub|showcase|profile\/view|learning)(?:\/[^?#]*)?)?(?=[/?#]|$)/i },

      // ── Microblogging ────────────────────────────────────────
      // twitter.com / x.com — exclude utility paths
      { key: 'twitter',       label: 'Twitter/X',
        re: /(?:twitter|x)\.com(?!\/(?:intent|share|home|search|hashtag|i|compose|login|signup|oauth)(?:\/|$))(?:\/([a-zA-Z0-9_]{1,50}))?(?=[/?#]|$)/i },
      { key: 'threads',       label: 'Threads',
        re: /threads\.net(?:\/@?[a-zA-Z0-9_.]+)?(?=[/?#]|$)/i },
      { key: 'bluesky',       label: 'Bluesky',
        re: /bsky\.app\/profile\/[a-zA-Z0-9_.]+/i },
      { key: 'mastodon',      label: 'Mastodon',
        re: /mastodon\.[a-z]+\/@[a-zA-Z0-9_]+/i },

      // ── Photo / video ────────────────────────────────────────
      // Instagram: profile slug, bare domain, any variation — exclude post/reel/explore/stories
      { key: 'instagram',     label: 'Instagram',
        re: /(?:www\.|m\.)?instagram\.com(?:\/(?!p\/|reel\/|explore\/|stories\/|tv\/|igtv\/|direct\/|accounts\/|legal\/)([a-zA-Z0-9_.]{0,30}))?(?=[/?#]|$)/i },

      // YouTube: channel, user, @handle, bare domain
      { key: 'youtube',       label: 'YouTube',
        re: /(?:www\.|m\.)?youtube\.com(?:\/(?:channel\/|user\/|c\/|@)[^/?#]*|\/[a-zA-Z0-9_\-]{2,})?(?=[/?#]|$)/i },

      // TikTok: @handle or bare domain (some sites omit @)
      { key: 'tiktok',        label: 'TikTok',
        re: /tiktok\.com(?:\/@?[a-zA-Z0-9_.]{1,50})?(?=[/?#]|$)/i },

      { key: 'vimeo',         label: 'Vimeo',
        re: /vimeo\.com(?:\/(?!video\/|channels\/|groups\/|album\/)([a-zA-Z0-9_]+))?(?=[/?#]|$)/i },
      { key: 'twitch',        label: 'Twitch',
        re: /twitch\.tv\/([a-zA-Z0-9_]+)\b/i },
      { key: 'snapchat',      label: 'Snapchat',
        re: /snapchat\.com(?:\/add\/[a-zA-Z0-9_.]+|\/[a-zA-Z0-9_.]+)?(?=[/?#]|$)/i },

      // ── Messaging ────────────────────────────────────────────
      // WhatsApp: wa.me/NUMBER, api link, click-to-chat, or bare whatsapp.com
      { key: 'whatsapp',      label: 'WhatsApp',
        re: /(?:wa\.me\/[0-9+]|api\.whatsapp\.com\/send|whatsapp\.com\/send|whatsapp:\/\/|(?:www\.)?whatsapp\.com(?=[/?#]|$))/i },
      { key: 'telegram',      label: 'Telegram',
        re: /(?:t\.me|telegram\.me)(?:\/(?!share\/|joinchat\/)([a-zA-Z0-9_]+))?(?=[/?#]|$)/i },
      { key: 'viber',         label: 'Viber',
        re: /viber:\/\/|(?:www\.)?viber\.com(?:\/[a-zA-Z0-9_]+)?(?=[/?#]|$)/i },

      // ── Social / community ───────────────────────────────────
      // Facebook: page slug, profile.php?id=..., bare fb.com / facebook.com
      // Exclude: sharer, share/, dialog/, plugins/, photo, story.php, video/, watch/,
      //          groups/, events/, pages/create, ads/, business/, marketplace/
      { key: 'facebook',      label: 'Facebook',
        // Hard-exclude utility paths BEFORE the optional-path group so bare-domain
        // fallback can't accidentally fire on sharer / share / dialog links.
        // profile.php?id= numeric pages (legacy personal/page IDs)
        re: /(?:www\.|m\.|web\.)?(?:facebook|fb)\.com(?!\/(?:sharer(?:\/|\.php)|share\/|dialog\/|plugins\/|login|oauth))(?:\/profile\.php\?id=\d{5,20}|\/(?!photo(?:\/|$)|story\.php|video\/|watch\/|groups\/create|events\/create|pages\/create|ads\/|business\/create|marketplace\/)([a-zA-Z0-9._%+\-]*))?(?=[/?#]|$)/i },

      { key: 'reddit',        label: 'Reddit',
        re: /reddit\.com\/(?:r|u|user)\/[a-zA-Z0-9_]+/i },
      { key: 'discord',       label: 'Discord',
        re: /discord\.(?:gg|com\/invite)\/[a-zA-Z0-9]+/i },
      { key: 'pinterest',     label: 'Pinterest',
        re: /(?:www\.)?pinterest\.[a-z.]+\/(?!pin\/|search\/|ideas\/|explore\/|settings\/|business\/|about\/|_\/)[a-zA-Z0-9_]+(?=[/?#]|$)/i },
      { key: 'tumblr',        label: 'Tumblr',
        re: /[a-zA-Z0-9\-]+\.tumblr\.com/i },
      { key: 'clubhouse',     label: 'Clubhouse',
        re: /clubhouse\.com\/@[a-zA-Z0-9_]+/i },

      // ── Creative / portfolio ─────────────────────────────────
      { key: 'behance',       label: 'Behance',
        re: /behance\.net\/[a-zA-Z0-9_]+/i },
      { key: 'dribbble',      label: 'Dribbble',
        re: /dribbble\.com\/[a-zA-Z0-9_]+/i },
      { key: 'deviantart',    label: 'DeviantArt',
        re: /deviantart\.com\/[a-zA-Z0-9_]+/i },

      // ── Dev / tech ───────────────────────────────────────────
      { key: 'github',        label: 'GitHub',
        re: /github\.com\/[a-zA-Z0-9\-]+(?=[/?#]|$)/i },
      { key: 'gitlab',        label: 'GitLab',
        re: /gitlab\.com\/[a-zA-Z0-9\-_.]+(?=[/?#]|$)/i },
      { key: 'stackoverflow', label: 'Stack Overflow',
        re: /stackoverflow\.com\/users\/[0-9]+/i },
      { key: 'producthunt',   label: 'Product Hunt',
        re: /producthunt\.com\/@[a-zA-Z0-9_]+/i },

      // ── Music / audio ────────────────────────────────────────
      { key: 'spotify',       label: 'Spotify',
        re: /open\.spotify\.com\/(?:artist|user)\/[a-zA-Z0-9]+/i },
      { key: 'soundcloud',    label: 'SoundCloud',
        re: /soundcloud\.com\/[a-zA-Z0-9_\-]+/i },
      { key: 'bandcamp',      label: 'Bandcamp',
        re: /[a-zA-Z0-9\-]+\.bandcamp\.com/i },
      { key: 'apple_music',   label: 'Apple Music',
        re: /music\.apple\.com\/[a-z]+\/artist\//i },

      // ── Writing / blogging ───────────────────────────────────
      { key: 'medium',        label: 'Medium',
        re: /medium\.com\/(?:@[a-zA-Z0-9_.]+|[a-zA-Z0-9_.]+)\b/i },
      { key: 'substack',      label: 'Substack',
        re: /[a-zA-Z0-9\-]+\.substack\.com/i },

      // ── Review / local business ──────────────────────────────
      { key: 'yelp',          label: 'Yelp',
        re: /yelp\.com\/biz\/[a-zA-Z0-9\-_]+/i },
      { key: 'tripadvisor',   label: 'TripAdvisor',
        re: /tripadvisor\.[a-z.]+\/(?:Restaurant|Hotel|Attraction|ShowUserReviews|Tourism|Profile)[\-_]/i },
      { key: 'googlebiz',     label: 'Google Business',
        re: /(?:business\.google\.com|g\.page\/|maps\.app\.goo\.gl\/|maps\.google\.com\/maps\?cid=)/i },

      // ── Creator monetisation ─────────────────────────────────
      { key: 'patreon',       label: 'Patreon',
        re: /patreon\.com\/[a-zA-Z0-9_]+/i },
      { key: 'buymeacoffee',  label: 'Buy Me a Coffee',
        re: /buymeacoffee\.com\/[a-zA-Z0-9_]+/i },
      { key: 'ko_fi',         label: 'Ko-fi',
        re: /ko-fi\.com\/[a-zA-Z0-9_]+/i },

      // ── Link-in-bio ──────────────────────────────────────────
      { key: 'linktree',      label: 'Linktree',
        re: /linktr\.ee\/[a-zA-Z0-9_]+/i },
      { key: 'bio_link',      label: 'Bio.link',
        re: /bio\.link\/[a-zA-Z0-9_]+/i },
      { key: 'beacons',       label: 'Beacons',
        re: /beacons\.ai\/[a-zA-Z0-9_.]+(?=[/?#]|$)/i },
      { key: 'stan',          label: 'Stan Store',
        re: /(?:www\.)?stan\.store\/[a-zA-Z0-9_.]+(?=[/?#]|$)/i },
      { key: 'carrd',         label: 'Carrd',
        re: /(?:[a-zA-Z0-9\-]+\.)?carrd\.co(?:\/[a-zA-Z0-9_.]*)?(?=[/?#]|$)/i },
      { key: 'taplink',       label: 'Taplink',
        re: /(?:www\.)?taplink\.(?:cc|at|me)\/[a-zA-Z0-9_.]+(?=[/?#]|$)/i },
      { key: 'allmylinks',    label: 'AllMyLinks',
        re: /(?:www\.)?allmylinks\.com\/[a-zA-Z0-9_.]+(?=[/?#]|$)/i },
      { key: 'mshake',        label: 'Milkshake',
        re: /msha\.ke\/[a-zA-Z0-9_.]+(?=[/?#]|$)/i },
      { key: 'solo',          label: 'Solo.to',
        re: /solo\.to\/[a-zA-Z0-9_.]+(?=[/?#]|$)/i },
    ];

    const _tryAdd = (url) => {
      if (!url) return;
      if (LeadExtractor.isSocialShareIntentUrl(url)) return;
      for (const { key, label, re } of PLATFORMS) {
        if (!re.test(url)) continue;
        const canonical = this._canonicalSocialUrl(url);
        if (!canonical) return;
        const storageKey = key === 'linkedin'
          ? (LeadExtractor.linkedinStorageKeyFromUrl(canonical) || 'linkedin_other')
          : key;
        if (this._socialLinks.has(storageKey)) return; // first match per slot wins
        this._socialLinks.set(storageKey, { platform: label, url: canonical });
        return;
      }
    };

    // ── Source 1: <a href> links ──────────────────────────────
    doc.querySelectorAll('a[href]').forEach(el => {
      const href = el.getAttribute('href') || '';
      let abs;
      try { abs = new URL(href, this.sourceUrl).href; } catch (_) { return; }
      _tryAdd(abs);
    });

    // ── Source 2: JSON-LD sameAs (most reliable signal) ──────
    doc.querySelectorAll('script[type="application/ld+json"]').forEach(s => {
      try {
        const data = JSON.parse(s.textContent);
        const nodes = Array.isArray(data) ? data : [data];
        nodes.forEach(node => {
          // Walk @graph if present
          const items = node['@graph'] ? [...nodes, ...node['@graph']] : nodes;
          items.forEach(item => {
            const sameAs = item && item.sameAs;
            if (!sameAs) return;
            (Array.isArray(sameAs) ? sameAs : [sameAs]).forEach(u => {
              if (typeof u === 'string') _tryAdd(u);
            });
          });
        });
      } catch (_) {}
    });

    // ── Source 3: meta tags (twitter:site / twitter:creator) ─
    const twitterMetas = ['twitter:site', 'twitter:creator'];
    twitterMetas.forEach(name => {
      const meta = doc.querySelector(`meta[name="${name}"]`);
      const content = (meta?.getAttribute('content') || '').trim();
      if (!content) return;
      const handle = content.startsWith('@') ? content.slice(1) : content;
      if (/^[a-zA-Z0-9_]{1,50}$/.test(handle) && !this._socialLinks.has('twitter')) {
        this._socialLinks.set('twitter', { platform: 'Twitter/X', url: `https://x.com/${handle}` });
      }
    });

    // ── Source 4: <link rel="me"> (IndieWeb canonical profile) ─
    doc.querySelectorAll('link[rel~="me"][href]').forEach(el => {
      _tryAdd(el.getAttribute('href') || '');
    });

    // ── Source 5: data-href / data-url / data-link attributes ─
    // Many social icon plugins (Elementor, WPBakery, Divi, custom widgets)
    // store the social URL in a data attribute rather than <a href>.
    const DATA_ATTRS = ['data-href', 'data-url', 'data-link', 'data-social-url',
                        'data-social', 'data-follow-url', 'data-profile-url'];
    DATA_ATTRS.forEach(attr => {
      doc.querySelectorAll(`[${attr}]`).forEach(el => {
        const val = (el.getAttribute(attr) || '').trim();
        if (val.startsWith('http') || val.startsWith('//')) _tryAdd(val);
      });
    });

    // ── Source 6: <a> with social-keyword class/aria-label but no href scan yet ─
    // Some builders render <a href="#" data-cta-url="..."> or onclick links.
    // Scan onclick and href="#" elements whose visible text / aria-label / title
    // contains a known social platform name.
    const SOCIAL_DOMAIN_HINTS = /instagram|facebook|linkedin|twitter|tiktok|youtube|whatsapp|telegram/i;
    doc.querySelectorAll('a[href], [role="link"]').forEach(el => {
      const href = el.getAttribute('href') || '';
      // Already handled by Source 1 if href is a full URL — skip those
      if (href.startsWith('http') || href.startsWith('//')) return;
      // For non-URL hrefs (#, javascript:, etc.) check aria-label / title / text
      const hint = [
        el.getAttribute('aria-label') || '',
        el.getAttribute('title')      || '',
        el.textContent                || '',
      ].join(' ');
      if (!SOCIAL_DOMAIN_HINTS.test(hint)) return;
      // Try data attributes on this element
      DATA_ATTRS.forEach(attr => {
        const val = (el.getAttribute(attr) || '').trim();
        if (val.startsWith('http') || val.startsWith('//')) _tryAdd(val);
      });
    });

    // ── Source 7: inline style background-image URLs (rare but used by some themes) ─
    // e.g. <a style="background-image:url('https://facebook.com/page')">
    // Skip — too noisy and not a real pattern in practice.

    // ── Source 8: og:see_also / og:url cross-referenced with known social domains ─
    doc.querySelectorAll('meta[property]').forEach(meta => {
      const prop    = (meta.getAttribute('property') || '').toLowerCase();
      const content = (meta.getAttribute('content')  || '').trim();
      if (!content.startsWith('http')) return;
      // og:see_also is an array of profile URLs; also catch any og: meta pointing at a social domain
      if (prop === 'og:see_also' || prop === 'al:web:url') _tryAdd(content);
    });

    // ── Source 9: onclick attributes containing full social URLs ─────────────
    // Handles patterns like: onclick="window.open('https://facebook.com/page')"
    // or onclick="location.href='https://twitter.com/handle'"
    doc.querySelectorAll('[onclick]').forEach(el => {
      const onclick = el.getAttribute('onclick') || '';
      const matches = onclick.match(/https?:\/\/[a-zA-Z0-9._\-/?=&#%+:@~]+/g) || [];
      matches.forEach(u => {
        // Strip trailing JS artifacts: quotes, parens, semicolons, brackets
        _tryAdd(u.replace(/['")\];,]+$/, ''));
      });
    });

    // ── Source 10: <img> alt/title inside <a> hints at platform when href missing ─
    // e.g. <a href="#"><img alt="Follow us on Facebook" /></a>
    // Extract platform name from the img, then check nearest ancestor <a> data attrs
    doc.querySelectorAll('img[alt], img[title]').forEach(img => {
      const hint = (img.getAttribute('alt') || '') + ' ' + (img.getAttribute('title') || '');
      if (!SOCIAL_DOMAIN_HINTS.test(hint)) return;
      // Walk up to find nearest <a> with a data attribute URL
      let el = img.parentElement;
      for (let d = 0; d < 3 && el; d++, el = el.parentElement) {
        if (el.tagName === 'A') {
          // Check data attrs on this <a>
          DATA_ATTRS.forEach(attr => {
            const val = (el.getAttribute(attr) || '').trim();
            if (val.startsWith('http') || val.startsWith('//')) _tryAdd(val);
          });
          // Also check href if non-standard (e.g. href="https://fb.com/..." but not caught earlier)
          const href = el.getAttribute('href') || '';
          if (href.startsWith('http') || href.startsWith('//')) {
            try { _tryAdd(new URL(href, this.sourceUrl).href); } catch (_) {}
          }
          break;
        }
      }
    });

    // ── Source 11: any element with a 'href' or 'src' attribute containing a social domain ─
    // Catches non-<a> elements like <link>, <area>, custom web components
    doc.querySelectorAll('[href]:not(a):not(link[rel]), area[href]').forEach(el => {
      const href = (el.getAttribute('href') || '').trim();
      if (href.startsWith('http') || href.startsWith('//')) {
        try { _tryAdd(new URL(href, this.sourceUrl).href); } catch (_) {}
      }
    });
  }


  // ───────────────────────────────────────────────────────────
  // IFRAMES — same-origin live documents (cross-origin throws, caught silently)
  // ───────────────────────────────────────────────────────────
  _scanIframes(doc, depth = 0) {
    if (depth > 2) return;
    const MAX_IFRAMES = 8;
    let count = 0;
    doc.querySelectorAll('iframe').forEach(fr => {
      if (count >= MAX_IFRAMES) return;
      try {
        const fd = fr.contentDocument || (fr.contentWindow && fr.contentWindow.document);
        if (!fd || !fd.documentElement) return;
        count++;
        this._runIframeScanners(fd);
        this._scanIframes(fd, depth + 1);
      } catch (_) {
        // Cross-origin — browser blocks access, silently skip
      }
    });
  }

  // Targeted scanners for iframe / embedded snapshot docs (no recursion, no rawHtml).
  _runIframeScanners(doc) {
    this._scanMailtoLinks(doc);
    this._scanForms(doc);
    this._scanAttributes(doc);
    this._scanMetaPhoneTags(doc);
    this._scanFragmentedPhones(doc);
    this._scanFragmentedFaxes(doc);
    this._scanFragmentedEmails(doc);
    this._scanStructuredSections(doc);
    this._scanSocialLinks(doc);
    if (doc.body) this._scanPlainText(doc.body);
    else if (doc.documentElement) this._scanPlainText(doc.documentElement);
  }

  // Parses <!-- le-iframe --> / <!-- le-shadow-dom --> / <!-- le-css-content --> from content.js.
  _scanEmbeddedSnapshots(rawHtml) {
    if (!rawHtml || typeof rawHtml !== 'string') return;
    if (!/<!--\s*le-(?:iframe|shadow-dom|css-content)/i.test(rawHtml)) return;
    const markers = [...rawHtml.matchAll(/<!--\s*le-(iframe|shadow-dom|css-content)[^>]*-->\s*/gi)];
    for (let i = 0; i < markers.length; i++) {
      const kind  = (markers[i][1] || '').toLowerCase();
      const start = markers[i].index + markers[i][0].length;
      const end   = i + 1 < markers.length ? markers[i + 1].index : rawHtml.length;
      const chunk = rawHtml.slice(start, end).trim();
      if (!chunk) continue;
      if (kind === 'css-content') {
        chunk.split('\n').forEach(line => {
          const t = line.trim();
          if (!t) return;
          this._ingestText(t, 'css-content');
          this._scanObfuscated(t, 'css-content');
        });
        continue;
      }
      try {
        const doc = new DOMParser().parseFromString(
          '<!DOCTYPE html><html><body>' + chunk + '</body></html>',
          'text/html',
        );
        this._runIframeScanners(doc);
      } catch (_) {}
    }
  }


  // ───────────────────────────────────────────────────────────
  // 14. STRUCTURAL SECTIONS — footer, header, address, contact divs
  // ───────────────────────────────────────────────────────────
  _scanStructuredSections(doc) {
    const SECTION_SELECTORS = [
      // Structural
      'footer', 'header', 'address', 'aside', 'main', 'section', 'article',
      '#footer', '#header', '#contact', '#about', '#main',
      // Class/id patterns — contact, about, team, location
      '[class*="footer"]',   '[class*="header"]',
      '[class*="contact"]',  '[id*="contact"]',
      '[class*="about"]',    '[id*="about"]',
      '[class*="sidebar"]',  '[id*="sidebar"]',
      '[class*="address"]',  '[id*="address"]',
      '[class*="location"]', '[id*="location"]',
      '[class*="team"]',     '[id*="team"]',
      // Accordion / collapse / tab / modal — hidden but contain real contact data
      '[class*="accordion"]', '[class*="collapse"]', '[class*="dropdown"]',
      '[class*="tab-pane"]',  '[class*="tab-content"]',
      '[class*="panel"]',     '[class*="drawer"]',
      '[class*="offcanvas"]', '[class*="modal"]',
      '[aria-expanded]',      '[data-toggle]',       '[data-bs-toggle]',
      '[hidden]',             '[style*="display:none"]',
      // Structured data
      '[itemtype*="ContactPoint"]',
      '[itemtype*="Organization"]',
      '[itemtype*="Person"]',
      '[itemtype*="LocalBusiness"]',
      '[itemtype*="MedicalOrganization"]',
    ];

    const visited = new WeakSet();
    SECTION_SELECTORS.forEach(sel => {
      try {
        doc.querySelectorAll(sel).forEach(el => {
          if (visited.has(el)) return;
          visited.add(el);
          // Clone and strip script/style — keep hidden elements (they contain real data)
          const clone = el.cloneNode(true);
          clone.querySelectorAll('script, style, noscript, template').forEach(s => s.remove());
          const t = clone.textContent;
          this._ingestText(t, 'page-section');
          this._scanObfuscated(t, 'page-section');
          // Also scan tel:/mailto: links inside (catches hidden accordion links)
          clone.querySelectorAll('a[href^="tel:"], a[href^="TEL:"]').forEach(a => {
            const raw = a.getAttribute('href').replace(/^tel:/i, '').trim();
            if (raw) this._addPhone(raw, 'tel-href');
          });
          clone.querySelectorAll('a[href^="mailto:"], a[href^="MAILTO:"]').forEach(a => {
            const raw = a.getAttribute('href').replace(/^mailto:/i, '').split('?')[0].trim();
            if (raw) this._addEmail(raw, 'mailto-section');
          });
        });
      } catch (_) {}
    });
  }


  // ───────────────────────────────────────────────────────────
  // PHONE EXTRACTION
  // ───────────────────────────────────────────────────────────

  /**
   * Regex patterns ordered from most-specific (E.164/international) to
   * least-specific (local national). Each produces strings that
   * _normalizePhone() will clean into E.164 or structured local form.
   */
  _extractPhonesFromText(text, source = 'text') {
    if (!text) return;

    const patterns = [
      // + international, e.g. +40 721 000 000  /  +1 (555) 123-4567  /  +44 7911 123456
      /\+\d{1,3}[\s\-./()]?(?:\(0\))?[\s\-./()]?\d{1,4}[\s\-./()]?\d{1,4}[\s\-./()]?\d{1,6}/g,
      // 00 country code, e.g. 0040721000000  /  0044 7911 123456
      /00\d{2,3}[\s\-./()]?\d{1,4}[\s\-./()]?\d{1,4}[\s\-./()]?\d{1,9}/g,
      // Local 07xx / 08xx / 09xx mobile (RO, UK, etc.) — 10-11 digits
      /\b0[789]\d{1,2}[\s\-./]?\d{2,4}[\s\-./]?\d{2,4}[\s\-./]?\d{0,4}\b/g,
      // Local 0[1-6]xx landline — 9-11 digits (RO 031/021, DE 030, FR 01, IT 06, ES 91, NL 020)
      /\b0[1-6]\d{1,2}[\s\-./]?\d{2,4}[\s\-./]?\d{2,4}[\s\-./]?\d{0,4}\b/g,
      // European 2-digit grouped: 06 12 34 56 78 / 01 23 45 67 89 (FR, BE, CH — 10 digits)
      /\b0\d(?:[\s\-./]\d{2}){4}\b/g,
      // US/CA: (NXX) NXX-XXXX or NXX-NXX-XXXX (must have separator)
      /\(?\b[2-9]\d{2}\)?[\s\-.][2-9]\d{2}[\s\-.]\d{4}\b/g,
      // Australian: 04XX XXX XXX (mobile) or (0X) XXXX XXXX (landline)
      /\b04\d{2}[\s\-./]?\d{3}[\s\-./]?\d{3}\b/g,
      // Generic 8-digit local numbers with separator (avoids bare digit false-positives)
      /\b\d{3,5}[\s\-.]\d{3,5}[\s\-.]\d{3,5}\b/g,
    ];

    const rawMatches = new Set();
    patterns.forEach(p => {
      let m;
      const re = new RegExp(p.source, p.flags);
      while ((m = re.exec(text)) !== null) rawMatches.add(m[0].trim());
    });

    rawMatches.forEach(raw => {
      const idx = text.indexOf(raw);
      const withExt = idx >= 0
        ? raw + LeadExtractor._extensionSuffixFromText(text, idx + raw.length)
        : raw;
      if (idx >= 0 && LeadExtractor._isFaxLabelBefore(text, idx)) {
        this._addFax(withExt);
      } else {
        this._addPhone(withExt, source);
      }
    });
  }

  /** href protocols that carry a dialable number (tel + VoIP/SMS/FaceTime). */
  static PHONE_HREF_RE = /^(?:tel|callto|sms|facetime):/i;

  /**
   * Extract dial string from tel:/callto:/sms:/facetime: href; strips query and fragment.
   * @returns {string|null}
   */
  static _phoneDialFromHref(href) {
    if (!href || !LeadExtractor.PHONE_HREF_RE.test(href)) return null;
    const dial = href.replace(LeadExtractor.PHONE_HREF_RE, '').split(/[?#]/)[0].trim();
    return dial || null;
  }

  /**
   * Split RFC 3966 tel parameters and trailing ext markers (x123, ext. 456) from the dial string.
   * @returns {{ number: string, ext: string }}
   */
  static _splitPhoneAndExtension(raw) {
    if (!raw) return { number: '', ext: '' };
    let s = String(raw).trim();
    try { s = decodeURIComponent(s); } catch (_) { /* keep */ }

    let ext = '';
    const semi = s.match(/;(?:ext|extension)=([^;\s?&]+)/i);
    if (semi) {
      ext = semi[1].trim();
      s = s.replace(/;(?:ext|extension)=[^;?&]+/gi, '');
    }
    s = s.replace(/;[a-z][a-z0-9-]*=[^;?&]*/gi, '').trim();

    const trailing = [
      /\s*(?:ext\.?|extension)\s*#?\s*(\d{1,6})\s*$/i,
      /(?:[,;]\s*|\s+)[x#]\s*(\d{1,6})\s*$/i,
      /\s+x(\d{1,6})\s*$/i,
    ];
    for (const re of trailing) {
      const m = s.match(re);
      if (m) {
        if (!ext) ext = m[1];
        s = s.slice(0, m.index).trim();
        break;
      }
    }

    ext = String(ext || '').replace(/[^\d]/g, '');
    return { number: s.trim(), ext };
  }

  /** Optional extension text immediately after a regex phone match in plain text. */
  static _extensionSuffixFromText(text, offset) {
    const tail = String(text || '').slice(offset);
    const m = tail.match(/^\s*(?:[,;]\s*)?(?:(?:ext\.?|extension)\s*#?\s*(\d{1,6})|x\s*(\d{1,6}))\b/i);
    if (!m) return '';
    const digits = m[1] || m[2] || '';
    return digits ? ` ext ${digits}` : '';
  }

  /** ISO-3166 default country for libphonenumber (uppercase), from locale then page TLD. */
  _defaultPhoneCountry() {
    const cc = (this._countryCode || '').trim().toLowerCase();
    if (/^[a-z]{2}$/.test(cc)) return cc.toUpperCase();

    const fromTld = LeadExtractor.inferCountryFromUrl(this.sourceUrl);
    return fromTld ? fromTld.toUpperCase() : undefined;
  }

  /**
   * Infer ISO-3166 country from URL ccTLD (e.g. example.ro → ro, shop.co.uk → gb).
   * Returns lowercase country code or '' when not inferrable (gTLD, invalid host).
   */
  static inferCountryFromUrl(url) {
    if (!url) return '';
    try {
      const hostname = new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
      const parts = hostname.split('.').filter(Boolean);
      if (parts.length < 2) return '';

      const tld = parts[parts.length - 1];
      if (tld.length !== 2) return '';
      if (!VALID_CC_TLDS.has(tld)) return '';
      if (NON_PHONE_CCTLD.has(tld)) return '';

      return CCTLD_COUNTRY_OVERRIDE[tld] || tld;
    } catch (_) {
      return '';
    }
  }

  /** libphonenumber bundle exposed as window.LPN / globalThis.LPN (utils/lpn.js). */
  _phoneLib() {
    if (typeof LPN !== 'undefined' && LPN?.parsePhoneNumberFromString) return LPN;
    if (typeof window !== 'undefined' && window.LPN?.parsePhoneNumberFromString) return window.LPN;
    return null;
  }

  /**
   * Parse and validate a phone string; returns E.164 and optional extension digits.
   * @returns {{ e164: string, extension: string } | null}
   */
  _parsePhone(raw) {
    if (!raw) return null;

    const { number, ext: splitExt } = LeadExtractor._splitPhoneAndExtension(raw);
    const trimmed = number || String(raw).trim();
    if (!trimmed) return null;

    const lpn = this._phoneLib();
    if (!lpn) {
      const e164 = this._normalizePhoneLegacy(trimmed);
      if (!e164) return null;
      return { e164, extension: splitExt || '' };
    }

    const defaultCountry = this._defaultPhoneCountry();
    let parsed = lpn.parsePhoneNumberFromString(trimmed, defaultCountry);

    if (!parsed && !defaultCountry) {
      parsed = lpn.parsePhoneNumberFromString(trimmed, 'US');
    }

    if (!parsed || !parsed.isValid()) return null;

    const extension = String(parsed.ext || splitExt || '').replace(/[^\d]/g, '');
    return { e164: parsed.format('E.164'), extension };
  }

  _normalizePhone(raw) {
    const parsed = this._parsePhone(raw);
    return parsed ? parsed.e164 : null;
  }

  /** Pre-libphonenumber fallback when LPN bundle is not loaded. */
  _normalizePhoneLegacy(trimmed) {
    let digits = trimmed.replace(/[^\d+]/g, '');
    const digitCount = digits.replace('+', '').length;
    if (digitCount < 8 || digitCount > 15) return null;
    if (digits.startsWith('00')) digits = '+' + digits.slice(2);
    if (digits.startsWith('+')) {
      if (digits.startsWith('+000')) return null;
      const dc = digits.slice(1).length;
      if (dc >= 8 && dc <= 15) return digits;
      return null;
    }
    if (digits.startsWith('0')) {
      if (digits.length < 9 || digits.length > 12) return null;
      if (digits.startsWith('000')) return null;
      return digits;
    }
    if (/^[2-9]\d{9}$/.test(digits)) return '+1' + digits;
    return null;
  }


  // ───────────────────────────────────────────────────────────
  // MULTI-PAGE DETECTION
  // ───────────────────────────────────────────────────────────
  static detectRelevantPages(doc, originUrl) {
    const origin = (() => {
      try { return new URL(originUrl).origin; } catch (_) { return ''; }
    })();
    if (!origin) return [];

    const currentHref = originUrl;

    // ── Only real links from the page (nav, footer, body) — no guessed paths ──
    const dynamic = new Set();
    const selectors = 'footer a, [class*="footer"] a, [id*="footer"] a, nav a, [role="navigation"] a, [class*="nav"] a, a[href]';
    try {
      doc.querySelectorAll(selectors).forEach(link => {
        const href = link.getAttribute('href');
        const text = (link.textContent || '').toLowerCase().trim();
        if (!href) return;

        const hasKw = RELEVANT_LINK_KEYWORDS.some(kw =>
          text.includes(kw) || href.toLowerCase().includes(kw)
        );
        if (!hasKw) return;

        try {
          const abs = new URL(href, origin).href;
          if (abs.startsWith(origin) && abs !== currentHref) dynamic.add(abs);
        } catch (_) {}
      });
    } catch (_) {}

    return [...dynamic].filter(u => u !== currentHref);
  }


  // ───────────────────────────────────────────────────────────
  // FULL SITE DISCOVERY
  // Discovers ALL internal pages via:
  //   1. sitemap.xml (or sitemap index → sub-sitemaps)
  //   2. robots.txt → Sitemap: directive
  //   3. Full <a href> extraction from origin page (fallback)
  // Returns URLs sorted: contact/about/team first, capped at maxPages.
  // ───────────────────────────────────────────────────────────
  /** Minimum page relevance score for early-exit crawl (contact/about/team paths). */
  static EARLY_EXIT_MIN_PAGE_SCORE = 8;

  static _PAGE_SCORE_MAP = [
    { kw: ['contact', 'reach', 'touch', 'get-in-touch'], score: 10 },
    { kw: ['about', 'team', 'staff', 'people'],          score: 8  },
    { kw: ['location', 'office', 'find', 'direction'],   score: 6  },
    { kw: ['department', 'service', 'clinic', 'doctor'], score: 4  },
  ];

  /** Relevance score for a URL path (higher = contact/about/team pages). */
  static scorePageUrl(url) {
    const lower = String(url || '').toLowerCase();
    let s = 0;
    for (const { kw, score } of LeadExtractor._PAGE_SCORE_MAP) {
      if (kw.some(k => lower.includes(k))) s = Math.max(s, score);
    }
    return s;
  }

  /** Seed early-exit flags from Phase A when the current tab is a high-value page. */
  static seedEarlyExitState(sourceUrl, results) {
    if (LeadExtractor.scorePageUrl(sourceUrl) < LeadExtractor.EARLY_EXIT_MIN_PAGE_SCORE) {
      return { hasHighValueEmail: false, hasHighValuePhone: false };
    }
    return {
      hasHighValueEmail: (results?.emails?.length || 0) > 0,
      hasHighValuePhone: (results?.phones?.length || 0) > 0,
    };
  }

  /** Merge contacts found on a high-value page into early-exit state. */
  static updateEarlyExitState(pageUrl, state, beforeResults, afterResults) {
    if (LeadExtractor.scorePageUrl(pageUrl) < LeadExtractor.EARLY_EXIT_MIN_PAGE_SCORE) {
      return state;
    }
    const beforeEmails = new Set((beforeResults?.emails || []).map(e => e.email.toLowerCase()));
    const beforePhones = new Set((beforeResults?.phones || []).map(p => p.phone));
    const hasNewEmail = (afterResults?.emails || []).some(e => !beforeEmails.has(e.email.toLowerCase()));
    const hasNewPhone = (afterResults?.phones || []).some(p => !beforePhones.has(p.phone));
    return {
      hasHighValueEmail: state.hasHighValueEmail || hasNewEmail,
      hasHighValuePhone: state.hasHighValuePhone || hasNewPhone,
    };
  }

  /** Stop multi-page crawl once a high-value page yielded email and phone. */
  static shouldEarlyExitCrawl(state) {
    return !!(state?.hasHighValueEmail && state?.hasHighValuePhone);
  }

  /** True when knownUrls already includes a page matching probe category keywords. */
  static _probeCategoryKnown(knownUrls, keywords) {
    for (const url of knownUrls) {
      const lower = String(url).toLowerCase();
      if (keywords.some(kw => lower.includes(kw))) return true;
    }
    return false;
  }

  /** chrome.storage.session key for cached discovery URLs (hostname without www). */
  static _discoveryCacheKey(hostname) {
    const h = String(hostname || '').toLowerCase().replace(/^www\./, '');
    return h ? `le_discovery_${h}` : '';
  }

  static _discoveryCacheTtlMs() {
    const cfg = typeof globalThis.Config !== 'undefined' ? globalThis.Config : null;
    return cfg?.DISCOVERY_CACHE_TTL_MS ?? 30 * 60 * 1000;
  }

  /** Cached page URLs from a prior discoverAllPages run (Scan Page). */
  static async getCachedDiscoveryPages(hostname) {
    const key = LeadExtractor._discoveryCacheKey(hostname);
    if (!key || typeof chrome === 'undefined' || !chrome.storage?.session) return null;
    try {
      const data = await chrome.storage.session.get(key);
      const entry = data[key];
      if (!entry || !Array.isArray(entry.pages) || entry.pages.length === 0) return null;
      if (!entry.cachedAt || Date.now() - entry.cachedAt > LeadExtractor._discoveryCacheTtlMs()) {
        return null;
      }
      return entry.pages;
    } catch (_) {
      return null;
    }
  }

  static async setCachedDiscoveryPages(hostname, pages) {
    const key = LeadExtractor._discoveryCacheKey(hostname);
    if (!key || typeof chrome === 'undefined' || !chrome.storage?.session) return;
    if (!Array.isArray(pages) || pages.length === 0) return;
    try {
      await chrome.storage.session.set({
        [key]: { pages, cachedAt: Date.now() },
      });
    } catch (_) {}
  }

  /** Canonical URL key for per-session fetch dedup (strip hash + trailing slash). */
  static normalizeFetchUrl(url) {
    if (!url || typeof url !== 'string') return '';
    try {
      return new URL(url.trim()).href.split('#')[0].replace(/\/$/, '');
    } catch (_) {
      return String(url).split('#')[0].replace(/\/$/, '');
    }
  }

  /**
   * Wrap fetchFn so each normalized URL is fetched at most once per scan session.
   * Coalesces concurrent duplicate requests to the same in-flight promise.
   */
  static createDedupFetchFn(fetchFn) {
    const resolved = new Map();
    const inflight = new Map();

    const deduped = async (url, opts) => {
      const key = LeadExtractor.normalizeFetchUrl(url);
      if (!key) return fetchFn(url, opts);
      if (resolved.has(key)) return resolved.get(key);
      if (inflight.has(key)) return inflight.get(key);

      const promise = Promise.resolve(fetchFn(url, opts))
        .then((resp) => {
          resolved.set(key, resp);
          inflight.delete(key);
          return resp;
        })
        .catch((err) => {
          inflight.delete(key);
          throw err;
        });
      inflight.set(key, promise);
      return promise;
    };

    deduped.fetchCount = () => resolved.size;
    deduped.fetchedUrls = () => new Set(resolved.keys());
    return deduped;
  }

  /**
   * Multi-page site crawl shared by Scan Page and Bulk CSV (Faza 7.1).
   * Homepage must already be scanned on `extractor`.
   * @param {string} sourceUrl
   * @param {LeadExtractor} extractor
   * @param {Function} fetchFn — (url, opts?) => Promise<{ html?, status?, ok? }>
   * @param {object} [opts]
   * @returns {Promise<{ results: object, relevantPages: string[], pagesScanned: number, additionalPagesScanned: number }>}
   */
  static async crawlSiteFromHtml(sourceUrl, extractor, fetchFn, opts = {}) {
    const {
      maxAdditional = 14,
      skipMultiPage = false,
      skipEarlyExit = false,
      abortCheck = () => false,
      onProgress = null,
      pageConcurrency = 8,
      relevantPages: relevantPagesIn = null,
      discoveryPromise = null,
      homeDoc = null,
    } = opts;

    const homeResults = extractor.getResults();
    let relevantPages = relevantPagesIn;
    if (!relevantPages && homeDoc) {
      relevantPages = LeadExtractor.detectRelevantPages(homeDoc, sourceUrl);
    }
    relevantPages = relevantPages || [];

    if (skipMultiPage || maxAdditional <= 0) {
      return {
        results: homeResults,
        relevantPages,
        pagesScanned: 1,
        additionalPagesScanned: 0,
      };
    }

    const normalizeUrl = LeadExtractor.normalizeFetchUrl;
    const scorePageUrl = LeadExtractor.scorePageUrl;
    const cfg = typeof globalThis.Config !== 'undefined' ? globalThis.Config : null;
    const l2CollectCap = cfg?.SCAN_L2_PAGE_CAP ?? 20;
    const getScanL2Cap = cfg?.getScanL2Cap?.bind(cfg)
      || ((max, len) => Math.min(l2CollectCap, Math.max(0, max - len)));

    let origin;
    try { origin = new URL(sourceUrl).origin; } catch (_) {
      return { results: homeResults, relevantPages, pagesScanned: 1, additionalPagesScanned: 0 };
    }

    const seenUrls = new Set([normalizeUrl(sourceUrl)]);
    const queuedKeys = new Set();
    const queue = [];

    for (const u of relevantPages) {
      if (queue.length >= maxAdditional) break;
      const key = normalizeUrl(u);
      if (queuedKeys.has(key)) continue;
      queuedKeys.add(key);
      seenUrls.add(key);
      queue.push(u);
    }

    let discoveryPending = !!discoveryPromise;
    let queueIndex = 0;
    let doneCount = 0;
    const l2Queue = [];
    let earlyExitState = LeadExtractor.seedEarlyExitState(sourceUrl, homeResults);
    let earlyExitReached = skipEarlyExit
      ? false
      : LeadExtractor.shouldEarlyExitCrawl(earlyExitState);
    if (earlyExitReached) discoveryPending = false;

    if (discoveryPromise) {
      discoveryPromise.then(extras => {
        for (const u of extras || []) {
          if (queue.length >= maxAdditional) break;
          const key = normalizeUrl(u);
          if (!seenUrls.has(key)) {
            seenUrls.add(key);
            queue.push(u);
          }
        }
        discoveryPending = false;
      }).catch(() => { discoveryPending = false; });
    }

    const parser = typeof DOMParser !== 'undefined' ? new DOMParser() : null;
    if (!parser) {
      return { results: extractor.getResults(), relevantPages, pagesScanned: 1, additionalPagesScanned: 0 };
    }

    const emitProgress = (phase, extra = {}) => {
      if (!onProgress) return;
      onProgress({
        phase,
        pagesScanned: extra.pagesScanned ?? (1 + doneCount),
        pageTotalEstimate: extra.pageTotalEstimate ?? (1 + Math.min(queue.length || 1, maxAdditional)),
        results: extractor.getResults(),
        relevantPages,
        ...extra,
      });
    };

    while ((queueIndex < queue.length || discoveryPending) && !abortCheck() && !earlyExitReached) {
      if (queueIndex >= queue.length) {
        await new Promise(r => setTimeout(r, 80));
        continue;
      }
      if (queueIndex >= maxAdditional) {
        discoveryPending = false;
        break;
      }

      const batchEnd = Math.min(queueIndex + pageConcurrency, queue.length, maxAdditional);
      const batch = queue.slice(queueIndex, batchEnd);
      const pageTotalEstimate = 1 + Math.min(queue.length, maxAdditional);
      emitProgress('multipage', { pageTotalEstimate });

      await Promise.allSettled(batch.map(async pageUrl => {
        if (abortCheck() || earlyExitReached) return;
        try {
          const response = await fetchFn(pageUrl, { kind: 'page' });
          if (response?.html) {
            const pageDoc = parser.parseFromString(response.html, 'text/html');
            const before = extractor.getResults();
            extractor.scanAdditionalPage(pageDoc, pageUrl, response.html);
            earlyExitState = LeadExtractor.updateEarlyExitState(
              pageUrl, earlyExitState, before, extractor.getResults(),
            );
            if (!skipEarlyExit && LeadExtractor.shouldEarlyExitCrawl(earlyExitState)) {
              earlyExitReached = true;
              discoveryPending = false;
            }
            if (!earlyExitReached && scorePageUrl(pageUrl) >= 6 && l2Queue.length < l2CollectCap) {
              pageDoc.querySelectorAll('a[href]').forEach(a => {
                try {
                  const abs = normalizeUrl(new URL(a.getAttribute('href'), pageUrl).href);
                  if (abs.startsWith(origin) && !seenUrls.has(abs) && scorePageUrl(abs) >= 4
                      && l2Queue.length < l2CollectCap) {
                    seenUrls.add(abs);
                    l2Queue.push(abs);
                  }
                } catch (_) {}
              });
            }
          }
        } catch (_) {}
        doneCount++;
      }));

      queueIndex = batchEnd;
      emitProgress('multipage', {
        pagesScanned: 1 + doneCount,
        pageTotalEstimate,
      });
    }

    const pagesScanned = queueIndex;
    const l2Cap = getScanL2Cap(maxAdditional, pagesScanned);
    const l2ToScan = l2Queue.slice(0, l2Cap);
    let l2Done = 0;

    if (l2ToScan.length > 0 && !abortCheck() && !earlyExitReached) {
      const l2Total = 1 + pagesScanned + l2ToScan.length;
      for (let i = 0; i < l2ToScan.length && !abortCheck(); i += pageConcurrency) {
        const batch = l2ToScan.slice(i, i + pageConcurrency);
        await Promise.allSettled(batch.map(async pageUrl => {
          try {
            const response = await fetchFn(pageUrl, { kind: 'page' });
            if (response?.html) {
              const pageDoc = parser.parseFromString(response.html, 'text/html');
              extractor.scanAdditionalPage(pageDoc, pageUrl, response.html);
            }
          } catch (_) {}
        }));
        l2Done += batch.length;
        emitProgress('l2', {
          pagesScanned: 1 + pagesScanned + l2Done,
          pageTotalEstimate: l2Total,
        });
      }
    }

    return {
      results: extractor.getResults(),
      relevantPages,
      pagesScanned: 1 + pagesScanned + l2Done,
      additionalPagesScanned: pagesScanned + l2Done,
    };
  }

  /**
   * Re-scan contact/about pages only (Faza 7.12 — shared by Scan Page + Bulk CSV).
   * @param {string} sourceUrl
   * @param {string[]} contactUrls
   * @param {LeadExtractor} extractor — seeded with existing card contacts
   * @param {Function} fetchFn
   * @param {object} [opts]
   */
  static async crawlContactPagesOnly(sourceUrl, contactUrls, extractor, fetchFn, opts = {}) {
    const { abortCheck = () => false, onProgress = null } = opts;
    const parser = typeof DOMParser !== 'undefined' ? new DOMParser() : null;
    if (!parser || !contactUrls?.length) {
      return { results: extractor.getResults(), contactPages: contactUrls || [], pagesScanned: 0 };
    }

    let done = 0;
    const reachable = [];
    for (const pageUrl of contactUrls) {
      if (abortCheck()) break;
      try {
        const response = await fetchFn(pageUrl, { kind: 'page' });
        if (response?.html && !(response.status >= 400)) {
          const pageDoc = parser.parseFromString(response.html, 'text/html');
          extractor.scanAdditionalPage(pageDoc, pageUrl, response.html);
          reachable.push(pageUrl);
        }
      } catch (_) {}
      done++;
      if (onProgress) {
        onProgress({
          phase: 'contact',
          pagesScanned: done,
          pageTotalEstimate: contactUrls.length,
          results: extractor.getResults(),
        });
      }
    }

    return {
      results: extractor.getResults(),
      contactPages: reachable.length ? reachable : contactUrls,
      pagesScanned: reachable.length,
    };
  }

  static async discoverAllPages(originUrl, fetchFn, maxPages = 150, options = {}) {
    const { homeHtml, relevantPages = [], useDiscoveryCache = true } = options;
    let origin;
    let hostname = '';
    try {
      const parsed = new URL(originUrl);
      origin = parsed.origin;
      hostname = parsed.hostname;
    } catch (_) {
      return [];
    }

    if (useDiscoveryCache) {
      const cached = await LeadExtractor.getCachedDiscoveryPages(hostname);
      if (cached) return cached.slice(0, maxPages);
    }

    const found  = new Set();
    const parser = new DOMParser();

    const ASSET_RE = /\.(pdf|jpg|jpeg|png|gif|svg|webp|ico|bmp|tiff|css|js|xml|gz|tar|zip|mp4|mp3|wav|ogg|flac|avi|mov|wmv|mkv|woff|woff2|ttf|eot|otf|doc|docx|xls|xlsx|ppt|pptx|feed|rss|atom)(\?|#|$)/i;

    const addUrl = (href, base) => {
      if (!href || typeof href !== 'string') return;
      try {
        const abs   = new URL(href.trim(), base).href;
        const clean = abs.split('#')[0].replace(/\/$/, ''); // strip fragment + trailing slash
        const orig  = originUrl.replace(/\/$/, '');
        if (!clean.startsWith(origin)) return;
        if (ASSET_RE.test(clean))      return;
        if (clean === orig || clean === origin) return;
        found.add(clean);
      } catch (_) {}
    };

    // ── 1. sitemap.xml — try both common locations ──────────
    const sitemapUrls = [origin + '/sitemap.xml', origin + '/sitemap_index.xml', origin + '/sitemap-index.xml'];
    for (const sitemapUrl of sitemapUrls) {
      try {
        const sitemapResp = await fetchFn(sitemapUrl, { kind: 'probe' });
        if (!sitemapResp?.html || !sitemapResp.html.includes('<')) continue;
        const xmlDoc  = parser.parseFromString(sitemapResp.html, 'text/xml');
        const subLocs = xmlDoc.querySelectorAll('sitemap loc');
        if (subLocs.length > 0) {
          // Sitemap index — fetch sub-sitemaps in parallel (up to 10)
          const subUrls = Array.from(subLocs).slice(0, 10).map(el => el.textContent?.trim()).filter(Boolean);
          await Promise.allSettled(subUrls.map(async subUrl => {
            try {
              const subResp = await fetchFn(subUrl, { kind: 'probe' });
              if (subResp?.html) {
                const subDoc = parser.parseFromString(subResp.html, 'text/xml');
                subDoc.querySelectorAll('url loc').forEach(loc => addUrl(loc.textContent, origin));
              }
            } catch (_) {}
          }));
        } else {
          xmlDoc.querySelectorAll('url loc').forEach(loc => addUrl(loc.textContent, origin));
        }
        if (found.size > 0) break; // got results from this sitemap
      } catch (_) {}
    }

    // ── 2. robots.txt → Sitemap: directive ─────────────────
    try {
      const robotsResp = await fetchFn(origin + '/robots.txt', { kind: 'probe' });
      if (robotsResp?.html) {
        const matches = [...robotsResp.html.matchAll(/^Sitemap:\s*(.+)$/gim)];
        await Promise.allSettled(matches.slice(0, 5).map(async m => {
          const altUrl = m[1].trim();
          if (!altUrl) return;
          try {
            const altResp = await fetchFn(altUrl, { kind: 'probe' });
            if (altResp?.html) {
              const xmlDoc = parser.parseFromString(altResp.html, 'text/xml');
              xmlDoc.querySelectorAll('url loc').forEach(loc => addUrl(loc.textContent, origin));
            }
          } catch (_) {}
        }));
      }
    } catch (_) {}

    // ── 3. Link extraction from homepage — ALWAYS runs ─────
    // (not a fallback — contact pages may not be in sitemaps)
    // Caller may pass homeHtml to skip a duplicate fetch of originUrl.
    try {
      let html = homeHtml;
      if (!html) {
        const homeResp = await fetchFn(originUrl, { kind: 'page' });
        html = homeResp?.html;
      }
      if (html) {
        const doc = parser.parseFromString(html, 'text/html');
        doc.querySelectorAll('a[href]').forEach(a => addUrl(a.getAttribute('href'), originUrl));
      }
    } catch (_) {}

    // ── 4. Probe high-value paths — only when sitemap + homepage links found nothing ──
    const normalizeUrl = u => {
      try { return String(u).split('#')[0].replace(/\/$/, ''); } catch (_) { return String(u); }
    };
    const knownUrls = new Set([
      ...found,
      ...relevantPages.map(normalizeUrl),
    ]);

    const probeTargets = [];
    if (found.size === 0) {
      for (const { path, keywords } of FALLBACK_PROBE_PATHS) {
        const u = origin + path;
        if (found.has(u)) continue;
        if (LeadExtractor._probeCategoryKnown(knownUrls, keywords)) continue;
        probeTargets.push(u);
      }
    }

    await Promise.allSettled(probeTargets.map(async probeUrl => {
      try {
        const resp = await fetchFn(probeUrl, { kind: 'probe' });
        // If server returned HTML (not 404), add and crawl its links too
        if (resp?.html && resp.status !== 404 && resp.html.length > 500) {
          found.add(probeUrl);
          const doc = parser.parseFromString(resp.html, 'text/html');
          // Also add links found on this high-value page (shallow BFS level 2)
          doc.querySelectorAll('a[href]').forEach(a => addUrl(a.getAttribute('href'), probeUrl));
        }
      } catch (_) {}
    }));

    // ── Sort: multi-level relevance scoring ─────────────────
    const arr = Array.from(found);
    arr.sort((a, b) => LeadExtractor.scorePageUrl(b) - LeadExtractor.scorePageUrl(a));

    const result = arr.slice(0, maxPages);
    if (useDiscoveryCache) {
      await LeadExtractor.setCachedDiscoveryPages(hostname, result);
    }
    return result;
  }


  // ───────────────────────────────────────────────────────────
  // DOMAIN BLACKLIST
  // ───────────────────────────────────────────────────────────
  _isBlacklisted(email) {
    const lower = email.toLowerCase();
    const [local, domain] = lower.split('@');
    if (!domain) return false;

    return this.blacklist.some(entry => {
      const e = entry.toLowerCase();
      if (e.includes('@')) return lower === e || lower.startsWith(e);
      // Match full domain
      if (domain === e || domain.endsWith('.' + e)) return true;
      // Match local prefix (noreply, donotreply, no-reply)
      if (local === e) return true;
      return false;
    });
  }


  // ───────────────────────────────────────────────────────────
  // VALIDATION
  // ───────────────────────────────────────────────────────────
  _isValidEmail(email) {
    if (!email || typeof email !== 'string') return false;
    const normalized = LeadExtractor.normalizeEmailAddress(email);
    if (!normalized) return false;
    email = normalized;
    const i = email.lastIndexOf('@');
    if (i < 1) return false;
    const local  = email.slice(0, i);
    const domain = email.slice(i + 1);
    if (local.length > 64 || domain.length > 255) return false;
    if (local.startsWith('.') || local.endsWith('.')) return false;
    if (domain.startsWith('.') || domain.endsWith('.')) return false;
    if (!domain.includes('.')) return false;
    const tld = domain.split('.').pop();
    if (tld.length < 2 || tld.length > 18) return false;
    // Must not be all-numeric tld
    if (/^\d+$/.test(tld)) return false;
    // Reject file-extension TLDs (e.g. asset-2@2x.png, logo@site.svg)
    const FILE_EXT_TLDS = new Set(['png','jpg','jpeg','gif','svg','webp','ico','bmp','tiff','pdf','zip','js','css','html','htm','xml','json','php','mp4','mp3','wav','doc','docx','xls','xlsx','txt','csv','woff','woff2','ttf','otf']);
    if (FILE_EXT_TLDS.has(tld.toLowerCase())) return false;
    // Must contain only printable ASCII — rejects garbled Cloudflare decodes
    // that produce control chars or high-byte Unicode sequences
    if (!/^[\x21-\x7E]+$/.test(email)) return false;
    // Reject local parts that look like raw hex/hash values (e.g. garbled
    // Cloudflare tokens like "605a7baede84" — real emails never look like this)
    if (/^[0-9a-f]{10,}$/i.test(local)) return false;
    // Reject file-extension false positives: e.g. "image.png@domain.com"
    if (/\.(png|jpe?g|gif|svg|webp|pdf|zip|js|css|php|woff2?)$/i.test(local)) return false;
    // Reject local parts with embedded phone numbers (e.g. "specialist0771.493.775lavinia")
    if (/\d{3,}\.\d{3}/.test(local)) return false;
    // Reject local parts that START with digits + letters (phone/zip concat artifact)
    // e.g. "9800info", "10022212-486-9800info", "2124869800info"
    if (/^\d{3,}[-.\d]*[a-zA-Z]/.test(local)) return false;
    // Reject local parts that are pure long digit strings (zip/phone bleeding in)
    if (/^\d{5,}/.test(local)) return false;
    // Reject TLDs that look like a known short TLD + extra letters glued on
    // e.g. "comlong", "comfrequently", "netinfo", "orgteam"
    // Real TLDs longer than 6 chars do exist (.museum, .travel) but they do NOT
    // start with "com", "net", "org", etc. — those are always exactly 2-4 chars.
    if (tld.length > 6 && /^(?:com|net|org|edu|gov|biz|int|mil|arpa)/.test(tld)) return false;
    // Strict TLD validation — reject fabricated TLDs
    const tldLow = tld.toLowerCase();
    if (LeadExtractor.isPunycodeLabel(tldLow)) {
      // IDN TLD encoded as xn-- (e.g. .中国 → xn--fiqs8s)
    } else if (tldLow.length === 2) {
      if (!VALID_CC_TLDS.has(tldLow)) return false;
    } else if (tldLow.length >= 4) {
      if (!VALID_LONG_TLDS.has(tldLow)) return false;
    }
    // Reject domains where any label (except TLD) contains phone-like digit runs
    const domainLabels = domain.split('.');
    for (let i = 0; i < domainLabels.length - 1; i++) {
      if (/\d{3}/.test(domainLabels[i])) return false;
    }
    return true;
  }


  // ───────────────────────────────────────────────────────────
  // INTERNAL: ingest a text blob (regex + obfuscation)
  // ───────────────────────────────────────────────────────────
  _ingestText(text, source) {
    if (!text) return;
    text = LeadExtractor.normalizeHomoglyphText(
      LeadExtractor.stripZeroWidthChars(LeadExtractor.decodeHtmlEntities(text))
    );
    // Plain email regex
    const m = text.match(EMAIL_RE) || [];
    m.forEach(e => this._addEmail(e, source));
    // Phone extraction
    this._extractPhonesFromText(text, source);
    // Obfuscated variants
    this._scanObfuscated(text, source);
  }


  // ───────────────────────────────────────────────────────────
  // INTERNAL: add an email to the deduplicated map
  // ───────────────────────────────────────────────────────────
  _addEmail(raw, source) {
    if (!raw) return;
    let clean = LeadExtractor.stripZeroWidthChars(
      LeadExtractor.decodeHtmlEntities(raw.trim())
    ).toLowerCase().replace(/^mailto:/i, '').replace(/[.,;:]+$/, '');
    // URL-decode percent-encoded sequences (e.g. %20 from mailto hrefs or data attributes)
    if (/%[0-9a-fA-F]{2}/.test(clean)) {
      try { clean = decodeURIComponent(clean).trim(); } catch (_) {}
    }
    clean = LeadExtractor.stripZeroWidthChars(clean);
    // Strip embedded phone numbers from local part
    // e.g. "specialist0771.493.775lavinia.doroftei@ozono.ro" → "lavinia.doroftei@ozono.ro"
    const _atIdx = clean.indexOf('@');
    if (_atIdx > 0) {
      const _local = LeadExtractor.normalizeEmailLocalPart(clean.slice(0, _atIdx));
      clean = _local + clean.slice(_atIdx);
      const _stripped = _local.replace(/^[a-zA-Z]*\d{4}[\d.]{5,}([a-zA-Z][a-zA-Z0-9._+-]*)$/, '$1');
      if (_stripped !== _local && _stripped.length > 0) clean = _stripped + clean.slice(_atIdx);
    }
    const normalizedAddr = LeadExtractor.normalizeEmailAddress(clean);
    if (normalizedAddr) clean = normalizedAddr;
    if (!this._isValidEmail(clean)) return;
    if (this._isBlacklisted(clean)) return;
    if (this._emails.has(clean)) return; // exact duplicate

    this._emails.set(clean, {
      email:              clean,
      source,
      sourceUrl:          this.sourceUrl,
      sourceType:         _mapSourceType(source),
      verificationStatus: 'unverified',
      feedbackStatus:     null,
      dateExtracted:      new Date().toISOString()
    });
  }


  // ───────────────────────────────────────────────────────────
  // INTERNAL: canonical phone key for deduplication
  // Normalises +40752667733 and 0752667733 to the same key so
  // both formats of the same Romanian number are deduped correctly.
  // ───────────────────────────────────────────────────────────
  _canonicalPhoneKey(phone) {
    const e164 = this._normalizePhone(phone);
    if (e164) return e164;
    // Last-resort key when libphonenumber cannot parse (should be rare)
    const digits = String(phone).replace(/[^\d+]/g, '');
    return digits || phone;
  }

  // ───────────────────────────────────────────────────────────
  // INTERNAL: add a phone to the deduplicated map
  // ───────────────────────────────────────────────────────────
  _addPhone(raw, source = 'text') {
    this._addPhoneEntry(raw, this._phones, null, source);
  }

  _addFax(raw, source = 'text') {
    this._addPhoneEntry(raw, this._faxes, 'fax', source);
  }

  _addPhoneEntry(raw, map, kind, source = 'text') {
    if (!raw) return;
    let clean = raw.trim();
    if (/%[0-9a-fA-F]{2}/.test(clean)) {
      try { clean = decodeURIComponent(clean).trim(); } catch (_) { clean = raw.trim(); }
    }
    if (clean.length < 7) return;
    const digitsOnly = clean.replace(/[^\d]/g, '');
    if (digitsOnly.length < 7) return;
    if (/^1?[2-9]\d{2}555\d{4}$/.test(digitsOnly)) return;

    const score = LeadExtractor.phoneSourceScore(source);
    if (
      score < LeadExtractor.PHONE_LOW_CONFIDENCE_THRESHOLD &&
      LeadExtractor.looksLikePhoneFalsePositive(clean, source)
    ) {
      return;
    }

    const parsed = this._parsePhone(clean);
    if (!parsed) return;

    const { e164, extension } = parsed;
    const existing = map.get(e164);
    if (existing) {
      if (score > (existing.sourceScore || 0)) {
        existing.source = source;
        existing.sourceScore = score;
      }
      if (extension && !existing.extension) existing.extension = extension;
      return;
    }

    const entry = {
      phone:         e164,
      source,
      sourceScore:   score,
      sourceUrl:     this.sourceUrl,
      dateExtracted: new Date().toISOString(),
    };
    if (extension) entry.extension = extension;
    if (kind) entry.kind = kind;
    map.set(e164, entry);
    if (kind === 'fax') this._phones.delete(e164);
  }


  // ───────────────────────────────────────────────────────────
  // 15. EMBEDDED JSON DATA — Next.js, Gatsby, Squarespace, Wix,
  //     WordPress REST inline, and any <script type="application/json">
  //     Many "JS-rendered" sites embed ALL their data in script tags
  //     as JSON. We parse every one and walk it recursively.
  // ───────────────────────────────────────────────────────────
  _scanEmbeddedJsonData(doc) {
    // Keys whose values are likely phones / emails / social URLs
    const PHONE_KEYS   = new Set(['phone','telephone','mobile','phonenumber','phone_number','tel','contact_phone','phone1','phone2','phoneMain','phoneAlt','mainPhone','altPhone','workPhone','cellPhone','homePhone','mobilePhone']);
    const FAX_KEYS     = new Set(['fax','faxnumber','fax_number']);
    const EMAIL_KEYS   = new Set(['email','mail','emailAddress','email_address','contactEmail','contact_email','email1','email2','emailMain','emailAlt','mainEmail','replyTo','reply_to','from']);
    const SOCIAL_KEYS  = new Set(['facebook','instagram','twitter','linkedin','tiktok','youtube','pinterest','snapchat','whatsapp','telegram','yelp','tripadvisor','social','socialUrl','social_url','profileUrl','profile_url']);
    const SOCIAL_HINTS = /facebook|instagram|twitter|linkedin|tiktok|youtube|pinterest|snapchat|whatsapp|telegram|yelp|tripadvisor|bsky\.app|threads\.net/i;

    const _walkJson = (val, depth) => {
      if (depth > 12 || val === null || val === undefined) return;
      if (typeof val === 'string') {
        // Only ingest as email if the string is short and looks like a real email
        // (not a long description that happens to contain an @)
        if (val.includes('@') && val.length < 120 && !val.includes('\n')) {
          this._ingestText(val, 'json-data');
        }
        if (/^tel:/i.test(val)) this._addPhone(val.replace(/^tel:/i, '').trim(), 'json-data');
        if (/wa\.me\/(\+?[\d]{6,15})/.test(val)) {
          const wm = val.match(/wa\.me\/(\+?[\d]{6,15})/);
          if (wm) this._addPhone(wm[1], 'whatsapp');
        }
        if (SOCIAL_HINTS.test(val) && val.startsWith('http')) {
          // Run through full PLATFORMS list without touching the live DOM
          try {
            const fake = doc.createElement('a');
            fake.setAttribute('href', val);
            this._scanSocialLinks({ querySelectorAll: sel => sel === 'a[href]' ? [fake] : [] });
          } catch (_) {}
          this._addSocialFromUrl(val);
        }
        return;
      }
      if (Array.isArray(val)) { val.forEach(v => _walkJson(v, depth + 1)); return; }
      if (typeof val === 'object') {
        for (const [k, v] of Object.entries(val)) {
          const kl = k.toLowerCase().replace(/[_\-\s]/g, '');
          if (typeof v === 'string' && v) {
            if (FAX_KEYS.has(kl))    { this._addFax(v); }
            else if (PHONE_KEYS.has(kl)) { this._addPhone(v, 'json-data'); }
            if (EMAIL_KEYS.has(kl))  { this._ingestText(v, 'json-data'); }
            if (SOCIAL_KEYS.has(kl)) { this._addSocialFromUrl(v); }
          }
          _walkJson(v, depth + 1);
        }
      }
    };

    // ── Collect all script tag text blocks ────────────────
    const scripts = Array.from(doc.querySelectorAll('script'));
    const jsonBlocks = new Set();

    scripts.forEach(s => {
      const t = (s.textContent || '').trim();
      if (!t || t.length < 10) return;
      const type = (s.getAttribute('type') || '').toLowerCase();

      // a) Explicit JSON script tags (Next.js __NEXT_DATA__, JSON-LD, custom)
      if (type === 'application/json' || type === 'application/ld+json') {
        jsonBlocks.add(t);
        return;
      }

      // b) Inline JS — extract JSON-like blobs:
      //    var X = {...};  /  window.X = {...};  /  self.__D = {...};
      const assignRe = /(?:var|let|const|window|self)\s*\.\s*[\w$]+\s*=\s*(\{[\s\S]{20,}?\})\s*;?\s*(?:\/\/|\/\*|$)/g;
      let am;
      while ((am = assignRe.exec(t)) !== null) {
        jsonBlocks.add(am[1]);
      }

      // c) JSON arrays assigned to variables
      const arrRe = /(?:var|let|const|window|self)\s*\.\s*[\w$]+\s*=\s*(\[[\s\S]{10,}?\])\s*;/g;
      while ((am = arrRe.exec(t)) !== null) {
        jsonBlocks.add(am[1]);
      }

      // d) Direct social URL strings in any script
      const urlRe = /https?:\/\/(?:www\.|m\.)?(?:facebook|fb|instagram|twitter|x|linkedin|tiktok|youtube|pinterest|yelp|tripadvisor)\.com\/[^\s'"<>\\]{2,80}/gi;
      let um;
      while ((um = urlRe.exec(t)) !== null) {
        this._addSocialFromUrl(um[0].replace(/['")\]};,]+$/, ''));
      }

      // e) Tel / email strings in script
      const telRe = /["']tel:(\+?[\d\s\-().]{6,20})["']/g;
      while ((am = telRe.exec(t)) !== null) this._addPhone(am[1], 'javascript');

      const mailRe = /["']mailto:([a-zA-Z0-9._%+\-]{1,64}@[a-zA-Z0-9.\-]{1,255}\.[a-zA-Z]{2,18})["']/g;
      while ((am = mailRe.exec(t)) !== null) this._addEmail(am[1], 'javascript-mailto');
    });

    // ── Parse each JSON block ─────────────────────────────
    for (const block of jsonBlocks) {
      try {
        const parsed = JSON.parse(block);
        _walkJson(parsed, 0);
      } catch (_) {
        // Malformed JSON — try a lighter regex pass for phones & emails
        const m = block.match(EMAIL_RE) || [];
        m.forEach(e => this._addEmail(e, 'json-fragment'));
        const telM = block.match(/"(\+1[2-9]\d{9}|(?:\+[2-9]\d{8,14}))"/g) || [];
        telM.forEach(p => this._addPhone(p.replace(/"/g, ''), 'javascript'));
      }
    }
  }

  /** Add a social link from a raw URL string (called from JSON walker). */
  _addSocialFromUrl(url) {
    if (!url || typeof url !== 'string') return;
    let clean;
    try { clean = new URL(url).href; } catch (_) { return; }
    if (LeadExtractor.isSocialShareIntentUrl(clean)) return;
    // Reuse the PLATFORMS list from _scanSocialLinks by checking against known domains
    const QUICK = [
      { key: 'facebook',  label: 'Facebook',  re: /(?:facebook|fb)\.com\/(?:(?:profile\.php\?id=\d{5,20})|(?!sharer|share\/|dialog\/|plugins\/)[a-zA-Z0-9._%+\-]+)/i },
      { key: 'instagram', label: 'Instagram', re: /instagram\.com\/(?!p\/|reel\/|explore\/)([a-zA-Z0-9_.]{1,30})/i },
      { key: 'twitter',   label: 'Twitter/X', re: /(?:twitter|x)\.com(?!\/(?:intent|share|home|search|hashtag|i|compose|login|signup|oauth)(?:\/|$))\/([a-zA-Z0-9_]{1,50})/i },
      { key: 'linkedin',  label: 'LinkedIn',  re: /linkedin\.com\/(?:company|in|school)\/([a-zA-Z0-9\-_.]+)/i },
      { key: 'tiktok',    label: 'TikTok',    re: /tiktok\.com\/@?([a-zA-Z0-9_.]{1,50})/i },
      { key: 'youtube',   label: 'YouTube',   re: /youtube\.com\/(?:@|channel\/|user\/|c\/)([a-zA-Z0-9\-_]+)/i },
      { key: 'pinterest', label: 'Pinterest', re: /pinterest\.[a-z.]+\/(?!pin\/|search\/|ideas\/|explore\/|settings\/|_\/)([a-zA-Z0-9_]+)/i },
      { key: 'yelp',      label: 'Yelp',      re: /yelp\.com\/biz\/([a-zA-Z0-9\-_]+)/i },
      { key: 'whatsapp',  label: 'WhatsApp',  re: /(?:wa\.me|whatsapp\.com)/i },
      { key: 'telegram',  label: 'Telegram',  re: /(?:t\.me|telegram\.me)\/([a-zA-Z0-9_]+)/i },
    ];
    for (const { key, label, re } of QUICK) {
      if (re.test(clean)) {
        const canonical = this._canonicalSocialUrl(clean);
        if (!canonical) return;
        const storageKey = key === 'linkedin'
          ? (LeadExtractor.linkedinStorageKeyFromUrl(canonical) || 'linkedin_other')
          : key;
        if (!this._socialLinks.has(storageKey)) {
          this._socialLinks.set(storageKey, { platform: label, url: canonical });
        }
        return;
      }
    }
  }

  // ───────────────────────────────────────────────────────────
  // 16. RAW HTML TEXT SCAN — scan the raw HTML source string for
  //     social URLs and phones that might be invisible in the DOM
  //     (e.g. inside style attributes, encoded HTML entities, etc.)
  // ───────────────────────────────────────────────────────────
  _scanRawHtml(html) {
    if (!html || typeof html !== 'string') return;

    // ── Social URLs anywhere in the raw HTML source ───────
    const FB_PROFILE_RE = /https?:\/\/(?:www\.|m\.|web\.)?(?:facebook|fb)\.com\/profile\.php\?id=\d{5,20}/gi;
    let fbM;
    while ((fbM = FB_PROFILE_RE.exec(html)) !== null) {
      this._addSocialFromUrl(fbM[0].replace(/\\u002F/g, '/'));
    }
    const SOCIAL_RE = /https?:\/\/(?:www\.|m\.|web\.)?(?:facebook|fb|instagram|twitter|x|linkedin|tiktok|youtube|pinterest|snapchat|yelp|tripadvisor)\.com\/[^\s'"<>&?#\\]{2,80}/gi;
    let sm;
    while ((sm = SOCIAL_RE.exec(html)) !== null) {
      const url = sm[0].replace(/['"<>&\\/]+$/, '').replace(/\\u002F/g, '/');
      if (/profile\.php$/i.test(url)) continue;
      this._addSocialFromUrl(url);
    }

    // ── tel: links in any attribute or JSON value ─────────
    const telRe = /["' >]tel:(\+?[\d\s\-(). ]{6,20})["'<]/gi;
    let tm;
    while ((tm = telRe.exec(html)) !== null) {
      this._addPhone(tm[1].trim(), 'raw-html-tel');
    }

    // ── mailto: links — any context (href, data-*, JSON, onclick) ─
    const mailRe = /mailto:([a-zA-Z0-9._%+\-]{1,64}@[a-zA-Z0-9.\-]{1,255}\.[a-zA-Z]{2,18})/gi;
    let mm;
    while ((mm = mailRe.exec(html)) !== null) {
      this._addEmail(mm[1], 'raw-html-mailto');
    }

    // ── Emails in JSON/JS string literals (data props, next.js, API responses) ─
    // Only match when email is inside quotes — avoids false positives from free text
    const jsonMailRe = /["']([a-zA-Z0-9._%+\-]{1,64}@[a-zA-Z0-9.\-]{2,255}\.[a-zA-Z]{2,18})["']/g;
    let jm;
    while ((jm = jsonMailRe.exec(html)) !== null) {
      this._addEmail(jm[1], 'raw-html-json');
    }

    // ── Phones in JSON string literals — international + common local ─
    // Only match when phone is inside quotes to avoid false positives
    const jsonTelRe = /["'](\+\d{1,3}[\s\-.]?[\d\s\-.()]{6,18}\d)["']/g;
    let jt;
    while ((jt = jsonTelRe.exec(html)) !== null) {
      this._addPhone(jt[1].trim(), 'raw-html-json');
    }

    // ── itemprop="telephone" content in raw HTML ──────────
    const itemTelRe = /itemprop=["']telephone["'][^>]*content=["']([^"']+)["']/gi;
    let it;
    while ((it = itemTelRe.exec(html)) !== null) {
      this._addPhone(it[1].trim(), 'raw-html-itemprop');
    }
    // Also reversed attribute order
    const itemTelRe2 = /content=["']([^"']+)["'][^>]*itemprop=["']telephone["']/gi;
    let it2;
    while ((it2 = itemTelRe2.exec(html)) !== null) {
      this._addPhone(it2[1].trim(), 'raw-html-itemprop');
    }
  }

  // ───────────────────────────────────────────────────────────
  // 17. LOCALE DETECTION — geo.country, og:locale territory only
  //     Returns ISO-3166 two-letter country code (lowercase) or ''.
  //     html[lang] is language, not country — TLD fallback in _defaultPhoneCountry.
  // ───────────────────────────────────────────────────────────
  _detectLocale(doc) {
    try {
      // geo.country meta tag (most explicit)
      const geo = (doc.querySelector('meta[name="geo.country"]')?.getAttribute('content') || '').trim().toLowerCase().slice(0, 2);
      if (/^[a-z]{2}$/.test(geo)) return geo;

      // og:locale — only when territory is explicit: "language_TERRITORY" (en_US, ro_RO)
      const ogRaw = (doc.querySelector('meta[property="og:locale"]')?.getAttribute('content') || '').trim().toLowerCase();
      if (ogRaw) {
        const parts = ogRaw.replace('-', '_').split('_');
        if (parts.length >= 2) {
          const country = parts[1].slice(0, 2);
          if (/^[a-z]{2}$/.test(country)) return country;
        }
      }
    } catch (_) {}
    return '';
  }


  // ───────────────────────────────────────────────────────────
  // 18. SCHEMA.ORG DEEP EXTRACTION — JSON-LD person/org entities
  //     Supplements _scanEmbeddedJsonData with type-aware traversal:
  //     extracts contactPoint.telephone, employee.email, founder.email,
  //     and stores Person {name, jobTitle} for _personsByEmail.
  // ───────────────────────────────────────────────────────────
  _scanSchemaOrg(doc) {
    const _processNode = (node, depth) => {
      if (!node || depth > 8) return;

      const items = Array.isArray(node) ? node : [node];
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;

        // Recurse @graph
        if (item['@graph']) _processNode(item['@graph'], depth + 1);

        const rawType = item['@type'] || '';
        const type = (Array.isArray(rawType) ? rawType[0] : rawType).toLowerCase().replace(/[^a-z]/g, '');

        const tel = item.telephone;
        if (tel) {
          (Array.isArray(tel) ? tel : [tel]).forEach(t => {
            if (typeof t === 'string' && t) this._addPhone(t, 'schema-org');
          });
        }
        const fax = item.faxNumber || item.fax;
        if (fax) {
          (Array.isArray(fax) ? fax : [fax]).forEach(t => {
            if (typeof t === 'string' && t) this._addFax(t);
          });
        }

        // Extract email from any entity
        const emailVal = item.email;
        if (emailVal) {
          (Array.isArray(emailVal) ? emailVal : [emailVal]).forEach(e => {
            if (typeof e === 'string' && e) this._addEmail(e, 'schema-org');
          });
        }

        // Extract physical address from business entities (first found wins)
        const BIZ_ADDR_TYPES = new Set([
          'localbusiness','organization','restaurant','store','hotel','cafe','bar',
          'medicalclinic','dentist','attorney','gym','salon','bakery','school',
          'museum','library','foodestablishment','automotivebusiness','lodgingbusiness',
          'sportsactivitylocation','beautysalon','laundry','realestateclinic',
        ]);
        if (BIZ_ADDR_TYPES.has(type) && !this._address) {
          const addr = item.address;
          if (addr) {
            let formatted = '';
            if (typeof addr === 'string') {
              formatted = addr.trim();
            } else if (typeof addr === 'object') {
              const parts = [
                addr.streetAddress,
                addr.addressLocality,
                addr.addressRegion,
                addr.postalCode,
              ].filter(x => typeof x === 'string' && x.trim()).map(x => x.trim());
              formatted = parts.join(', ');
            }
            if (formatted && formatted.length < 200) this._address = formatted;
          }
        }

        // Person entity — store name + jobTitle for later association
        if (type === 'person') {
          const nameStr = item.name || [item.givenName, item.familyName].filter(Boolean).join(' ').trim();
          const titleStr = typeof item.jobTitle === 'string' ? item.jobTitle.trim() : '';
          const emailStr = typeof emailVal === 'string' ? emailVal.trim().toLowerCase() : '';
          if (nameStr && emailStr && nameStr.length < 80 && !this._personsByEmail.has(emailStr)) {
            this._personsByEmail.set(emailStr, { name: nameStr, title: titleStr });
          }
        }

        // Recurse into nested contact-bearing properties
        for (const key of ['contactPoint', 'contactPoints', 'employee', 'employees',
                            'founder', 'member', 'members', 'department',
                            'subOrganization', 'location', 'address', 'worksFor']) {
          const val = item[key];
          if (val) _processNode(val, depth + 1);
        }
      }
    };

    doc.querySelectorAll('script[type="application/ld+json"]').forEach(s => {
      try { _processNode(JSON.parse(s.textContent), 0); } catch (_) {}
    });
  }


  // ───────────────────────────────────────────────────────────
  // 19. vCARD / hCARD MICROFORMAT — class="vcard", class="h-card"
  //     Common in WordPress (All in One SEO, Yoast), Squarespace,
  //     and hand-coded business sites using Microformats1/2.
  // ───────────────────────────────────────────────────────────
  _scanVcard(doc) {
    const VCARD_SEL = '.vcard, .h-card, .hcard, [class*="vcard"], [class*="h-card"], [itemtype*="Person"]';
    try {
      doc.querySelectorAll(VCARD_SEL).forEach(card => {
        // Phone
        const telEl = card.querySelector('.tel, .p-tel, [class*="tel"], a[href^="tel:"]');
        if (telEl) {
          const v = (telEl.getAttribute('href') || telEl.textContent || '').replace(/^tel:/i, '').trim();
          if (v) this._addPhone(v, 'vcard');
        }

        // Email
        const emailEl = card.querySelector('.email, .u-email, [class*="email"], a[href^="mailto:"]');
        let emailStr = '';
        if (emailEl) {
          emailStr = (emailEl.getAttribute('href') || emailEl.textContent || '').replace(/^mailto:/i, '').split('?')[0].trim().toLowerCase();
          if (emailStr) this._addEmail(emailStr, 'vcard');
        }

        // Name + title → store in _personsByEmail
        const nameEl  = card.querySelector('.fn, .p-name, [class*="fn"], [class*="p-name"]');
        const titleEl = card.querySelector('.title, .role, .p-job-title, [class*="role"], [class*="position"]');
        const name  = nameEl?.textContent?.trim();
        const title = titleEl?.textContent?.trim();
        if (name && emailStr && !this._personsByEmail.has(emailStr) && name.length < 80) {
          this._personsByEmail.set(emailStr, { name, title: title || '' });
        }
      });
    } catch (_) {}
  }


  // ───────────────────────────────────────────────────────────
  // 20. PERSON CONTEXT — scan team/staff/bio card grids for
  //     name + job-title associated with each extracted email.
  //     Runs after sync scanners so emails are already in the map.
  // ───────────────────────────────────────────────────────────
  _scanPersonContext(doc) {
    const EMAIL_RE_LOCAL = /[a-zA-Z0-9._%+\-]{1,64}@[a-zA-Z0-9.\-]{1,255}\.[a-zA-Z]{2,18}/;
    const CARD_SELECTORS = [
      '[class*="team-member"]', '[class*="team-item"]', '[class*="team-card"]',
      '[class*="staff-member"]', '[class*="staff-card"]',
      '[class*="person-card"]', '[class*="people-card"]',
      '[class*="employee"]', '[class*="colleague"]',
      '[class*="bio-card"]', '[class*="profile-card"]',
      '[class*="member-card"]', '[class*="member-item"]',
      '[itemtype*="Person"]',
    ];

    try {
      const visited = new WeakSet();
      CARD_SELECTORS.forEach(sel => {
        doc.querySelectorAll(sel).forEach(card => {
          if (visited.has(card)) return;
          visited.add(card);

          const text = card.textContent || '';
          const emailMatch = text.match(EMAIL_RE_LOCAL);
          if (!emailMatch) return;
          const email = emailMatch[0].toLowerCase().trim();
          if (!this._emails.has(email)) return; // only enrich already-extracted emails

          if (this._personsByEmail.has(email)) return; // already have context

          // Name: prefer heading elements, then elements with name-hinting classes
          const nameEl = card.querySelector(
            'h1, h2, h3, h4, h5, h6, ' +
            '[class*="name"], [class*="title"]:not([class*="job"]):not([class*="position"]):not([class*="role"])'
          );
          // Title: role / position / job title elements
          const titleEl = card.querySelector(
            '[class*="role"], [class*="position"], [class*="job-title"], ' +
            '[class*="jobtitle"], [class*="designation"], [class*="subtitle"], ' +
            'p:first-of-type'
          );

          const name  = nameEl?.textContent?.trim();
          const title = titleEl?.textContent?.trim();

          if (name && name.length > 1 && name.length < 70 && name !== title) {
            this._personsByEmail.set(email, {
              name,
              title: (title && title.length > 1 && title.length < 80) ? title : '',
            });
          }
        });
      });
    } catch (_) {}
  }


  // ───────────────────────────────────────────────────────────
  // RUN ALL SYNCHRONOUS SCANNERS
  // ───────────────────────────────────────────────────────────
  _runSyncScanners(doc, rawHtml) {
    this._scanMailtoLinks(doc);
    this._scanForms(doc);
    this._scanAttributes(doc);
    this._scanMetaPhoneTags(doc);
    this._scanFragmentedPhones(doc);
    this._scanFragmentedFaxes(doc);
    this._scanFragmentedEmails(doc);
    this._scanComments(doc);
    this._scanCloudflare(doc);
    this._scanCssObfuscation(doc);
    this._scanSvg(doc);
    this._scanInlineScripts(doc);
    this._scanEmbeddedJsonData(doc);  // JS-rendered sites (Next.js, Squarespace, Wix, etc.)
    this._scanSchemaOrg(doc);         // deep JSON-LD: contactPoint, employee, founder, Person
    this._scanVcard(doc);             // Microformats1/2: vcard, h-card
    this._scanStructuredSections(doc);
    this._scanSocialLinks(doc);
    this._scanIframes(doc);
    if (rawHtml) this._scanEmbeddedSnapshots(rawHtml);
    // Full-page plain-text walk comes last — catches anything missed above
    if (doc.body) this._scanPlainText(doc.body);
    else if (doc.documentElement) this._scanPlainText(doc.documentElement);
    // Raw HTML pass — catches data hidden in attributes / script / encoded / JSON
    if (rawHtml) this._scanRawHtml(rawHtml);
    // Stripped-text fallback — strip all HTML tags from rawHtml and run phone/email
    // regex directly on clean text. Catches numbers that DOM scanners miss when
    // the page uses server-rendered CMS, JS frameworks, or unusual markup.
    if (rawHtml) this._scanStrippedText(rawHtml);
    // Person context — must run after all email scanners so _emails map is populated
    this._scanPersonContext(doc);
  }

  // ───────────────────────────────────────────────────────────
  // STRIPPED-TEXT SCAN — remove HTML tags, then run _ingestText.
  // More aggressive than DOM walking — catches everything visible
  // in the rendered page regardless of element structure.
  // ───────────────────────────────────────────────────────────
  _scanStrippedText(html) {
    if (!html || typeof html !== 'string') return;
    // Remove script/style blocks first (avoid code false-positives)
    const stripped = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')           // strip all remaining tags
      .replace(/\s{2,}/g, ' ');           // collapse whitespace — entity decode in _ingestText
    this._ingestText(stripped, 'stripped-html');
  }


  // ───────────────────────────────────────────────────────────
  // PUBLIC: synchronous scan of current page
  // @param {Document} doc
  // @param {string}   rawHtml  — optional raw HTML string for extra passes
  // ───────────────────────────────────────────────────────────
  scanPage(doc = document, rawHtml = '') {
    this._countryCode = this._detectLocale(doc);
    this._runSyncScanners(doc, rawHtml);
    this._businessName = LeadExtractor.extractBusinessName(doc, this.sourceUrl);
    return this.getResults();
  }


  // ───────────────────────────────────────────────────────────
  // PUBLIC: full async scan (sync + PDFs + OCR)
  // @param {Document} doc
  // @param {string}   rawHtml      — optional raw HTML string for extra passes
  // @param {Function} onOcrProgress — optional (current, total) callback
  // ───────────────────────────────────────────────────────────
  async scanPageFull(doc = document, rawHtml = '', onOcrProgress = null) {
    this._runSyncScanners(doc, rawHtml);
    this._businessName = LeadExtractor.extractBusinessName(doc, this.sourceUrl);
    await this._scanPdfs(doc);
    await this._scanImagesOcr(doc, onOcrProgress);
    return this.getResults();
  }

  // ───────────────────────────────────────────────────────────
  // PUBLIC: async-only enrichment — PDFs + OCR only, no sync re-run.
  // Call this AFTER scanPage() to add OCR/PDF results without
  // repeating the sync scanners (avoids double-counting + saves time).
  // ───────────────────────────────────────────────────────────
  async scanPageAsync(doc = document, onOcrProgress = null) {
    await this._scanPdfs(doc);
    await this._scanImagesOcr(doc, onOcrProgress);
    return this.getResults();
  }


  // ───────────────────────────────────────────────────────────
  // PUBLIC: scan an additional sub-page and merge into this instance
  // Useful for multi-page scanning (contact, about, team pages).
  // ───────────────────────────────────────────────────────────
  scanAdditionalPage(doc, pageUrl, rawHtml = '') {
    const saved    = this.sourceUrl;
    this.sourceUrl = pageUrl || saved;
    this._runSyncScanners(doc, rawHtml);
    this.sourceUrl = saved;
    return this; // chainable
  }

  // ───────────────────────────────────────────────────────────
  // PUBLIC: get structured results
  // ───────────────────────────────────────────────────────────
  getResults() {
    // Post-process: remove emails whose local part is "email"/"mail" + another email's local on the same domain.
    // e.g. if both "dentiservice@yahoo.com" and "emaildentiservice@yahoo.com" exist, drop the prefixed one.
    for (const [key] of Array.from(this._emails)) {
      const at    = key.indexOf('@');
      const local = key.slice(0, at);
      const dom   = key.slice(at + 1);
      const m     = local.match(/^e?mail(.+)$/);
      if (m) {
        const stripped = m[1] + '@' + dom;
        if (this._emails.has(stripped)) this._emails.delete(key);
      }
    }

    const emails = LeadExtractor.sortEmailsByPriority(
      Array.from(this._emails.values()).map(e => {
        const person = this._personsByEmail.get(e.email);
        if (!person) return e;
        return Object.assign({}, e, {
          personName:  person.name  || '',
          personTitle: person.title || '',
        });
      })
    );
    const phones = Array.from(this._phones.values());
    const faxes = Array.from(this._faxes.values());

    return {
      emails,
      phones,
      faxes,
      socialLinks:  Array.from(this._socialLinks.values()),
      businessName: this._businessName || '',
      address:      this._address      || '',
      counts: {
        totalEmails: emails.length,
        totalPhones: phones.length,
        totalFaxes:  faxes.length,
      }
    };
  }


  // ───────────────────────────────────────────────────────────
  // STATIC: extract a human-readable business name from a page
  // Priority: og:site_name → header/nav brand text → title →
  //           H1 → domain name fallback
  // ───────────────────────────────────────────────────────────
  static extractBusinessName(doc, sourceUrl) {
    const BLOCKED = new Set([
      // Navigation / UI elements
      'home', 'menu', 'search', 'chat', 'help', 'back', 'next', 'close',
      'open', 'login', 'register', 'sign in', 'sign up', 'log in', 'log out',
      'start', 'demo', 'trial', 'buy', 'shop', 'cart', 'checkout', 'order',
      'submit', 'send', 'call', 'book', 'schedule', 'apply',
      // Third-party widgets / scripts that inject text into the DOM
      'recaptcha', 'captcha', 'cookie', 'cookies', 'gdpr', 'privacy',
      'powered by', 'loading', 'please wait', 'error', 'warning',
      // Page sections that leak into brand selectors
      'blog', 'news', 'events', 'gallery', 'services', 'products', 'team',
      'staff', 'careers', 'jobs', 'pricing', 'plans', 'faq', 'support',
      'contact', 'about', 'portfolio', 'clients', 'partners', 'awards',
      // Romanian common words
      'acasa', 'despre', 'servicii', 'contact', 'programare', 'echipa',
      'galerie', 'noutati', 'oferta', 'tarife', 'preturi', 'cariere',
      // Generic catch-all
      'home', 'index', 'welcome', 'bine ai venit', 'smile with confidence',
      'our vision your smile', 'clinica ta moderna',
    ]);

    function isValid(name) {
      if (!name || typeof name !== 'string') return false;
      const n = name.trim();
      if (n.length < 3 || n.length > 80) return false;
      const lower = n.toLowerCase().replace(/\s+/g, ' ').trim();
      if (BLOCKED.has(lower)) return false;
      // Single common-word UI terms (even capitalised like "Chat", "Menu")
      if (BLOCKED.has(lower.split(' ')[0])) return false;
      if (/^\d+$/.test(n)) return false;
      // Reject if it looks like a sentence (too many words with no brand cues)
      const words = n.split(/\s+/);
      if (words.length > 7) return false;
      return true;
    }

    function cleanText(text) {
      return (text || '').replace(/\s+/g, ' ').trim();
    }

    // 1. og:site_name — most explicit signal
    try {
      const meta = doc.querySelector('meta[property="og:site_name"], meta[name="og:site_name"]');
      const siteName = meta?.getAttribute('content');
      if (isValid(siteName)) return siteName.trim();
    } catch (_) {}

    // 2. Header / nav brand elements (logo text, navbar brand)
    const brandSelectors = [
      'header .navbar-brand', 'header .brand', 'header .logo',
      'header [class*="logo"]', 'header [class*="brand"]',
      'nav .navbar-brand', 'nav .brand', 'nav .logo',
      'nav [class*="logo"]', 'nav [class*="brand"]',
      '[class*="site-title"]', '[class*="site-logo"]',
    ];
    for (const sel of brandSelectors) {
      try {
        const el = doc.querySelector(sel);
        if (el) {
          const text = cleanText(el.textContent).split('\n')[0].trim();
          if (isValid(text) && text.length < 60) return text;
        }
      } catch (_) {}
    }

    // 3. Page <title> — first segment before separator characters
    try {
      const title = doc.querySelector('title')?.textContent?.trim();
      if (title) {
        const segment = title.split(/\s*[-|–\/·»:,]\s*/)[0]?.trim();
        if (isValid(segment) && segment.length < 60) return segment;
      }
    } catch (_) {}

    // 4. First <h1>
    try {
      const h1 = cleanText(doc.querySelector('h1')?.textContent);
      if (isValid(h1) && h1.length < 60) return h1;
    } catch (_) {}

    // 5. Domain name fallback — e.g. "laser-dent-medical" → "Laser Dent Medical"
    if (sourceUrl) {
      try {
        const hostname = new URL(sourceUrl).hostname.replace(/^www\./i, '').split('.')[0];
        const name = hostname.split(/[-_]+/).filter(Boolean)
          .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
          .join(' ');
        if (isValid(name)) return name;
      } catch (_) {}
    }

    return '';
  }


  // ───────────────────────────────────────────────────────────
  // STATIC HELPERS (re-used by BulkExtractor)
  // ───────────────────────────────────────────────────────────

  /** Random delay 1.5–4 s for rate limiting */
  static randomDelay() {
    const ms = 1500 + Math.random() * 2500;
    return new Promise(r => setTimeout(r, ms));
  }

  static decodeCloudflareEmail(encoded) {
    const inst = new LeadExtractor();
    return inst._decodeCfEmail(encoded);
  }
}


// ─────────────────────────────────────────────────────────────
// BulkExtractor — CSV URL list processing
// ─────────────────────────────────────────────────────────────

class BulkExtractor {

  /**
   * @param {object} options
   * @param {string[]} [options.blacklist]
   * @param {object} [options.scanSettings] — { mode, maxPages, maxAdditional, skipMultiPage, unlimited }
   * @param {boolean} [options.deepScanEnabled]
   * @param {Function} [options.onUrlProgress] — incremental per-URL crawl updates
   */
  constructor(options = {}) {
    this.options          = options;
    this.scanSettings     = options.scanSettings || {
      mode: 'smart', maxPages: 15, maxAdditional: 14, skipMultiPage: false, unlimited: false,
    };
    this.deepScanEnabled  = !!options.deepScanEnabled;
    /** When true, run OCR/PDF only if crawl found zero emails and homepage has PDF/img signals. */
    this.conditionalDeepScan = !!options.conditionalDeepScan;
    this.onUrlProgress    = options.onUrlProgress || null;
    this.results          = [];
    this.progress         = { current: 0, total: 0, status: 'idle', currentUrl: '' };
    this._aborted         = false;
    this._aggregateStats  = window.ScanFeedback?.createEmptyScanFetchStats?.()
      || { fetchedOk: 0, blockedPages: 0, tabFallbackFailed: 0, failedOther: 0 };
  }

  /**
   * Process an array of URL strings.
   * @param {string[]} urls
   * @param {Function} onProgress  — called with progress object after each URL
   * @returns {Promise<object[]>}  — array of per-URL result objects
   */
  async processUrls(urls, onProgress = null) {
    const cfg = typeof globalThis.Config !== 'undefined' ? globalThis.Config : null;
    const CONCURRENCY = cfg?.BULK_URL_CONCURRENCY ?? 5;
    const BATCH_DELAY = cfg?.BULK_BATCH_DELAY_MS ?? 800;
    const PAGE_CONCURRENCY = cfg?.BULK_PAGE_CONCURRENCY ?? 8;

    this.progress.total  = urls.length;
    this.progress.status = 'running';
    this._aborted        = false;
    this.results         = new Array(urls.length).fill(null);
    this._aggregateStats = window.ScanFeedback?.createEmptyScanFetchStats?.()
      || { fetchedOk: 0, blockedPages: 0, tabFallbackFailed: 0, failedOther: 0 };

    let completedCount = 0;

    for (let batchStart = 0; batchStart < urls.length && !this._aborted; batchStart += CONCURRENCY) {
      const batchEnd   = Math.min(batchStart + CONCURRENCY, urls.length);
      const batchSlice = urls.slice(batchStart, batchEnd);

      for (let j = 0; j < batchSlice.length; j++) {
        const url = (batchSlice[j] || '').trim();
        if (!url) continue;
        this.progress.current    = batchStart + j + 1;
        this.progress.currentUrl = url;
        this.progress.urlIndex   = batchStart + j + 1;
        this.progress.phase      = 'scanning';
        if (onProgress) onProgress({ ...this.progress });
      }

      await Promise.allSettled(batchSlice.map(async (rawUrl, j) => {
        if (this._aborted) return;
        const idx = batchStart + j;
        const url = (rawUrl || '').trim();
        if (!url) return;

        let result;
        try {
          result = await this._fetchAndExtract(url, {
            urlIndex: idx + 1,
            pageConcurrency: PAGE_CONCURRENCY,
          });
        } catch (_) {
          result = { url, status: 'error', error: 'Connection failed', emails: [], phones: [] };
        }

        this.results[idx] = result;
        completedCount++;

        this.progress.current         = completedCount;
        this.progress.phase           = 'url_done';
        this.progress.completedUrl    = url;
        this.progress.completedResult = result;
        if (onProgress) onProgress({ ...this.progress });
      }));

      await _saveBulkProgress(batchEnd - 1, urls, []);

      if (batchEnd < urls.length && !this._aborted) {
        await new Promise(r => setTimeout(r, BATCH_DELAY));
      }
    }

    this.results = this.results.filter(Boolean);

    this.progress.status = this._aborted ? 'aborted' : 'done';
    this.progress.aggregateFetchStats = { ...this._aggregateStats };
    if (!this._aborted) await _clearBulkProgress();

    if (onProgress) onProgress({ ...this.progress });
    return this.results;
  }

  abort() {
    this._aborted        = true;
    this.progress.status = 'aborted';
  }

  getPartialResults() {
    return this.results;
  }

  getAggregateFetchStats() {
    return { ...this._aggregateStats };
  }

  _recordFetch(response) {
    if (window.ScanFeedback?.recordScanFetchResult) {
      this._aggregateStats = window.ScanFeedback.recordScanFetchResult(this._aggregateStats, response);
    }
  }

  /** Send a fetchUrl message to the background service worker. */
  async _fetchRaw(url, opts = {}) {
    try {
      const fetchKind = opts.kind === 'probe' ? 'probe' : 'page';
      const response = await chrome.runtime.sendMessage({
        action: 'fetchUrl', url, fetchKind,
      });
      return response || null;
    } catch (_) {
      return null;
    }
  }

  _isBlockedResponse(response) {
    if (!response) return true;
    if (window.ScanFeedback?.isBlockedFetchResponse) {
      return window.ScanFeedback.isBlockedFetchResponse(response);
    }
    return response.status === 403 || response.status === 429;
  }

  /** True when homepage likely hides contact info in images or PDFs. */
  _homepageSignalsDeepScan(homeHtml, homeDoc) {
    if (homeHtml && /\.pdf["'\\?]/i.test(homeHtml)) return true;
    if (homeHtml && /href=["'][^"']*\.pdf/i.test(homeHtml)) return true;
    if (!homeDoc) return false;
    for (const img of homeDoc.querySelectorAll('img')) {
      const w = parseInt(img.getAttribute('width') || '0', 10);
      const h = parseInt(img.getAttribute('height') || '0', 10);
      if (w >= 80 && h >= 20) return true;
    }
    return false;
  }

  /** Try homepage; on 403/WAF retry /contact fallbacks (Faza 7.7). */
  async _fetchHomepageWithFallback(url, fetchFn) {
    const parser = new DOMParser();
    const response = await fetchFn(url, { kind: 'page' });
    this._recordFetch(response);

    if (!response) {
      return { error: true, errorMsg: 'Extension messaging failed' };
    }

    const hasHtml = !!response.html;
    const httpError = response.status && response.status >= 400;

    if (hasHtml && !httpError && !this._isBlockedResponse(response)) {
      return {
        effectiveUrl: url,
        homeHtml: response.html,
        homeDoc: parser.parseFromString(response.html, 'text/html'),
        homepageBlocked: false,
      };
    }

    if (!this._isBlockedResponse(response)) {
      if (httpError) {
        return { error: true, statusCode: response.status, errorMsg: `HTTP ${response.status}` };
      }
      if (!hasHtml) {
        return { error: true, errorMsg: 'Empty response body' };
      }
    }

    const SCU = typeof globalThis !== 'undefined' ? globalThis.ScanContactUrls : null;
    const fallbacks = SCU?.contactFallbackUrls?.(url) || [];
    for (const contactUrl of fallbacks) {
      if (this._aborted) break;
      const subResp = await fetchFn(contactUrl, { kind: 'page' });
      this._recordFetch(subResp);
      if (subResp?.html && !(subResp.status >= 400) && !this._isBlockedResponse(subResp)) {
        return {
          effectiveUrl: contactUrl,
          homeHtml: subResp.html,
          homeDoc: parser.parseFromString(subResp.html, 'text/html'),
          homepageBlocked: true,
          contactFallbackUsed: true,
        };
      }
    }

    return {
      blocked: true,
      statusCode: response?.status,
      homepageBlocked: true,
    };
  }

  /** Fetch a URL via background script and extract contacts with full site crawl. */
  async _fetchAndExtract(rawUrl, ctx = {}) {
    const url = rawUrl.startsWith('http') ? rawUrl : 'https://' + rawUrl;
    const scanSettings = this.scanSettings;
    const pageConcurrency = ctx.pageConcurrency || 8;

    const rawFetchFn = (fetchUrl, opts) => this._fetchRaw(fetchUrl, opts);
    const fetchFn = LeadExtractor.createDedupFetchFn(rawFetchFn);

    const home = await this._fetchHomepageWithFallback(url, fetchFn);
    if (home.error) {
      return {
        url,
        status: home.statusCode && home.statusCode >= 400 ? 'error' : 'error',
        statusCode: home.statusCode,
        error: home.errorMsg || 'Fetch failed',
        emails: [],
        phones: [],
        pagesScanned: 0,
        contactPages: [],
      };
    }
    if (home.blocked) {
      return {
        url,
        status: 'blocked',
        statusCode: home.statusCode,
        emails: [],
        phones: [],
        pagesScanned: 0,
        contactPages: [],
      };
    }

    const { effectiveUrl, homeHtml, homeDoc, homepageBlocked } = home;
    const extractor = new LeadExtractor({ ...this.options, sourceUrl: url });
    extractor.scanPage(homeDoc, homeHtml);

    const onCrawlProgress = (info) => {
      if (this.onUrlProgress) {
        this.onUrlProgress({
          url,
          urlIndex: ctx.urlIndex,
          ...info,
        });
      }
    };

    let relevantPages = LeadExtractor.detectRelevantPages(homeDoc, url);
    let crawlResult = {
      results: extractor.getResults(),
      relevantPages,
      pagesScanned: 1,
      additionalPagesScanned: 0,
    };

    if (!scanSettings.skipMultiPage && scanSettings.maxAdditional > 0) {
      let hostname = '';
      try { hostname = new URL(url).hostname; } catch (_) {}

      let discoveryPromise = null;
      const cached = hostname
        ? await LeadExtractor.getCachedDiscoveryPages(hostname)
        : null;
      if (cached?.length) {
        discoveryPromise = Promise.resolve(cached);
      } else {
        discoveryPromise = LeadExtractor.discoverAllPages(
          url,
          fetchFn,
          scanSettings.maxPages,
          { homeHtml, relevantPages, useDiscoveryCache: true },
        ).then(pages => {
          if (hostname && pages?.length) {
            LeadExtractor.setCachedDiscoveryPages(hostname, pages);
          }
          return pages || [];
        });
      }

      crawlResult = await LeadExtractor.crawlSiteFromHtml(
        url,
        extractor,
        (fetchUrl, opts) => {
          const respPromise = fetchFn(fetchUrl, opts);
          if (respPromise?.then) {
            return respPromise.then(r => {
              this._recordFetch(r);
              return r;
            });
          }
          return respPromise;
        },
        {
          maxAdditional: scanSettings.maxAdditional,
          skipMultiPage: scanSettings.skipMultiPage,
          skipEarlyExit: scanSettings.unlimited === true,
          abortCheck: ctx.abortCheck || (() => this._aborted),
          onProgress: onCrawlProgress,
          pageConcurrency,
          relevantPages,
          discoveryPromise,
          homeDoc,
        },
      );
      relevantPages = crawlResult.relevantPages;
    }

    const preDeepResults = crawlResult.results || extractor.getResults();
    let shouldRunDeep = this.deepScanEnabled && !this._aborted;
    if (shouldRunDeep && this.conditionalDeepScan) {
      shouldRunDeep = !(preDeepResults.emails || []).length
        && this._homepageSignalsDeepScan(homeHtml, homeDoc);
    }
    if (shouldRunDeep) {
      try {
        onCrawlProgress({ phase: 'deep', pagesScanned: crawlResult.pagesScanned, pageTotalEstimate: crawlResult.pagesScanned + 1 });
        await extractor.scanPageAsync(homeDoc);
      } catch (_) {}
    }

    const results = extractor.getResults();

    let techStack = [];
    let leadScore = null;
    try {
      if (typeof window !== 'undefined' && window.TechStackDetector) {
        techStack = window.TechStackDetector.detect(homeDoc) || [];
      }
      if (typeof window !== 'undefined' && window.DetectorEngine) {
        const detResults = window.DetectorEngine.run(homeDoc, { url }) || [];
        if (detResults.length) {
          const scoreSum = window.DetectorEngine.scoreSummary(detResults);
          leadScore = scoreSum?.score ?? null;
        }
      }
    } catch (_) {}

    const SCU = typeof globalThis !== 'undefined' ? globalThis.ScanContactUrls : null;
    const contactPages = SCU?.filterContactUrlsForOrigin
      ? SCU.filterContactUrlsForOrigin(url, relevantPages)
      : relevantPages;

    return {
      url,
      status: 'success',
      ...results,
      techStack,
      leadScore,
      pagesScanned: crawlResult.pagesScanned,
      contactPages,
      homepageBlocked: !!homepageBlocked,
    };
  }

  // ── Static resume helpers ─────────────────────────────────

  static async getSavedProgress() {
    return new Promise(resolve => {
      try {
        chrome.storage.local.get(BULK_PROGRESS_KEY, data => {
          resolve(data[BULK_PROGRESS_KEY] || null);
        });
      } catch (_) {
        resolve(null);
      }
    });
  }

  static async clearSavedProgress() {
    return new Promise(resolve => {
      try {
        chrome.storage.local.remove(BULK_PROGRESS_KEY, resolve);
      } catch (_) {
        resolve();
      }
    });
  }
}


// ─────────────────────────────────────────────────────────────
// MODULE-LEVEL HELPERS
// ─────────────────────────────────────────────────────────────

function _mapSourceType(source) {
  if (source === 'pdf')       return 'PDF';
  if (source === 'image-ocr') return 'Image-OCR';
  return 'Website';
}

async function _saveBulkProgress(currentIndex, urls, results) {
  try {
    // Save only lightweight progress info — never the full URL/result arrays.
    // chrome.storage.local has a 5 MB limit; serialising hundreds of URLs + results
    // per iteration would silently fail and lose resume state.
    // The UI resume banner uses le_bulk_interrupted (managed by background.js),
    // so this key is only needed for BulkExtractor.getSavedProgress().
    await chrome.storage.local.set({
      [BULK_PROGRESS_KEY]: {
        currentIndex,
        total:     urls.length,
        timestamp: Date.now(),
      }
    });
  } catch (_) {}
}

async function _clearBulkProgress() {
  try {
    await chrome.storage.local.remove(BULK_PROGRESS_KEY);
  } catch (_) {}
}


// ─────────────────────────────────────────────────────────────
// EXPORTS — exposed on window so popup.js can use without ES modules
// ─────────────────────────────────────────────────────────────

if (typeof window !== 'undefined') {
  window.LeadExtractor            = LeadExtractor;
  window.BulkExtractor            = BulkExtractor;
  window.DEFAULT_BLACKLIST_DOMAINS = DEFAULT_BLACKLIST_DOMAINS;
  window.FALLBACK_PROBE_PATHS     = FALLBACK_PROBE_PATHS;
  window.EMAIL_RE                 = EMAIL_RE;
}
