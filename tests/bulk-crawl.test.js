import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { contactFallbackUrls } = require('../utils/scan-contact-urls.js');

const { LeadExtractor, Config } = globalThis;

const ORIGIN = 'https://acme.ro';
const ORIGIN_URL = `${ORIGIN}/`;

const HOME_HTML = `<!DOCTYPE html><html><body>
  <a href="mailto:hello@acme.ro">hello@acme.ro</a>
  <a href="${ORIGIN}/contact">Contact</a>
</body></html>`;

const CONTACT_HTML = `<!DOCTYPE html><html><body>
  <a href="tel:+40752667733">+40 752 667 733</a>
</body></html>`;

function makeFetchFn(responses) {
  const norm = (u) => {
    try { return new URL(u).href.split('#')[0].replace(/\/$/, ''); } catch (_) {
      return String(u).split('#')[0].replace(/\/$/, '');
    }
  };
  return vi.fn(async (url) => {
    const key = norm(url);
    if (responses[key]) return responses[key];
    return { html: '', status: 404 };
  });
}

describe('LeadExtractor.crawlSiteFromHtml', () => {
  it('finds phone on /contact when homepage has email only', async () => {
    const fetchFn = makeFetchFn({
      [`${ORIGIN}/contact`]: { html: CONTACT_HTML, status: 200, ok: true },
    });

    const parser = new DOMParser();
    const homeDoc = parser.parseFromString(HOME_HTML, 'text/html');
    const extractor = new LeadExtractor({ sourceUrl: ORIGIN_URL });
    extractor.scanPage(homeDoc, HOME_HTML);

    const relevantPages = LeadExtractor.detectRelevantPages(homeDoc, ORIGIN_URL);

    const result = await LeadExtractor.crawlSiteFromHtml(
      ORIGIN_URL,
      extractor,
      fetchFn,
      {
        maxAdditional: 5,
        relevantPages,
        discoveryPromise: Promise.resolve([]),
        homeDoc,
        pageConcurrency: 4,
      },
    );

    expect(result.results.emails.length).toBeGreaterThan(0);
    expect(result.results.phones.length).toBeGreaterThan(0);
    expect(result.additionalPagesScanned).toBeGreaterThan(0);
  });

  it('respects maxAdditional cap', async () => {
    const pages = [`${ORIGIN}/contact`, `${ORIGIN}/about`, `${ORIGIN}/team`];
    const responses = {};
    pages.forEach((p, i) => {
      responses[p.replace(/\/$/, '')] = {
        html: `<html><body><a href="mailto:page${i}@example.com">e</a></body></html>`,
        status: 200,
        ok: true,
      };
    });
    const fetchFn = makeFetchFn(responses);
    const parser = new DOMParser();
    const homeDoc = parser.parseFromString(HOME_HTML, 'text/html');
    const extractor = new LeadExtractor({ sourceUrl: ORIGIN_URL });
    extractor.scanPage(homeDoc, HOME_HTML);

    await LeadExtractor.crawlSiteFromHtml(
      ORIGIN_URL,
      extractor,
      fetchFn,
      {
        maxAdditional: 1,
        relevantPages: pages,
        discoveryPromise: Promise.resolve([]),
        homeDoc,
      },
    );

    const pageFetches = fetchFn.mock.calls.filter(c => c[0] !== ORIGIN_URL);
    expect(pageFetches.length).toBeLessThanOrEqual(1);
  });

  it('skipMultiPage returns homepage results without extra fetches', async () => {
    const fetchFn = makeFetchFn({});
    const parser = new DOMParser();
    const homeDoc = parser.parseFromString(HOME_HTML, 'text/html');
    const extractor = new LeadExtractor({ sourceUrl: ORIGIN_URL });
    extractor.scanPage(homeDoc, HOME_HTML);

    const result = await LeadExtractor.crawlSiteFromHtml(
      ORIGIN_URL,
      extractor,
      fetchFn,
      {
        skipMultiPage: true,
        maxAdditional: 10,
        homeDoc,
      },
    );

    expect(result.pagesScanned).toBe(1);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('LeadExtractor.createDedupFetchFn — bulk crawl', () => {
  it('fetches the same URL only once per site session', async () => {
    const base = vi.fn(async () => ({ html: '<html></html>', status: 200 }));
    const fetchFn = LeadExtractor.createDedupFetchFn(base);
    await fetchFn(`${ORIGIN}/contact`, { kind: 'page' });
    await fetchFn(`${ORIGIN}/contact/`, { kind: 'page' });
    expect(base).toHaveBeenCalledTimes(1);
  });
});

describe('Config bulk crawl constants', () => {
  it('exports BULK_URL_CONCURRENCY, BULK_BATCH_DELAY_MS, BULK_PAGE_CONCURRENCY', () => {
    expect(Config.BULK_URL_CONCURRENCY).toBe(5);
    expect(Config.BULK_BATCH_DELAY_MS).toBe(800);
    expect(Config.BULK_PAGE_CONCURRENCY).toBe(8);
  });
});

describe('ScanContactUrls — bulk 403 fallback', () => {
  it('contactFallbackUrls provides /contact paths for blocked homepage retry', () => {
    expect(contactFallbackUrls('https://blocked.example/')).toEqual([
      'https://blocked.example/contact',
      'https://blocked.example/contact-us',
    ]);
  });
});

describe('ScanFeedback.buildBulkOutcomeToasts', () => {
  it('summarizes blocked URLs and zero-contact rows', () => {
    const requireFb = createRequire(import.meta.url);
    const fbPath = require.resolve('../utils/scan-feedback.js');
    if (!globalThis.ScanFeedback) {
      // eslint-disable-next-line no-eval
      (0, eval)(require('node:fs').readFileSync(fbPath, 'utf8'));
    }
    const toasts = globalThis.ScanFeedback.buildBulkOutcomeToasts({
      totalUrls: 3,
      blockedCount: 1,
      zeroContactCount: 1,
      aggregateFetchStats: { blockedPages: 2, tabFallbackFailed: 0, fetchedOk: 5, failedOther: 0 },
    });
    expect(toasts.length).toBeGreaterThanOrEqual(2);
    expect(toasts.some(t => t.msg.includes('blocked'))).toBe(true);
  });
});
