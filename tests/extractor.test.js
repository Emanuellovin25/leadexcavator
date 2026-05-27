import { describe, it, expect } from 'vitest';

/** @typedef {typeof globalThis.LeadExtractor} LeadExtractorClass */

function makeExtractor(options = {}) {
  return new globalThis.LeadExtractor({ sourceUrl: 'https://example.com', ...options });
}

describe('LeadExtractor — email regex & validation', () => {
  it('extracts valid emails from plain text', () => {
    const ext = makeExtractor();
    ext._ingestText('Reach us at hello@acme.co or sales@acme.co today.', 'plain');
    const emails = ext.getResults().emails.map((e) => e.email);
    expect(emails).toContain('hello@acme.co');
    expect(emails).toContain('sales@acme.co');
  });

  it('rejects TLD bleed-through via validation (comlong)', () => {
    const ext = makeExtractor();
    ext._ingestText('info@domain.comlong extra word', 'plain');
    expect(ext.getResults().emails).toHaveLength(0);
  });

  it('rejects file-extension false positives', () => {
    const ext = makeExtractor();
    ext._addEmail('logo@site.png', 'test');
    ext._addEmail('asset-2@2x.png', 'test');
    expect(ext.getResults().emails).toHaveLength(0);
  });

  it('rejects garbled hex local parts', () => {
    const ext = makeExtractor();
    ext._addEmail('605a7baede84@example.com', 'test');
    expect(ext.getResults().emails).toHaveLength(0);
  });

  it('deduplicates identical emails', () => {
    const ext = makeExtractor();
    ext._addEmail('team@acme.co', 'a');
    ext._addEmail('team@acme.co', 'b');
    ext._addEmail('TEAM@acme.co', 'c');
    const { emails, counts } = ext.getResults();
    expect(emails).toHaveLength(1);
    expect(emails[0].email).toBe('team@acme.co');
    expect(counts.totalEmails).toBe(1);
  });
});

describe('LeadExtractor — HTML entity email obfuscation', () => {
  it('decodes numeric @ entity (&#64;)', () => {
    const ext = makeExtractor();
    ext._ingestText('Reach info&#64;acme.co today', 'plain');
    expect(ext.getResults().emails.map((e) => e.email)).toContain('info@acme.co');
  });

  it('decodes numeric . entity (&#46;)', () => {
    const ext = makeExtractor();
    ext._ingestText('hello&#64;acme&#46;co', 'plain');
    expect(ext.getResults().emails.map((e) => e.email)).toContain('hello@acme.co');
  });

  it('decodes hex entities (&#x40; &#x2e;)', () => {
    const ext = makeExtractor();
    ext._ingestText('sales&#x40;acme&#x2e;com', 'plain');
    expect(ext.getResults().emails.map((e) => e.email)).toContain('sales@acme.com');
  });

  it('decodes &commat; named entity', () => {
    const ext = makeExtractor();
    ext._ingestText('team&commat;acme.co', 'plain');
    expect(ext.getResults().emails.map((e) => e.email)).toContain('team@acme.co');
  });

  it('extracts entity-obfuscated email from inline script via scanPage', () => {
    const html = '<html><body><script>var e = "support&#64;acme.co";</script></body></html>';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    expect(ext.getResults().emails.map((e) => e.email)).toContain('support@acme.co');
  });

  it('extracts entity-obfuscated email from stripped raw HTML', () => {
    const html = '<p>Contact us: hello&#64;firma&#46;ro</p>';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    expect(ext.getResults().emails.map((e) => e.email)).toContain('hello@firma.ro');
  });
});

describe('LeadExtractor — zero-width & homoglyph email obfuscation', () => {
  it('strips zero-width space inside email', () => {
    const ext = makeExtractor();
    ext._ingestText('Write us at info\u200b@acme.co', 'plain');
    expect(ext.getResults().emails.map((e) => e.email)).toContain('info@acme.co');
  });

  it('strips zero-width chars via _addEmail', () => {
    const ext = makeExtractor();
    ext._addEmail('team\u200c@acme.co', 'test');
    expect(ext.getResults().emails.map((e) => e.email)).toContain('team@acme.co');
  });

  it('normalizes Cyrillic lookalikes in local part', () => {
    const ext = makeExtractor();
    // s\u0430les = s + Cyrillic 'а' + les
    ext._addEmail('s\u0430les@acme.co', 'test');
    expect(ext.getResults().emails.map((e) => e.email)).toContain('sales@acme.co');
  });

  it('extracts homoglyph-obfuscated email from ingest text', () => {
    const ext = makeExtractor();
    ext._ingestText('Contact \u0456nf\u043E@firma.ro for help', 'plain');
    expect(ext.getResults().emails.map((e) => e.email)).toContain('info@firma.ro');
  });

  it('normalizeHomoglyphText maps fullwidth @ and dot', () => {
    expect(LeadExtractor.normalizeHomoglyphText('hello\uff20firma\uff0ero')).toBe('hello@firma.ro');
  });
});

describe('LeadExtractor — phone regex & normalization', () => {
  it('normalizes US numbers to E.164', () => {
    const ext = makeExtractor();
    expect(ext._normalizePhone('(212) 335-1846')).toBe('+12123351846');
  });

  it('keeps international E.164 numbers (Romania)', () => {
    const ext = makeExtractor();
    expect(ext._normalizePhone('+40 721 000 000')).toBe('+40721000000');
  });

  it('normalizes Romanian local mobile with page locale', () => {
    const ext = makeExtractor();
    ext._countryCode = 'ro';
    expect(ext._normalizePhone('0752 667 733')).toBe('+40752667733');
  });

  it('infers RO from .ro TLD for local mobile without explicit country', () => {
    const ext = makeExtractor({ sourceUrl: 'https://www.firma.ro/contact' });
    expect(LeadExtractor.inferCountryFromUrl('https://www.firma.ro/contact')).toBe('ro');
    expect(ext._normalizePhone('0752 667 733')).toBe('+40752667733');
  });

  it('infers GB from .co.uk TLD for local mobile', () => {
    const ext = makeExtractor({ sourceUrl: 'https://shop.example.co.uk/' });
    expect(LeadExtractor.inferCountryFromUrl('https://shop.example.co.uk/')).toBe('gb');
    expect(ext._normalizePhone('07911 123456')).toBe('+447911123456');
  });

  it('does not infer country from .com gTLD', () => {
    expect(LeadExtractor.inferCountryFromUrl('https://example.com/')).toBe('');
    const ext = makeExtractor({ sourceUrl: 'https://example.com/' });
    expect(ext._normalizePhone('0752 667 733')).toBeNull();
  });

  it('normalizes UK numbers to E.164', () => {
    const ext = makeExtractor();
    expect(ext._normalizePhone('+44 7911 123456')).toBe('+447911123456');
    ext._countryCode = 'gb';
    expect(ext._normalizePhone('07911 123456')).toBe('+447911123456');
  });

  it('rejects US 555 fictitious exchange', () => {
    const ext = makeExtractor();
    ext._ingestText('Call (212) 555-1234 for info.', 'plain');
    expect(ext.getResults().phones).toHaveLength(0);
  });

  it('rejects numbers that are too short', () => {
    const ext = makeExtractor();
    expect(ext._normalizePhone('12345')).toBeNull();
    ext._addPhone('123456');
    expect(ext.getResults().phones).toHaveLength(0);
  });

  it('extracts phones from mixed contact text', () => {
    const ext = makeExtractor();
    ext._ingestText('Office: +44 7911 123456 | Mobile: 0752667733', 'plain');
    const phones = ext.getResults().phones.map((p) => p.phone);
    expect(phones.length).toBeGreaterThanOrEqual(1);
    expect(phones.some((p) => p.includes('7911') || p.startsWith('+44'))).toBe(true);
  });
});

describe('LeadExtractor — phone extensions (6.21)', () => {
  it('splits RFC 3966 tel ;ext= parameter', () => {
    expect(LeadExtractor._splitPhoneAndExtension('+12123351846;ext=123')).toEqual({
      number: '+12123351846',
      ext: '123',
    });
  });

  it('splits trailing x and ext. markers', () => {
    expect(LeadExtractor._splitPhoneAndExtension('(212) 335-1846 x456')).toEqual({
      number: '(212) 335-1846',
      ext: '456',
    });
    expect(LeadExtractor._splitPhoneAndExtension('+44 7911 123456 ext. 789')).toEqual({
      number: '+44 7911 123456',
      ext: '789',
    });
  });

  it('_parsePhone returns E.164 and extension digits', () => {
    const ext = makeExtractor();
    expect(ext._parsePhone('+1 212 335 1846 ext 123')).toEqual({
      e164: '+12123351846',
      extension: '123',
    });
    expect(ext._parsePhone('tel:+12123351846;ext=456'.replace(/^tel:/i, ''))).toEqual({
      e164: '+12123351846',
      extension: '456',
    });
  });

  it('stores extension on phone contact from tel: link HTML', () => {
    const html = '<a href="tel:+12123351846;ext=321">Call</a>';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc);
    const phones = ext.getResults().phones;
    expect(phones).toHaveLength(1);
    expect(phones[0].phone).toBe('+12123351846');
    expect(phones[0].extension).toBe('321');
  });

  it('captures extension after number in plain text', () => {
    const ext = makeExtractor();
    ext._ingestText('Desk: (212) 335-1846 x999', 'plain');
    const phones = ext.getResults().phones;
    expect(phones).toHaveLength(1);
    expect(phones[0].phone).toBe('+12123351846');
    expect(phones[0].extension).toBe('999');
  });
});

describe('LeadExtractor — phone href protocols (6.22)', () => {
  it('_phoneDialFromHref strips tel, callto, sms, facetime and query params', () => {
    expect(LeadExtractor._phoneDialFromHref('tel:+12123351846;ext=123')).toBe('+12123351846;ext=123');
    expect(LeadExtractor._phoneDialFromHref('callto:+12123351846')).toBe('+12123351846');
    expect(LeadExtractor._phoneDialFromHref('sms:+40721000000?body=Hello')).toBe('+40721000000');
    expect(LeadExtractor._phoneDialFromHref('facetime:+447911123456')).toBe('+447911123456');
    expect(LeadExtractor._phoneDialFromHref('mailto:info@acme.co')).toBeNull();
  });

  it('extracts phones from callto, sms, and facetime links in HTML', () => {
    const html = [
      '<a href="callto:+12123351846">Skype</a>',
      '<a href="sms:+40721000000?body=Hi">Text</a>',
      '<a href="facetime:+447911123456">FaceTime</a>',
      '<a href="callto:skypename">Not a number</a>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc);
    const phones = ext.getResults().phones.map((p) => p.phone);
    expect(phones).toContain('+12123351846');
    expect(phones).toContain('+40721000000');
    expect(phones).toContain('+447911123456');
    expect(phones).toHaveLength(3);
  });
});

describe('LeadExtractor — fragmented DOM phones (6.23)', () => {
  it('aggregateFragmentedPhoneText joins span-split US number', () => {
    const html = '<div class="phone"><span>(212)</span><span>335</span><span>-1846</span></div>';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const el = doc.querySelector('.phone');
    expect(LeadExtractor.aggregateFragmentedPhoneText(el)).toBe('(212)335-1846');
  });

  it('isPhoneContainerElement rejects hotel false positive on [class*=tel]', () => {
    const html = '<div class="hotel"><span>555</span><span>123</span><span>4567</span></div>';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(LeadExtractor.isPhoneContainerElement(doc.querySelector('.hotel'))).toBe(false);
  });

  it('isPhoneContainerElement accepts phone, tel, and telephone class tokens', () => {
    const html = [
      '<div class="footer-phone"></div>',
      '<div class="header-tel"></div>',
      '<div class="contact-telephone"></div>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(LeadExtractor.isPhoneContainerElement(doc.querySelector('.footer-phone'))).toBe(true);
    expect(LeadExtractor.isPhoneContainerElement(doc.querySelector('.header-tel'))).toBe(true);
    expect(LeadExtractor.isPhoneContainerElement(doc.querySelector('.contact-telephone'))).toBe(true);
  });

  it('scanPage extracts phone from class*=phone split spans', () => {
    const html = [
      '<div class="phone-number">',
      '<span class="phone-area">+1 </span>',
      '<span class="phone-part">(212)</span>',
      '<span class="phone-part">335</span>',
      '<span class="phone-part">-1846</span>',
      '</div>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc);
    expect(ext.getResults().phones.map((p) => p.phone)).toContain('+12123351846');
  });

  it('scanPage extracts Romanian mobile from [class*=tel] split spans', () => {
    const html = '<p class="header-tel"><span>0752</span><span>667</span><span>733</span></p>';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor({ sourceUrl: 'https://www.firma.ro/contact' });
    ext.scanPage(doc);
    expect(ext.getResults().phones.map((p) => p.phone)).toContain('+40752667733');
  });

  it('uses outermost phone container when nested phone-class spans match', () => {
    const html = [
      '<div class="contact-phone">',
      '<span class="phone-label">Phone:</span>',
      '<span class="phone-part">(212)</span>',
      '<span class="phone-part">334</span>',
      '<span class="phone-part">-0199</span>',
      '</div>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc);
    const phones = ext.getResults().phones.map((p) => p.phone);
    expect(phones).toContain('+12123340199');
    expect(phones.filter((p) => p === '+12123340199')).toHaveLength(1);
  });
});

describe('LeadExtractor — meta tag phones (6.24)', () => {
  it('extracts phone from name="contact:phone_number"', () => {
    const html = '<head><meta name="contact:phone_number" content="+1 (212) 335-1846"></head>';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc);
    expect(ext.getResults().phones.map((p) => p.phone)).toContain('+12123351846');
  });

  it('extracts phone from property="contact:phone_number"', () => {
    const html = '<head><meta property="contact:phone_number" content="+40721000000"></head>';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor({ sourceUrl: 'https://www.firma.ro/' });
    ext.scanPage(doc);
    expect(ext.getResults().phones.map((p) => p.phone)).toContain('+40721000000');
  });

  it('extracts phone from og:telephone meta property', () => {
    const html = '<head><meta property="og:telephone" content="+447911123456"></head>';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc);
    expect(ext.getResults().phones.map((p) => p.phone)).toContain('+447911123456');
  });

  it('extracts phone from og:phone_number and business:contact_data:phone_number', () => {
    const html = [
      '<head>',
      '<meta property="og:phone_number" content="+12123340199">',
      '<meta property="business:contact_data:phone_number" content="+12123350200">',
      '</head>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc);
    const phones = ext.getResults().phones.map((p) => p.phone);
    expect(phones).toContain('+12123340199');
    expect(phones).toContain('+12123350200');
  });

  it('ignores unrelated meta tags', () => {
    const html = [
      '<head>',
      '<meta name="description" content="Call us at +19998887777">',
      '<meta property="og:title" content="+15551234567">',
      '</head>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc);
    expect(ext.getResults().phones).toHaveLength(0);
  });
});

describe('LeadExtractor — locale detection (_detectLocale)', () => {
  it('does not treat html lang alone as phone country', () => {
    const doc = new DOMParser().parseFromString('<html lang="en"><body></body></html>', 'text/html');
    const ext = makeExtractor({ sourceUrl: 'https://www.firma.ro/' });
    expect(ext._detectLocale(doc)).toBe('');
  });

  it('uses TLD when lang=en on .ro site (Romanian local mobile, not +1)', () => {
    const doc = new DOMParser().parseFromString(
      '<html lang="en"><body>Call 0752 667 733</body></html>',
      'text/html',
    );
    const ext = makeExtractor({ sourceUrl: 'https://www.firma.ro/contact' });
    ext.scanPage(doc);
    const phones = ext.getResults().phones.map((p) => p.phone);
    expect(phones).toContain('+40752667733');
  });

  it('reads geo.country meta tag', () => {
    const doc = new DOMParser().parseFromString(
      '<html><head><meta name="geo.country" content="RO"></head></html>',
      'text/html',
    );
    expect(makeExtractor()._detectLocale(doc)).toBe('ro');
  });

  it('reads country from og:locale territory part', () => {
    const doc = new DOMParser().parseFromString(
      '<html><head><meta property="og:locale" content="en_US"></head></html>',
      'text/html',
    );
    expect(makeExtractor()._detectLocale(doc)).toBe('us');
  });

  it('ignores og:locale without territory (language only)', () => {
    const doc = new DOMParser().parseFromString(
      '<html><head><meta property="og:locale" content="en"></head></html>',
      'text/html',
    );
    expect(makeExtractor()._detectLocale(doc)).toBe('');
  });
});

describe('LeadExtractor — fax separation (6.25)', () => {
  it('stores itemprop faxNumber in faxes, not phones', () => {
    const html = [
      '<div itemprop="telephone" content="+12123351846"></div>',
      '<div itemprop="faxNumber" content="+12123350200"></div>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc);
    const { phones, faxes } = ext.getResults();
    expect(phones.map((p) => p.phone)).toContain('+12123351846');
    expect(phones.map((p) => p.phone)).not.toContain('+12123350200');
    expect(faxes).toHaveLength(1);
    expect(faxes[0].phone).toBe('+12123350200');
    expect(faxes[0].kind).toBe('fax');
  });

  it('routes JSON-LD fax keys to faxes only', () => {
    const html = '<script type="application/ld+json">{"telephone":"+12123351846","fax":"+12123350200"}</script>';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc);
    const phones = ext.getResults().phones.map((p) => p.phone);
    const faxes = ext.getResults().faxes.map((f) => f.phone);
    expect(phones).toContain('+12123351846');
    expect(phones).not.toContain('+12123350200');
    expect(faxes).toContain('+12123350200');
  });

  it('detects fax label in plain text', () => {
    const ext = makeExtractor();
    ext._ingestText('Phone: (212) 335-1846  Fax: (212) 335-0200', 'plain');
    const { phones, faxes } = ext.getResults();
    expect(phones.map((p) => p.phone)).toContain('+12123351846');
    expect(phones.map((p) => p.phone)).not.toContain('+12123350200');
    expect(faxes.map((f) => f.phone)).toContain('+12123350200');
  });

  it('extracts fragmented fax from .fax container', () => {
    const html = '<div class="fax"><span>(212)</span><span>335</span><span>-0200</span></div>';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc);
    expect(ext.getResults().phones).toHaveLength(0);
    expect(ext.getResults().faxes.map((f) => f.phone)).toContain('+12123350200');
  });
});

describe('LeadExtractor — phone deduplication', () => {
  it('dedupes Romanian +40 and 07 formats via canonical key', () => {
    const ext = makeExtractor();
    ext._countryCode = 'ro';
    ext._addPhone('+40752667733');
    ext._addPhone('0752667733');
    const { phones, counts } = ext.getResults();
    expect(phones).toHaveLength(1);
    expect(counts.totalPhones).toBe(1);
    expect(ext._canonicalPhoneKey('0752667733')).toBe('+40752667733');
    expect(ext._canonicalPhoneKey('+40752667733')).toBe('+40752667733');
  });
});

describe('LeadExtractor — phone source scoring (6.26)', () => {
  it('ranks schema.org and tel: above plain text', () => {
    expect(LeadExtractor.phoneSourceScore('schema-org')).toBeGreaterThan(
      LeadExtractor.phoneSourceScore('text'),
    );
    expect(LeadExtractor.phoneSourceScore('tel-href')).toBeGreaterThan(
      LeadExtractor.phoneSourceScore('css-obfuscated'),
    );
  });

  it('looksLikePhoneFalsePositive rejects CSS dimensions and JS timestamps', () => {
    expect(LeadExtractor.looksLikePhoneFalsePositive('2123351846px', 'css-obfuscated')).toBe(true);
    expect(LeadExtractor.looksLikePhoneFalsePositive('1704067200123', 'javascript')).toBe(true);
    expect(LeadExtractor.looksLikePhoneFalsePositive('1.2.3.4', 'raw-html-json')).toBe(true);
    expect(LeadExtractor.looksLikePhoneFalsePositive('(212) 335-1846', 'text')).toBe(false);
    expect(LeadExtractor.looksLikePhoneFalsePositive('+12123351846', 'schema-org')).toBe(false);
  });

  it('scanPage keeps tel/schema phones and drops JS/CSS false positives', () => {
    const html = [
      '<style>.banner { width: 2123351846px; }</style>',
      '<script>const BUILD_ID = 1704067200123;</script>',
      '<a href="tel:+12123351846">Call</a>',
      '<script type="application/ld+json">',
      '{"@type":"Organization","telephone":"+12123350200"}',
      '</script>',
      '<p>Office: (212) 335-0200</p>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    const phones = ext.getResults().phones.map((p) => p.phone);
    expect(phones).toContain('+12123351846');
    expect(phones).toContain('+12123350200');
    expect(phones).toHaveLength(2);
    expect(phones.some((p) => p.includes('1704067200'))).toBe(false);
  });

  it('upgrades phone metadata when a higher-confidence source finds the same number', () => {
    const ext = makeExtractor();
    ext._addPhone('(212) 335-1846', 'text');
    ext._addPhone('+12123351846', 'schema-org');
    const phone = ext.getResults().phones.find((p) => p.phone === '+12123351846');
    expect(phone.source).toBe('schema-org');
    expect(phone.sourceScore).toBe(100);
  });

  it('rejects low-confidence bare digit runs from inline script text', () => {
    const html = '<script>var cacheKey = "86753091234567890123";</script>';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    expect(ext.getResults().phones).toHaveLength(0);
  });

  it('keeps E.164 phones from JSON-LD telephone fields', () => {
    const html = '<script type="application/ld+json">{"telephone":"+447911123456"}</script>';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc);
    const phone = ext.getResults().phones[0];
    expect(phone.phone).toBe('+447911123456');
    expect(phone.source).toBe('schema-org');
  });
});

describe('LeadExtractor — CSS content pseudo-element emails (6.30)', () => {
  it('extracts email from le-css-content snapshot block', () => {
    const parent = '<html><body><span class="email"></span></body></html>';
    const html = parent + '\n<!-- le-css-content -->\ninfo@acme.co';
    const doc = new DOMParser().parseFromString(parent, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    expect(ext.getResults().emails.map((e) => e.email)).toContain('info@acme.co');
  });

  it('extracts split CSS content parts joined on one line', () => {
    const parent = '<html><body><span class="email"></span></body></html>';
    const html = parent + '\n<!-- le-css-content -->\nsales@widget.co\nsupport@widget.co';
    const doc = new DOMParser().parseFromString(parent, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    const emails = ext.getResults().emails.map((e) => e.email);
    expect(emails).toContain('sales@widget.co');
    expect(emails).toContain('support@widget.co');
  });

  it('ignores pages without le-css-content block', () => {
    const html = '<html><body><p>hello@visible.co</p></body></html>';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    expect(ext.getResults().emails.map((e) => e.email)).toEqual(['hello@visible.co']);
  });
});

describe('LeadExtractor — fragmented DOM emails (6.33)', () => {
  it('aggregateFragmentedEmailText joins span-split address', () => {
    const html = [
      '<div class="email">',
      '<span class="email-user">contact</span>',
      '<span class="email-at">@</span>',
      '<span class="email-domain">acme.co</span>',
      '</div>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const el = doc.querySelector('.email');
    expect(LeadExtractor.aggregateFragmentedEmailText(el)).toBe('contact@acme.co');
  });

  it('isEmailContainerElement rejects female false positive on [class*=email]', () => {
    const html = '<div class="female">contact@hidden.co</div>';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(LeadExtractor.isEmailContainerElement(doc.querySelector('.female'))).toBe(false);
  });

  it('isEmailContainerElement accepts email, e-mail, and contact-email tokens', () => {
    const html = [
      '<div class="footer-email"></div>',
      '<div class="e-mail"></div>',
      '<div itemprop="email"></div>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(LeadExtractor.isEmailContainerElement(doc.querySelector('.footer-email'))).toBe(true);
    expect(LeadExtractor.isEmailContainerElement(doc.querySelector('.e-mail'))).toBe(true);
    expect(LeadExtractor.isEmailContainerElement(doc.querySelector('[itemprop="email"]'))).toBe(true);
  });

  it('scanPage extracts email from class email split spans', () => {
    const html = [
      '<div class="contact-email">',
      '<span>sales</span><span>@</span><span>widget.io</span>',
      '</div>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc);
    const row = ext.getResults().emails.find((e) => e.email === 'sales@widget.io');
    expect(row).toBeDefined();
    expect(row.source).toBe('fragmented-dom');
  });

  it('scanPage extracts adjacent spans with @ child without email class container', () => {
    const html = '<p class="intro"><span>hello</span><span>@</span><span>split-test.co</span></p>';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc);
    const row = ext.getResults().emails.find((e) => e.email === 'hello@split-test.co');
    expect(row).toBeDefined();
    expect(row.source).toBe('fragmented-dom');
  });

  it('uses outermost email container when nested email-class spans match', () => {
    const html = [
      '<div class="email-block email">',
      '<span class="email-label">Email:</span>',
      '<span>info</span><span>@</span><span>nested.co</span>',
      '</div>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc);
    const emails = ext.getResults().emails.filter((e) => e.email === 'info@nested.co');
    expect(emails).toHaveLength(1);
    expect(emails[0].source).toBe('fragmented-dom');
  });
});

describe('LeadExtractor — form emails (6.32)', () => {
  it('extracts email from form action mailto:', () => {
    const html = [
      '<html><body>',
      '<form action="mailto:contact@acme.co" method="post">',
      '<input type="text" name="message">',
      '<button type="submit">Send</button>',
      '</form>',
      '</body></html>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    const row = ext.getResults().emails.find((e) => e.email === 'contact@acme.co');
    expect(row).toBeDefined();
    expect(row.source).toBe('form-mailto');
  });

  it('strips query string from mailto form action', () => {
    const html = [
      '<form action="mailto:sales@acme.co?subject=Hello&amp;body=Hi">',
      '</form>',
    ].join('');
    const doc = new DOMParser().parseFromString('<html><body>' + html + '</body></html>', 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc);
    expect(ext.getResults().emails.map((e) => e.email)).toContain('sales@acme.co');
  });

  it('extracts email from hidden input name="email"', () => {
    const html = [
      '<html><body>',
      '<form action="/api/contact">',
      '<input type="hidden" name="email" value="hidden@acme.co">',
      '</form>',
      '</body></html>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    const row = ext.getResults().emails.find((e) => e.email === 'hidden@acme.co');
    expect(row).toBeDefined();
    expect(row.source).toBe('form-hidden-email');
  });

  it('collects both mailto action and hidden email on one page', () => {
    const html = [
      '<html><body>',
      '<form action="mailto:form@acme.co">',
      '<input type="hidden" name="email" value="preset@acme.co">',
      '</form>',
      '</body></html>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    const emails = ext.getResults().emails.map((e) => e.email);
    expect(emails).toContain('form@acme.co');
    expect(emails).toContain('preset@acme.co');
  });

  it('_scanForms ignores hidden inputs without name="email"', () => {
    const html = '<input type="hidden" name="recipient" value="other@acme.co">';
    const doc = new DOMParser().parseFromString('<html><body>' + html + '</body></html>', 'text/html');
    const ext = makeExtractor();
    ext._scanForms(doc);
    expect(ext.getResults().emails).toHaveLength(0);
  });
});

describe('LeadExtractor — same-origin iframe scan (6.27)', () => {
  it('extracts tel and mailto from le-iframe embedded snapshot', () => {
    const parent = '<html><body><p>Main page only</p></body></html>';
    const iframeChunk = [
      '<a href="tel:+12123351846">Call widget</a>',
      '<a href="mailto:sales@callrail-widget.co">Email us</a>',
    ].join('');
    const html = parent + '\n<!-- le-iframe src="about:blank" -->\n' + iframeChunk;
    const doc = new DOMParser().parseFromString(parent, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    const phones = ext.getResults().phones.map((p) => p.phone);
    const emails = ext.getResults().emails.map((e) => e.email);
    expect(phones).toContain('+12123351846');
    expect(emails).toContain('sales@callrail-widget.co');
  });

  it('ignores cross-origin iframe placeholders without le-iframe block', () => {
    const html = [
      '<html><body>',
      '<iframe src="https://other-site.example/widget"></iframe>',
      '<p>hello@parent-only.co</p>',
      '</body></html>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    expect(ext.getResults().emails.map((e) => e.email)).toEqual(['hello@parent-only.co']);
  });
});

describe('LeadExtractor — punycode/IDN domains (6.34)', () => {
  it('normalizeEmailDomain converts Unicode labels to xn-- punycode', () => {
    expect(LeadExtractor.normalizeEmailDomain('münchen.co')).toBe('xn--mnchen-3ya.co');
    expect(LeadExtractor.normalizeEmailDomain('例子.cn')).toBe('xn--fsqu00a.cn');
  });

  it('normalizeEmailDomain leaves existing xn-- labels unchanged', () => {
    expect(LeadExtractor.normalizeEmailDomain('xn--bcher-kva.co')).toBe('xn--bcher-kva.co');
  });

  it('normalizeEmailAddress normalizes full Unicode email', () => {
    expect(LeadExtractor.normalizeEmailAddress('Contact@münchen.co')).toBe(
      'contact@xn--mnchen-3ya.co',
    );
    expect(LeadExtractor.normalizeEmailAddress('info@例子.cn')).toBe('info@xn--fsqu00a.cn');
  });

  it('_isValidEmail accepts punycode xn-- domain', () => {
    const ext = makeExtractor();
    expect(ext._isValidEmail('team@xn--bcher-kva.co')).toBe(true);
  });

  it('_addEmail stores Unicode domain as punycode', () => {
    const ext = makeExtractor();
    ext._addEmail('sales@münchen.co', 'test');
    expect(ext.getResults().emails.map((e) => e.email)).toContain('sales@xn--mnchen-3ya.co');
  });

  it('scanPage extracts mailto IDN domain as punycode', () => {
    const html = '<html><body><a href="mailto:hello@例子.cn">Email us</a></body></html>';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc);
    expect(ext.getResults().emails.map((e) => e.email)).toContain('hello@xn--fsqu00a.cn');
  });

  it('isPunycodeLabel detects xn-- TLD labels', () => {
    expect(LeadExtractor.isPunycodeLabel('xn--fiqs8s')).toBe(true);
    expect(LeadExtractor.isPunycodeLabel('co')).toBe(false);
    expect(LeadExtractor.isPunycodeLabel('xn--')).toBe(false);
  });

  it('rejects email when IDN domain cannot be encoded', () => {
    const ext = makeExtractor();
    ext._addEmail('bad@\uD800.invalid', 'test');
    expect(ext.getResults().emails).toHaveLength(0);
  });
});

describe('LeadExtractor — email priority sort', () => {
  it('sortEmailsByPriority puts info, contact, office before other locals', () => {
    const ext = makeExtractor();
    ext._addEmail('sales@acme.co', 'a');
    ext._addEmail('hello@acme.co', 'b');
    ext._addEmail('office@acme.co', 'c');
    ext._addEmail('info@acme.co', 'd');
    ext._addEmail('contact@acme.co', 'e');
    expect(ext.getResults().emails.map((e) => e.email)).toEqual([
      'info@acme.co',
      'contact@acme.co',
      'office@acme.co',
      'hello@acme.co',
      'sales@acme.co',
    ]);
  });

  it('emailPriorityRank treats info., contact-, office_ variants as priority', () => {
    expect(LeadExtractor.emailPriorityRank('info.desk@co.com')).toBe(0);
    expect(LeadExtractor.emailPriorityRank('contact-us@co.com')).toBe(1);
    expect(LeadExtractor.emailPriorityRank('office_1@co.com')).toBe(2);
    expect(LeadExtractor.emailPriorityRank('ceo@co.com')).toBe(3);
  });

  it('sortEmailsByPriority orders info before contact before office', () => {
    const sorted = LeadExtractor.sortEmailsByPriority([
      { email: 'office@x.com' },
      { email: 'sales@x.com' },
      { email: 'contact@x.com' },
      { email: 'info@x.com' },
    ]);
    expect(sorted.map((e) => e.email)).toEqual([
      'info@x.com',
      'contact@x.com',
      'office@x.com',
      'sales@x.com',
    ]);
  });
});

describe('LeadExtractor — link-in-bio platforms (6.36)', () => {
  function socialFromHref(href) {
    const html = `<html><body><a href="${href}">Links</a></body></html>`;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    return ext.getResults().socialLinks;
  }

  const cases = [
    ['https://beacons.ai/creator', 'Beacons'],
    ['https://stan.store/shopname', 'Stan Store'],
    ['https://mybrand.carrd.co', 'Carrd'],
    ['https://carrd.co/portfolio', 'Carrd'],
    ['https://taplink.cc/username', 'Taplink'],
    ['https://taplink.at/username', 'Taplink'],
    ['https://allmylinks.com/username', 'AllMyLinks'],
    ['https://msha.ke/username', 'Milkshake'],
    ['https://solo.to/username', 'Solo.to'],
    ['https://linktr.ee/username', 'Linktree'],
    ['https://bio.link/username', 'Bio.link'],
  ];

  it.each(cases)('matches %s as %s', (url, label) => {
    const links = socialFromHref(url);
    expect(links.some((l) => l.platform === label)).toBe(true);
    expect(links.some((l) => l.url.includes(new URL(url).hostname))).toBe(true);
  });

  it('stores one link-in-bio per platform key (first wins)', () => {
    const html = [
      '<html><body>',
      '<a href="https://beacons.ai/first">A</a>',
      '<a href="https://beacons.ai/second">B</a>',
      '</body></html>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    const beacons = ext.getResults().socialLinks.filter((l) => l.platform === 'Beacons');
    expect(beacons).toHaveLength(1);
    expect(beacons[0].url).toBe('https://beacons.ai/first');
  });
});

describe('LeadExtractor — Facebook profile.php?id= (6.37)', () => {
  function socialFromHref(href, extraHtml = '') {
    const html = `<html><body>${extraHtml}<a href="${href}">Facebook</a></body></html>`;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    return ext.getResults().socialLinks;
  }

  it('stores numeric profile.php?id= from href', () => {
    const id = '100064876758732';
    const href = `https://www.facebook.com/profile.php?id=${id}`;
    const links = socialFromHref(href);
    expect(links.some((l) => l.platform === 'Facebook')).toBe(true);
    const fb = links.find((l) => l.platform === 'Facebook');
    expect(fb.url).toBe(`https://www.facebook.com/profile.php?id=${id}`);
  });

  it('matches m.facebook.com profile.php?id=', () => {
    const id = '123456789012345';
    const href = `https://m.facebook.com/profile.php?id=${id}&ref=page`;
    const links = socialFromHref(href);
    const fb = links.find((l) => l.platform === 'Facebook');
    expect(fb?.url).toBe(`https://m.facebook.com/profile.php?id=${id}`);
  });

  it('extracts profile.php?id= from raw HTML when not in DOM href', () => {
    const id = '987654321098765';
    const snippet = `Visit https://facebook.com/profile.php?id=${id} for updates`;
    const html = `<html><body><p>Social</p></body></html>`;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html + snippet);
    const fb = ext.getResults().socialLinks.find((l) => l.platform === 'Facebook');
    expect(fb?.url).toBe(`https://facebook.com/profile.php?id=${id}`);
  });

  it('ignores profile.php without numeric id', () => {
    const links = socialFromHref('https://www.facebook.com/profile.php');
    expect(links.filter((l) => l.platform === 'Facebook')).toHaveLength(0);
  });

  it('still stores slug-based Facebook pages', () => {
    const links = socialFromHref('https://www.facebook.com/MyBusinessPage');
    const fb = links.find((l) => l.platform === 'Facebook');
    expect(fb?.url).toBe('https://www.facebook.com/MyBusinessPage');
  });
});

describe('LeadExtractor — LinkedIn company + personal (6.38)', () => {
  function socialFromHrefs(hrefs) {
    const anchors = hrefs.map((h) => `<a href="${h}">link</a>`).join('');
    const html = `<html><body>${anchors}</body></html>`;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    return ext.getResults().socialLinks;
  }

  it('keeps both company and personal LinkedIn URLs', () => {
    const links = socialFromHrefs([
      'https://www.linkedin.com/company/acme-corp',
      'https://www.linkedin.com/in/jane-doe',
    ]);
    const li = links.filter((l) => l.platform === 'LinkedIn');
    expect(li).toHaveLength(2);
    expect(li.some((l) => l.url.includes('/company/acme-corp'))).toBe(true);
    expect(li.some((l) => l.url.includes('/in/jane-doe'))).toBe(true);
  });

  it('keeps only one entry per LinkedIn kind', () => {
    const links = socialFromHrefs([
      'https://linkedin.com/company/first-co',
      'https://www.linkedin.com/company/second-co',
      'https://linkedin.com/in/alice',
      'https://www.linkedin.com/in/bob',
    ]);
    const li = links.filter((l) => l.platform === 'LinkedIn');
    expect(li).toHaveLength(2);
    expect(li.find((l) => l.url.includes('/company/'))?.url).toContain('first-co');
    expect(li.find((l) => l.url.includes('/in/'))?.url).toContain('alice');
  });

  it('linkedinStorageKeyFromUrl distinguishes company vs personal', () => {
    expect(LeadExtractor.linkedinStorageKeyFromUrl('https://linkedin.com/company/foo')).toBe('linkedin_company');
    expect(LeadExtractor.linkedinStorageKeyFromUrl('https://linkedin.com/in/bar')).toBe('linkedin_personal');
  });
});

describe('LeadExtractor — icon-only social (6.39)', () => {
  function socialFromBody(body) {
    const html = `<html><body>${body}</body></html>`;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    return ext.getResults().socialLinks;
  }

  it('reads data-social-url on icon span with aria-label (Elementor-style)', () => {
    const links = socialFromBody(
      '<span class="elementor-icon elementor-social-icon elementor-social-icon-facebook" ' +
        'data-social-url="https://www.facebook.com/acme-corp" aria-label="Facebook"></span>',
    );
    const fb = links.find((l) => l.platform === 'Facebook');
    expect(fb?.url).toBe('https://www.facebook.com/acme-corp');
  });

  it('reads data-social-url on anchor with href="#" and aria-label', () => {
    const links = socialFromBody(
      '<a href="#" aria-label="Facebook" data-social-url="https://www.facebook.com/acme-corp">' +
        '<i class="fab fa-facebook"></i></a>',
    );
    expect(links.some((l) => l.platform === 'Facebook' && l.url.includes('facebook.com/acme-corp'))).toBe(true);
  });

  it('finds data-social-url on child when parent anchor has aria-label only', () => {
    const links = socialFromBody(
      '<a href="#" class="elementor-icon" aria-label="Facebook">' +
        '<span data-social-url="https://www.facebook.com/acme-corp"></span></a>',
    );
    expect(links.some((l) => l.platform === 'Facebook')).toBe(true);
  });

  it('finds data-social-url on ancestor when icon has aria-label only', () => {
    const links = socialFromBody(
      '<a href="#" data-social-url="https://www.instagram.com/acme">' +
        '<span aria-label="Instagram"><i class="fab fa-instagram"></i></span></a>',
    );
    expect(links.some((l) => l.platform === 'Instagram' && l.url.includes('instagram.com/acme'))).toBe(true);
  });

  it('resolves protocol-relative data-social-url', () => {
    const links = socialFromBody(
      '<span data-social-url="//www.linkedin.com/company/acme" aria-label="LinkedIn"></span>',
    );
    expect(links.some((l) => l.platform === 'LinkedIn' && l.url.includes('linkedin.com/company/acme'))).toBe(true);
  });

  it('reads data-social-url on role=link without useful href', () => {
    const links = socialFromBody(
      '<div role="link" aria-label="YouTube" data-social-url="https://www.youtube.com/@acmechannel"></div>',
    );
    expect(links.some((l) => l.platform === 'YouTube')).toBe(true);
  });

  it('uses img alt inside icon-only anchor to locate nested data-social-url', () => {
    const links = socialFromBody(
      '<a href="#">' +
        '<img alt="Follow us on Facebook" width="24" height="24" />' +
        '<span data-social-url="https://www.facebook.com/acme-corp"></span></a>',
    );
    expect(links.some((l) => l.platform === 'Facebook')).toBe(true);
  });
});

describe('LeadExtractor — canonical social URL (6.40)', () => {
  function canonical(href) {
    return makeExtractor()._canonicalSocialUrl(href);
  }

  it('strips utm_* params from Instagram profile URLs', () => {
    expect(canonical(
      'https://www.instagram.com/acme/?utm_source=fb&utm_medium=social&utm_campaign=spring',
    )).toBe('https://www.instagram.com/acme');
  });

  it('strips fbclid and trailing slash from LinkedIn company URLs', () => {
    expect(canonical(
      'https://www.linkedin.com/company/acme-corp/?fbclid=IwAR0abc123',
    )).toBe('https://www.linkedin.com/company/acme-corp');
  });

  it('strips hash fragments', () => {
    expect(canonical('https://x.com/acme#about')).toBe('https://x.com/acme');
  });

  it('strips tracking params from slug Facebook pages', () => {
    expect(canonical(
      'https://www.facebook.com/MyBusinessPage/?fbclid=abc&utm_source=website',
    )).toBe('https://www.facebook.com/MyBusinessPage');
  });

  it('keeps only numeric id on profile.php and drops utm/fbclid', () => {
    const id = '100064876758732';
    expect(canonical(
      `https://www.facebook.com/profile.php?id=${id}&fbclid=xyz&utm_source=ig`,
    )).toBe(`https://www.facebook.com/profile.php?id=${id}`);
  });

  it('dedupes href vs tracked href to one stored social link', () => {
    const html = [
      '<html><body>',
      '<a href="https://www.instagram.com/acme/">A</a>',
      '<a href="https://www.instagram.com/acme?utm_source=newsletter&fbclid=abc">B</a>',
      '</body></html>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    const ig = ext.getResults().socialLinks.filter((l) => l.platform === 'Instagram');
    expect(ig).toHaveLength(1);
    expect(ig[0].url).toBe('https://www.instagram.com/acme');
  });

  it('stripSocialTrackingParams removes utm_ and fbclid only', () => {
    const params = new URLSearchParams(
      'utm_source=a&fbclid=b&sub_confirmation=1&UTM_CAMPAIGN=c',
    );
    const kept = globalThis.LeadExtractor.stripSocialTrackingParams(params);
    expect(kept.toString()).toBe('sub_confirmation=1');
  });
});

describe('LeadExtractor — exclude share intents (6.41)', () => {
  function socialFromHref(href) {
    const html = `<html><body><a href="${href}">Share</a></body></html>`;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    return ext.getResults().socialLinks;
  }

  function socialFromBody(body) {
    const html = `<html><body>${body}</body></html>`;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    return ext.getResults().socialLinks;
  }

  const shareUrls = [
    'https://www.facebook.com/sharer/sharer.php?u=https://example.com',
    'https://facebook.com/sharer.php?u=test',
    'https://www.facebook.com/sharer?u=test',
    'https://www.facebook.com/share.php?u=test',
    'https://www.facebook.com/dialog/share?app_id=1',
    'https://twitter.com/intent/tweet?url=https://example.com&text=Hi',
    'https://x.com/intent/post?url=test',
    'https://twitter.com/share?url=test',
    'https://www.linkedin.com/sharing/share-offsite/?url=test',
    'https://pinterest.com/pin/create/button/?url=test',
  ];

  it.each(shareUrls)('does not store share intent URL %s', (url) => {
    expect(socialFromHref(url)).toHaveLength(0);
  });

  it('does not store share URL from data-social-url (Elementor-style)', () => {
    const links = socialFromBody(
      '<span aria-label="Facebook" data-social-url="https://www.facebook.com/sharer/sharer.php?u=x"></span>',
    );
    expect(links.filter((l) => l.platform === 'Facebook')).toHaveLength(0);
  });

  it('does not store share URL embedded in raw HTML', () => {
    const html = [
      '<html><body><p>Share us</p>',
      '<script>var u="https://twitter.com/intent/tweet?url=foo";</script>',
      '</body></html>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    expect(ext.getResults().socialLinks.filter((l) => l.platform === 'Twitter/X')).toHaveLength(0);
  });

  it('still stores real profile links alongside share widgets', () => {
    const links = socialFromBody([
      '<a href="https://www.facebook.com/sharer/sharer.php?u=x">Share</a>',
      '<a href="https://www.facebook.com/MyBusinessPage">Page</a>',
      '<a href="https://twitter.com/intent/tweet?url=x">Tweet</a>',
      '<a href="https://twitter.com/myhandle">Follow</a>',
    ].join(''));
    expect(links.some((l) => l.platform === 'Facebook' && l.url.includes('MyBusinessPage'))).toBe(true);
    expect(links.some((l) => l.platform === 'Twitter/X' && l.url.includes('myhandle'))).toBe(true);
    expect(links.some((l) => l.url.includes('sharer') || l.url.includes('intent'))).toBe(false);
  });

  it('isSocialShareIntentUrl identifies common share paths', () => {
    const { isSocialShareIntentUrl } = globalThis.LeadExtractor;
    expect(isSocialShareIntentUrl('https://facebook.com/sharer?u=1')).toBe(true);
    expect(isSocialShareIntentUrl('https://twitter.com/intent/tweet')).toBe(true);
    expect(isSocialShareIntentUrl('https://www.facebook.com/MyBusinessPage')).toBe(false);
    expect(isSocialShareIntentUrl('https://twitter.com/myhandle')).toBe(false);
  });
});

describe('LeadExtractor — Google Business URLs (6.42)', () => {
  function canonical(href) {
    return makeExtractor()._canonicalSocialUrl(href);
  }

  function socialFromHref(href) {
    const html = `<html><body><a href="${href}">GBP</a></body></html>`;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    return ext.getResults().socialLinks;
  }

  it('normalizes g.page slug — strips trailing slash and utm params', () => {
    expect(canonical('https://g.page/acme-corp/?utm_source=website&fbclid=abc')).toBe(
      'https://g.page/acme-corp',
    );
  });

  it('normalizes maps.app.goo.gl short link — strips tracking params', () => {
    expect(canonical('https://maps.app.goo.gl/AbCdEf123?utm_source=site&fbclid=x')).toBe(
      'https://maps.app.goo.gl/AbCdEf123',
    );
  });

  it('keeps only cid on maps.google.com business links', () => {
    const cid = '1234567890123456789';
    expect(canonical(`https://maps.google.com/maps?cid=${cid}&utm_source=x`)).toBe(
      `https://maps.google.com/maps?cid=${cid}`,
    );
  });

  it('detects g.page as Google Business social link', () => {
    const links = socialFromHref('https://g.page/my-business');
    expect(links).toHaveLength(1);
    expect(links[0].platform).toBe('Google Business');
    expect(links[0].url).toBe('https://g.page/my-business');
  });

  it('detects maps.app.goo.gl as Google Business social link', () => {
    const links = socialFromHref('https://maps.app.goo.gl/xyzABC123');
    expect(links).toHaveLength(1);
    expect(links[0].platform).toBe('Google Business');
    expect(links[0].url).toBe('https://maps.app.goo.gl/xyzABC123');
  });

  it('dedupes g.page href with and without tracking params', () => {
    const html = [
      '<html><body>',
      '<a href="https://g.page/acme-corp">A</a>',
      '<a href="https://g.page/acme-corp/?utm_source=footer">B</a>',
      '</body></html>',
    ].join('');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ext = makeExtractor();
    ext.scanPage(doc, html);
    const gbiz = ext.getResults().socialLinks.filter((l) => l.platform === 'Google Business');
    expect(gbiz).toHaveLength(1);
    expect(gbiz[0].url).toBe('https://g.page/acme-corp');
  });
});

describe('LeadExtractor — blacklist', () => {
  it('blocks default noreply and throwaway domains', () => {
    const ext = makeExtractor();
    ext._addEmail('noreply@company.com', 'test');
    ext._addEmail('user@mailinator.com', 'test');
    ext._addEmail('hello@real-business.co', 'test');
    const emails = ext.getResults().emails.map((e) => e.email);
    expect(emails).not.toContain('noreply@company.com');
    expect(emails).not.toContain('user@mailinator.com');
    expect(emails).toContain('hello@real-business.co');
  });

  it('respects custom blacklist entries', () => {
    const ext = makeExtractor({ blacklist: ['blocked.co', 'spam'] });
    ext._addEmail('info@blocked.co', 'test');
    ext._addEmail('spam@agency.com', 'test');
    ext._addEmail('valid@agency.com', 'test');
    const emails = ext.getResults().emails.map((e) => e.email);
    expect(emails).toEqual(['valid@agency.com']);
  });

  it('exposes DEFAULT_BLACKLIST_DOMAINS on window', () => {
    const list = globalThis.DEFAULT_BLACKLIST_DOMAINS;
    expect(Array.isArray(list)).toBe(true);
    expect(list).toContain('noreply');
    expect(list).toContain('mailinator.com');
  });
});
