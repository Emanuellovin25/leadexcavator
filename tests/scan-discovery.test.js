import { describe, it, expect, vi } from 'vitest';

const ORIGIN = 'https://example.com';
const ORIGIN_URL = `${ORIGIN}/`;

const HOME_HTML = `<!DOCTYPE html><html><body>
  <a href="${ORIGIN}/about">About</a>
  <a href="${ORIGIN}/contact">Contact</a>
  <a href="${ORIGIN}/blog/post-1">Blog</a>
</body></html>`;

/** Mock fetchFn: empty sitemap/robots, optional homepage response when no homeHtml. */
function makeFetchFn({ fetched, homeResponse } = {}) {
  const list = fetched || [];
  return vi.fn(async (url) => {
    list.push(url);
    if (url.includes('sitemap') || url.endsWith('/robots.txt')) {
      return { html: '', status: 404 };
    }
    if (homeResponse && (url === ORIGIN_URL || url === ORIGIN)) {
      return homeResponse;
    }
    return { html: '', status: 404 };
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
