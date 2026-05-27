import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  filterContactUrlsForOrigin,
  contactFallbackUrls,
  resolveContactPageUrls,
} = require('../utils/scan-contact-urls.js');

describe('ScanContactUrls', () => {
  it('dedupes same-origin contact URLs', () => {
    const urls = filterContactUrlsForOrigin('https://acme.com/', [
      'https://acme.com/contact',
      'https://www.acme.com/contact/',
      'https://other.com/contact',
    ]);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toMatch(/acme\.com\/contact/);
  });

  it('contactFallbackUrls returns /contact and /contact-us', () => {
    expect(contactFallbackUrls('https://shop.example/')).toEqual([
      'https://shop.example/contact',
      'https://shop.example/contact-us',
    ]);
  });

  it('resolveContactPageUrls prefers stored nav URLs over fallbacks', () => {
    const stored = ['https://acme.com/about-us', 'https://acme.com/contact'];
    expect(resolveContactPageUrls('https://acme.com/', stored, [])).toEqual(stored);
  });

  it('resolveContactPageUrls uses pending relevant pages for same host', () => {
    const pending = ['https://acme.com/team', 'https://acme.com/contact'];
    const resolved = resolveContactPageUrls('https://www.acme.com/page', [], pending);
    expect(resolved).toEqual(pending);
  });

  it('resolveContactPageUrls falls back to /contact paths', () => {
    expect(resolveContactPageUrls('https://acme.com/home', [], [])).toEqual([
      'https://acme.com/contact',
      'https://acme.com/contact-us',
    ]);
  });
});
