import { describe, it, expect, vi } from 'vitest';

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
  '/contact-us', '/contactus', '/contact_us', '/reach-us', '/get-in-touch',
];

function contactProbeFetches(fetched) {
  return fetched.filter((u) => {
    const clean = u.replace(/\/$/, '');
    if (clean === `${ORIGIN}/contact`) return true;
    return CONTACT_PROBE_SUFFIXES.some((s) => clean === `${ORIGIN}${s}`);
  });
}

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

  it('still probes contact paths when no contact/about URL is known', async () => {
    const fetched = [];
    const fetchFn = makeFetchFn({ fetched });
    const html = `<!DOCTYPE html><html><body><a href="${ORIGIN}/blog">Blog</a></body></html>`;

    await globalThis.LeadExtractor.discoverAllPages(ORIGIN_URL, fetchFn, 150, { homeHtml: html });

    expect(contactProbeFetches(fetched).length).toBeGreaterThan(0);
  });
});

describe('LeadExtractor._probeCategoryKnown', () => {
  it('matches URL path keywords', () => {
    const known = new Set([`${ORIGIN}/about-us`]);
    expect(globalThis.LeadExtractor._probeCategoryKnown(known, ['about'])).toBe(true);
    expect(globalThis.LeadExtractor._probeCategoryKnown(known, ['contact'])).toBe(false);
  });
});
