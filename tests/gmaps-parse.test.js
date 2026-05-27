import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadScript(relativePath) {
  const code = fs.readFileSync(path.join(root, relativePath), 'utf8');
  // eslint-disable-next-line no-eval
  eval(code);
}

beforeAll(() => {
  loadScript('utils/social-patterns.js');
  loadScript('utils/gmaps-parse.js');
});

function gp() {
  return globalThis.GmapsParse || globalThis.window?.GmapsParse;
}

describe('GmapsParse.parsePlaceHtml', () => {
  it('extracts phone and website from JSON-LD LocalBusiness', () => {
    const { parsePlaceHtml, _cleanPhone } = gp();
    const html = `<!DOCTYPE html><html><head>
      <script type="application/ld+json">
      {"@type":"LocalBusiness","name":"Acme Dental","telephone":"+40 752 667 733","url":"https://acme-dental.ro"}
      </script>
    </head><body></body></html>`;

    const d = parsePlaceHtml(html, 'Preview Name');
    expect(d.name).toBe('Acme Dental');
    expect(_cleanPhone(d.phone)).toBeTruthy();
    expect(d.website).toBe('https://acme-dental.ro');
  });

  it('extracts tel: link from embedded Maps HTML', () => {
    const { parsePlaceHtml } = gp();
    const html = `<html><body>
      <a href="tel:+40752667733" data-item-id="phone:+40752667733">Call</a>
      <a data-item-id="authority" href="https://example-business.com">Website</a>
    </body></html>`;

    const d = parsePlaceHtml(html, 'Biz');
    expect(d.phone).toContain('752');
    expect(d.website).toBe('https://example-business.com');
  });

  it('extracts email from mailto link', () => {
    const { parsePlaceHtml } = gp();
    const html = `<html><body><a href="mailto:hello@clinic.ro">Email us</a></body></html>`;
    const d = parsePlaceHtml(html, 'Clinic');
    expect(d.email).toBe('hello@clinic.ro');
  });

  it('extracts Facebook social link from page HTML', () => {
    const { parsePlaceHtml } = gp();
    const html = `<html><body>
      <a href="https://www.facebook.com/acmeclinic">FB</a>
    </body></html>`;
    const d = parsePlaceHtml(html, 'Clinic');
    expect(d.socialLinks.some(s => s.platform === 'Facebook')).toBe(true);
  });

  it('falls back to previewName when no name in HTML', () => {
    const { parsePlaceHtml } = gp();
    const html = '<html><body></body></html>';
    const d = parsePlaceHtml(html, 'Fallback Name');
    expect(d.name).toBe('Fallback Name');
  });
});
