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
