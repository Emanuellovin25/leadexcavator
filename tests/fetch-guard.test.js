import { describe, it, expect } from 'vitest';
import { isWafOrBlockHtml, shouldTabFallback } from '../utils/fetch-guard.js';

describe('fetch-guard', () => {
  describe('isWafOrBlockHtml', () => {
    it('detects Cloudflare challenge pages', () => {
      const html = '<html><title>Just a moment...</title><body>Checking your browser before accessing example.com. Ray ID: abc</body></html>';
      expect(isWafOrBlockHtml(html)).toBe(true);
    });

    it('ignores normal pages with contact content', () => {
      const html = '<html><body><main><footer>Contact us at info@example.com</footer></main></body></html>';
      expect(isWafOrBlockHtml(html)).toBe(false);
    });

    it('detects short access denied pages', () => {
      expect(isWafOrBlockHtml('<html><body>Access denied</body></html>')).toBe(true);
    });
  });

  describe('shouldTabFallback', () => {
    it('returns true for 403 on page fetches', () => {
      expect(shouldTabFallback({ ok: false, status: 403, html: '' }, 'page')).toBe(true);
    });

    it('returns false for probes', () => {
      expect(shouldTabFallback({ ok: false, status: 403, html: '' }, 'probe')).toBe(false);
    });

    it('returns true for 200 WAF HTML', () => {
      const html = '<html>cdn-cgi/challenge-platform/h/b</html>';
      expect(shouldTabFallback({ ok: true, status: 200, html }, 'page')).toBe(true);
    });
  });
});
