import { describe, it, expect } from 'vitest';

/**
 * Faza 6 — accuracy regression anchors (task 6.51).
 * Entity decode, split DOM email, profile.php, early-exit, libphonenumber E.164.
 */

const LE = globalThis.LeadExtractor;

function makeExtractor(options = {}) {
  return new LE({ sourceUrl: 'https://example.com', ...options });
}

describe('Phase 6 accuracy regression (6.51)', () => {
  describe('HTML entity email decode', () => {
    it('decodes chained numeric and hex entities in one address', () => {
      const ext = makeExtractor();
      ext._ingestText('Write sales&#64;shop&#x2e;acme&#46;co today', 'plain');
      expect(ext.getResults().emails.map((e) => e.email)).toContain('sales@shop.acme.co');
    });
  });

  describe('split DOM email', () => {
    it('joins address parts split across class=email spans', () => {
      const html = [
        '<div class="email">',
        '<span>info</span>',
        '<span>@</span>',
        '<span>phase6-regression.co</span>',
        '</div>',
      ].join('');
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const ext = makeExtractor();
      ext.scanPage(doc);
      const row = ext.getResults().emails.find((e) => e.email === 'info@phase6-regression.co');
      expect(row).toBeDefined();
      expect(row.source).toBe('fragmented-dom');
    });
  });

  describe('Facebook profile.php?id=', () => {
    it('stores numeric profile.php?id= and prefers it over a second Facebook href', () => {
      const id = '100064876758732';
      const profileHtml = [
        '<a href="https://www.facebook.com/profile.php?id=',
        id,
        '">Person</a>',
      ].join('');
      const doc = new DOMParser().parseFromString(profileHtml, 'text/html');
      const ext = makeExtractor();
      ext.scanPage(doc, profileHtml);
      const fb = ext.getResults().socialLinks.find((l) => l.platform === 'Facebook');
      expect(fb?.url).toBe(`https://www.facebook.com/profile.php?id=${id}`);

      const bothHtml = [
        profileHtml,
        '<a href="https://www.facebook.com/MyBiz">Biz</a>',
      ].join('');
      const doc2 = new DOMParser().parseFromString(bothHtml, 'text/html');
      const ext2 = makeExtractor();
      ext2.scanPage(doc2, bothHtml);
      expect(ext2.getResults().socialLinks.filter((l) => l.platform === 'Facebook')).toHaveLength(1);
    });
  });

  describe('early-exit crawl', () => {
    const ORIGIN = 'https://acme.co';

    it('signals stop after high-value email and phone from score ≥8 pages', () => {
      const ext = new LE({ sourceUrl: `${ORIGIN}/contact` });
      const phaseA = {
        emails: [{ email: 'hello@acme.co' }],
        phones: [{ phone: '+12123351846' }],
      };
      let state = LE.seedEarlyExitState(`${ORIGIN}/contact`, phaseA);
      expect(LE.shouldEarlyExitCrawl(state)).toBe(true);

      const emptyExt = new LE({ sourceUrl: ORIGIN });
      const empty = emptyExt.getResults();
      emptyExt._addEmail('team@acme.co', 'test');
      const withEmail = emptyExt.getResults();
      state = LE.updateEarlyExitState(
        `${ORIGIN}/about`,
        { hasHighValueEmail: false, hasHighValuePhone: false },
        empty,
        withEmail,
      );
      expect(state.hasHighValueEmail).toBe(true);
      expect(LE.shouldEarlyExitCrawl(state)).toBe(false);

      emptyExt._addPhone('+40721000000');
      state = LE.updateEarlyExitState(
        `${ORIGIN}/team`,
        state,
        withEmail,
        emptyExt.getResults(),
      );
      expect(state.hasHighValuePhone).toBe(true);
      expect(LE.shouldEarlyExitCrawl(state)).toBe(true);
    });

    it('does not early-exit when contacts only come from low-score pages', () => {
      const ext = new LE({ sourceUrl: `${ORIGIN}/` });
      const before = ext.getResults();
      ext._addEmail('news@acme.co', 'test');
      ext._addPhone('+12123351846');
      const after = ext.getResults();
      const state = LE.updateEarlyExitState(
        `${ORIGIN}/blog/announcement`,
        { hasHighValueEmail: false, hasHighValuePhone: false },
        before,
        after,
      );
      expect(LE.shouldEarlyExitCrawl(state)).toBe(false);
    });
  });

  describe('libphonenumber E.164', () => {
    it('normalizes German local mobile from .de TLD context', () => {
      const ext = makeExtractor({ sourceUrl: 'https://firma.de/kontakt' });
      expect(LE.inferCountryFromUrl('https://firma.de/kontakt')).toBe('de');
      expect(ext._normalizePhone('0151 23456789')).toBe('+4915123456789');
    });

    it('scanPage deduplicates local and E.164 for same RO mobile', () => {
      const html = [
        '<p>Call <a href="tel:+40752667733">+40 752 667 733</a> or 0752 667 733</p>',
      ].join('');
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const ext = makeExtractor({ sourceUrl: 'https://firma.ro/contact' });
      ext.scanPage(doc, html);
      const phones = ext.getResults().phones.map((p) => p.phone);
      expect(phones.filter((p) => p === '+40752667733')).toHaveLength(1);
    });
  });

  describe('combined contact-page fixture', () => {
    it('extracts entity email, split DOM phone, tel link, and profile.php in one scan', () => {
      const id = '123456789012345';
      const html = [
        '<html><body>',
        '<p>Email: support&#64;combined&#46;fixture.io</p>',
        '<div class="phone">',
        '<span>(212)</span><span>335</span><span>-1846</span>',
        '</div>',
        '<a href="tel:+12123351846">Call</a>',
        `<a href="https://www.facebook.com/profile.php?id=${id}">FB</a>`,
        '</body></html>',
      ].join('');
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const ext = makeExtractor({ sourceUrl: 'https://combined-fixture.io/' });
      ext.scanPage(doc, html);

      const { emails, phones, socialLinks } = ext.getResults();
      expect(emails.some((e) => e.email === 'support@combined.fixture.io')).toBe(true);
      expect(phones.some((p) => p.phone === '+12123351846')).toBe(true);
      expect(
        socialLinks.some(
          (l) => l.platform === 'Facebook' && l.url === `https://www.facebook.com/profile.php?id=${id}`,
        ),
      ).toBe(true);
    });
  });
});
