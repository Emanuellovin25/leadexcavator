import { describe, it, expect } from 'vitest';
import { resolveFetchPriority, FETCH_PRIORITY } from '../utils/fetch-priority.js';
import { createFetchQueue } from '../utils/fetch-queue.js';

describe('fetch-priority', () => {
  it('ranks contact above about above generic page', () => {
    expect(resolveFetchPriority('https://ex.com/contact-us', 'page')).toBe(FETCH_PRIORITY.CONTACT);
    expect(resolveFetchPriority('https://ex.com/about', 'page')).toBe(FETCH_PRIORITY.ABOUT);
    expect(resolveFetchPriority('https://ex.com/blog/post-1', 'page')).toBe(FETCH_PRIORITY.PAGE);
  });

  it('ranks probes below content pages', () => {
    expect(resolveFetchPriority('https://ex.com/sitemap.xml', 'probe')).toBe(FETCH_PRIORITY.PROBE);
    expect(resolveFetchPriority('https://ex.com/contact', 'probe')).toBe(FETCH_PRIORITY.PROBE);
  });

  it('contact fetch runs before blog when both wait in queue (concurrency 1)', async () => {
    const order = [];
    const queue = createFetchQueue(1);

    let releaseHolder = () => {};
    const holder = queue.enqueue(
      () => new Promise(r => { releaseHolder = r; }),
      FETCH_PRIORITY.PROBE,
    );

    const blogP = queue.enqueue(
      async () => { order.push('blog'); },
      resolveFetchPriority('https://ex.com/blog', 'page'),
    );
    const contactP = queue.enqueue(
      async () => { order.push('contact'); },
      resolveFetchPriority('https://ex.com/contact', 'page'),
    );

    await new Promise(r => setTimeout(r, 10));
    releaseHolder();
    await holder;
    await Promise.all([blogP, contactP]);
    expect(order).toEqual(['contact', 'blog']);
  });
});
