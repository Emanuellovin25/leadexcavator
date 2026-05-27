import { describe, it, expect, vi, afterEach } from 'vitest';

const ORIGIN = 'https://example.com';
const ORIGIN_URL = `${ORIGIN}/`;

const HOME_HTML = `<!DOCTYPE html><html><body>
  <a href="${ORIGIN}/about">About</a>
  <a href="${ORIGIN}/contact">Contact</a>
  <a href="${ORIGIN}/blog/post-1">Blog</a>
</body></html>`;

/** Mock fetchFn: empty sitemap/robots, optional homepage response when no homeHtml. */
function makeFetchFn({ fetched, homeResponse, sitemapXml } = {}) {
  const list = fetched || [];
  return vi.fn(async (url) => {
    list.push(url);
    if (sitemapXml && url.includes('sitemap.xml')) {
      return { html: sitemapXml, status: 200 };
    }
    if (url.includes('sitemap') || url.endsWith('/robots.txt')) {
      return { html: '', status: 404 };
    }
    if (homeResponse && (url === ORIGIN_URL || url === ORIGIN)) {
      return homeResponse;
    }
    return { html: '', status: 404 };
  });
}

const CONTACT_PROBE_SUFFIXES = [
  '/contact-us',
];

function contactProbeFetches(fetched) {
  return fetched.filter((u) => {
    const clean = u.replace(/\/$/, '');
    if (clean === `${ORIGIN}/contact`) return true;
    return CONTACT_PROBE_SUFFIXES.some((s) => clean === `${ORIGIN}${s}`);
  });
}

const FALLBACK_PROBE_SUFFIXES = [
  '/contact', '/contact-us', '/about', '/team', '/locations',
];

function fallbackProbeFetches(fetched) {
  return fetched.filter((u) => {
    const clean = u.replace(/\/$/, '');
    return FALLBACK_PROBE_SUFFIXES.some((s) => clean === `${ORIGIN}${s}`);
  });
}

const DISCOVERY_CACHE_KEY = 'le_discovery_example.com';

function installSessionStorageMock(store = {}) {
  globalThis.chrome = {
    storage: {
      session: {
        get: vi.fn(async (keys) => {
          const list = Array.isArray(keys) ? keys : [keys];
          const out = {};
          for (const k of list) out[k] = store[k];
          return out;
        }),
        set: vi.fn(async (obj) => {
          Object.assign(store, obj);
        }),
      },
    },
  };
}

describe('LeadExtractor.createDedupFetchFn', () => {
  it('fetches each normalized URL only once', async () => {
    let calls = 0;
    const base = vi.fn(async (url) => {
      calls++;
      return { html: `<html>${url}</html>`, status: 200 };
    });
    const fetchFn = globalThis.LeadExtractor.createDedupFetchFn(base);

    await fetchFn(`${ORIGIN}/contact`);
    await fetchFn(`${ORIGIN}/contact/`);
    await fetchFn(`${ORIGIN}/contact#team`);

    expect(calls).toBe(1);
    expect(base).toHaveBeenCalledTimes(1);
    expect(fetchFn.fetchCount()).toBe(1);
    expect(fetchFn.fetchedUrls()).toEqual(new Set([`${ORIGIN}/contact`]));
  });

  it('coalesces concurrent duplicate requests', async () => {
    let calls = 0;
    const base = vi.fn(async (url) => {
      calls++;
      await new Promise((r) => setTimeout(r, 15));
      return { html: `<html>${url}</html>`, status: 200 };
    });
    const fetchFn = globalThis.LeadExtractor.createDedupFetchFn(base);

    const [a, b] = await Promise.all([
      fetchFn(`${ORIGIN}/about`),
      fetchFn(`${ORIGIN}/about/`),
    ]);

    expect(calls).toBe(1);
    expect(a).toEqual(b);
  });

  it('dedupes overlapping discovery probe and multi-page fetch', async () => {
    const fetched = [];
    const base = vi.fn(async (url) => {
      fetched.push(url);
      await new Promise((r) => setTimeout(r, 5));
      if (url.replace(/\/$/, '') === `${ORIGIN}/contact`) {
        return { html: '<html><body>Contact</body></html>', status: 200 };
      }
      if (url.includes('sitemap') || url.endsWith('/robots.txt')) {
        return { html: '', status: 404 };
      }
      return { html: '', status: 404 };
    });
    const fetchFn = globalThis.LeadExtractor.createDedupFetchFn(base);
    const html = `<!DOCTYPE html><html><body><a href="${ORIGIN}/blog">Blog</a></body></html>`;

    await Promise.all([
      globalThis.LeadExtractor.discoverAllPages(ORIGIN_URL, fetchFn, 150, { homeHtml: html }),
      fetchFn(`${ORIGIN}/contact/`),
    ]);

    const contactFetches = fetched.filter(
      (u) => u.replace(/\/$/, '') === `${ORIGIN}/contact`,
    );
    expect(contactFetches).toHaveLength(1);
  });
});

describe('LeadExtractor.normalizeFetchUrl', () => {
  it('strips hash and trailing slash', () => {
    expect(globalThis.LeadExtractor.normalizeFetchUrl(`${ORIGIN}/contact/`)).toBe(`${ORIGIN}/contact`);
    expect(globalThis.LeadExtractor.normalizeFetchUrl(`${ORIGIN}/contact#form`)).toBe(`${ORIGIN}/contact`);
  });
});

describe('LeadExtractor.discoverAllPages — session cache', () => {
  afterEach(() => {
    delete globalThis.chrome;
  });

  it('returns cached pages without fetching sitemap on second scan', async () => {
    const store = {
      [DISCOVERY_CACHE_KEY]: {
        pages: [`${ORIGIN}/about`, `${ORIGIN}/contact`],
        cachedAt: Date.now(),
      },
    };
    installSessionStorageMock(store);
    const fetched = [];
    const fetchFn = makeFetchFn({ fetched });

    const pages = await globalThis.LeadExtractor.discoverAllPages(
      ORIGIN_URL,
      fetchFn,
      150,
      { homeHtml: HOME_HTML },
    );

    expect(pages).toEqual([`${ORIGIN}/about`, `${ORIGIN}/contact`]);
    expect(fetched.filter((u) => u.includes('sitemap'))).toHaveLength(0);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('refetches when cache entry is expired', async () => {
    const store = {
      [DISCOVERY_CACHE_KEY]: {
        pages: [`${ORIGIN}/stale`],
        cachedAt: Date.now() - 31 * 60 * 1000,
      },
    };
    installSessionStorageMock(store);
    const fetched = [];
    const fetchFn = makeFetchFn({ fetched });

    const pages = await globalThis.LeadExtractor.discoverAllPages(
      ORIGIN_URL,
      fetchFn,
      150,
      { homeHtml: HOME_HTML },
    );

    expect(pages).toContain(`${ORIGIN}/about`);
    expect(fetched.some((u) => u.includes('sitemap'))).toBe(true);
  });

  it('stores discovery result in session after a full run', async () => {
    const store = {};
    installSessionStorageMock(store);
    const fetched = [];
    const fetchFn = makeFetchFn({ fetched });

    await globalThis.LeadExtractor.discoverAllPages(
      ORIGIN_URL,
      fetchFn,
      150,
      { homeHtml: HOME_HTML },
    );

    expect(store[DISCOVERY_CACHE_KEY]?.pages).toContain(`${ORIGIN}/contact`);
    expect(store[DISCOVERY_CACHE_KEY]?.cachedAt).toBeGreaterThan(0);
  });
});

describe('LeadExtractor.discoverAllPages — homeHtml option', () => {
  it('skips origin fetch when homeHtml is provided', async () => {
    const fetched = [];
    const fetchFn = makeFetchFn({ fetched });

    const pages = await globalThis.LeadExtractor.discoverAllPages(
      ORIGIN_URL,
      fetchFn,
      150,
      { homeHtml: HOME_HTML },
    );

    const originFetches = fetched.filter(
      (u) => u === ORIGIN_URL || u === ORIGIN,
    );
    expect(originFetches).toHaveLength(0);
    expect(pages).toContain(`${ORIGIN}/about`);
    expect(pages).toContain(`${ORIGIN}/contact`);
    expect(pages).toContain(`${ORIGIN}/blog/post-1`);
  });

  it('fetches origin when homeHtml is omitted', async () => {
    const fetched = [];
    const fetchFn = makeFetchFn({
      fetched,
      homeResponse: { html: HOME_HTML, status: 200 },
    });

    const pages = await globalThis.LeadExtractor.discoverAllPages(
      ORIGIN_URL,
      fetchFn,
      150,
    );

    const originFetches = fetched.filter(
      (u) => u === ORIGIN_URL || u === ORIGIN,
    );
    expect(originFetches).toHaveLength(1);
    expect(pages).toContain(`${ORIGIN}/about`);
    expect(pages).toContain(`${ORIGIN}/contact`);
  });
});

describe('LeadExtractor.discoverAllPages — probe skip', () => {
  it('skips contact PROBE_PATHS when /contact is in homepage nav', async () => {
    const fetched = [];
    const fetchFn = makeFetchFn({ fetched });
    const html = `<!DOCTYPE html><html><body><a href="${ORIGIN}/contact">Contact</a></body></html>`;

    await globalThis.LeadExtractor.discoverAllPages(ORIGIN_URL, fetchFn, 150, { homeHtml: html });

    expect(contactProbeFetches(fetched)).toHaveLength(0);
  });

  it('skips contact probes when relevantPages already has a contact URL', async () => {
    const fetched = [];
    const fetchFn = makeFetchFn({ fetched });

    await globalThis.LeadExtractor.discoverAllPages(ORIGIN_URL, fetchFn, 150, {
      relevantPages: [`${ORIGIN}/en/contact`],
    });

    expect(contactProbeFetches(fetched)).toHaveLength(0);
  });

  it('skips contact probes when sitemap lists a contact page', async () => {
    const fetched = [];
    const sitemapXml = `<?xml version="1.0"?><urlset><url><loc>${ORIGIN}/contact</loc></url></urlset>`;
    const fetchFn = makeFetchFn({ fetched, sitemapXml });

    await globalThis.LeadExtractor.discoverAllPages(ORIGIN_URL, fetchFn, 150);

    expect(contactProbeFetches(fetched)).toHaveLength(0);
  });

  it('still probes contact paths when sitemap and homepage have no internal links', async () => {
    const fetched = [];
    const fetchFn = makeFetchFn({ fetched });
    const html = `<!DOCTYPE html><html><body><p>No internal links</p></body></html>`;

    await globalThis.LeadExtractor.discoverAllPages(ORIGIN_URL, fetchFn, 150, { homeHtml: html });

    expect(contactProbeFetches(fetched).length).toBeGreaterThan(0);
  });

  it('probes at most 5 fallback paths when discovery finds no pages', async () => {
    const fetched = [];
    const fetchFn = makeFetchFn({ fetched });
    const html = `<!DOCTYPE html><html><body><p>Static</p></body></html>`;

    await globalThis.LeadExtractor.discoverAllPages(ORIGIN_URL, fetchFn, 150, { homeHtml: html });

    const probes = fallbackProbeFetches(fetched);
    expect(probes.length).toBeLessThanOrEqual(5);
    expect(probes).toContain(`${ORIGIN}/contact`);
    expect(probes).toContain(`${ORIGIN}/about`);
    expect(fetched.some((u) => u.includes('/privacy'))).toBe(false);
    expect(fetched.some((u) => u.includes('/departments'))).toBe(false);
    expect(fetched.some((u) => u.includes('/reach-us'))).toBe(false);
  });

  it('skips fallback probes when homepage already has internal links', async () => {
    const fetched = [];
    const fetchFn = makeFetchFn({ fetched });
    const html = `<!DOCTYPE html><html><body><a href="${ORIGIN}/blog">Blog</a></body></html>`;

    const pages = await globalThis.LeadExtractor.discoverAllPages(ORIGIN_URL, fetchFn, 150, { homeHtml: html });

    expect(fallbackProbeFetches(fetched).length).toBe(0);
    expect(pages.some((u) => u.replace(/\/$/, '') === `${ORIGIN}/blog`)).toBe(true);
  });
});

describe('LeadExtractor.detectRelevantPages — DOM links only', () => {
  it('returns only real nav/footer links — no guessed fallback paths', () => {
    const html = `<!DOCTYPE html><html><body>
      <nav><a href="${ORIGIN}/custom-contact">Reach us</a></nav>
    </body></html>`;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const pages = globalThis.LeadExtractor.detectRelevantPages(doc, ORIGIN_URL);

    expect(pages).toEqual([`${ORIGIN}/custom-contact`]);
    expect(pages.some((u) => u.includes('/privacy'))).toBe(false);
    expect(fallbackProbeFetches(pages).length).toBe(0);
  });
});

describe('LeadExtractor._probeCategoryKnown', () => {
  it('matches URL path keywords', () => {
    const known = new Set([`${ORIGIN}/about-us`]);
    expect(globalThis.LeadExtractor._probeCategoryKnown(known, ['about'])).toBe(true);
    expect(globalThis.LeadExtractor._probeCategoryKnown(known, ['contact'])).toBe(false);
  });
});

describe('LeadExtractor.discoverAllPages — adaptive fetch kind', () => {
  it('tags sitemap, robots, and fallback probes with kind probe', async () => {
    const calls = [];
    const fetchFn = vi.fn(async (url, opts) => {
      calls.push({ url, kind: opts?.kind });
      if (url.includes('sitemap') || url.endsWith('/robots.txt')) {
        return { html: '', status: 404 };
      }
      return { html: '', status: 404 };
    });
    const html = `<!DOCTYPE html><html><body><a href="${ORIGIN}/blog">Blog</a></body></html>`;

    await globalThis.LeadExtractor.discoverAllPages(ORIGIN_URL, fetchFn, 150, {
      homeHtml: html,
      useDiscoveryCache: false,
    });

    const discoveryProbes = calls.filter(
      (c) => c.url.includes('sitemap') || c.url.endsWith('/robots.txt') || fallbackProbeFetches([c.url]).length,
    );
    expect(discoveryProbes.length).toBeGreaterThan(0);
    expect(discoveryProbes.every((c) => c.kind === 'probe')).toBe(true);
  });

  it('tags homepage fetch with kind page when homeHtml is omitted', async () => {
    const calls = [];
    const fetchFn = vi.fn(async (url, opts) => {
      calls.push({ url, kind: opts?.kind });
      if (url === ORIGIN_URL || url === ORIGIN) {
        return { html: HOME_HTML, status: 200 };
      }
      if (url.includes('sitemap') || url.endsWith('/robots.txt')) {
        return { html: '', status: 404 };
      }
      return { html: '', status: 404 };
    });

    await globalThis.LeadExtractor.discoverAllPages(ORIGIN_URL, fetchFn, 150, {
      useDiscoveryCache: false,
    });

    const homeFetch = calls.find((c) => c.url === ORIGIN_URL || c.url === ORIGIN);
    expect(homeFetch?.kind).toBe('page');
  });
});

describe('LeadExtractor — early exit crawl', () => {
  const LE = globalThis.LeadExtractor;

  it('scorePageUrl ranks contact above about', () => {
    expect(LE.scorePageUrl(`${ORIGIN}/contact`)).toBe(10);
    expect(LE.scorePageUrl(`${ORIGIN}/about-us`)).toBe(8);
    expect(LE.scorePageUrl(`${ORIGIN}/blog/post`)).toBe(0);
  });

  it('shouldEarlyExitCrawl requires email and phone from high-value pages', () => {
    expect(LE.shouldEarlyExitCrawl({ hasHighValueEmail: true, hasHighValuePhone: false })).toBe(false);
    expect(LE.shouldEarlyExitCrawl({ hasHighValueEmail: false, hasHighValuePhone: true })).toBe(false);
    expect(LE.shouldEarlyExitCrawl({ hasHighValueEmail: true, hasHighValuePhone: true })).toBe(true);
  });

  it('seedEarlyExitState uses Phase A only on high-value tab URLs', () => {
    const results = { emails: [{ email: 'a@x.com' }], phones: [{ phone: '+1' }] };
    expect(LE.seedEarlyExitState(`${ORIGIN}/`, results)).toEqual({
      hasHighValueEmail: false,
      hasHighValuePhone: false,
    });
    expect(LE.seedEarlyExitState(`${ORIGIN}/contact`, results)).toEqual({
      hasHighValueEmail: true,
      hasHighValuePhone: true,
    });
  });

  it('updateEarlyExitState ignores low-score pages', () => {
    const ext = new LE({ sourceUrl: ORIGIN_URL });
    ext._addEmail('info@site.com', 'test');
    const before = ext.getResults();
    ext._addPhone('+12123351846');
    const after = ext.getResults();
    const state = { hasHighValueEmail: false, hasHighValuePhone: false };

    const next = LE.updateEarlyExitState(`${ORIGIN}/blog/news`, state, before, after);
    expect(next).toEqual(state);
    expect(LE.shouldEarlyExitCrawl(next)).toBe(false);
  });

  it('updateEarlyExitState merges contacts from score ≥8 pages', () => {
    const ext = new LE({ sourceUrl: ORIGIN_URL });
    const empty = ext.getResults();

    ext._addEmail('hello@acme.co', 'test');
    const withEmail = ext.getResults();
    let state = LE.updateEarlyExitState(
      `${ORIGIN}/about`,
      { hasHighValueEmail: false, hasHighValuePhone: false },
      empty,
      withEmail,
    );
    expect(state.hasHighValueEmail).toBe(true);
    expect(LE.shouldEarlyExitCrawl(state)).toBe(false);

    ext._addPhone('+12123351846');
    state = LE.updateEarlyExitState(
      `${ORIGIN}/team`,
      state,
      withEmail,
      ext.getResults(),
    );
    expect(state.hasHighValuePhone).toBe(true);
    expect(LE.shouldEarlyExitCrawl(state)).toBe(true);
  });
});
