/**
 * Lead Excavator — Social Detector: Social Presence Quality
 * utils/detectors/social/socialPresenceDetector.js
 *
 * Evaluates the quality of a site's social media presence based on signals
 * already extracted by LeadExtractor's _scanSocialLinks.
 * Can be used standalone (re-scans doc) or fed pre-extracted social data.
 */

'use strict';

(function () {

  // Platforms considered "primary" for most businesses
  const PRIMARY_PLATFORMS = new Set(['facebook', 'instagram', 'linkedin', 'twitter']);

  // Minimum healthy social count (any platform)
  const MIN_SOCIAL_COUNT = 1;

  /**
   * @param {Document} doc
   * @param {{ url: string, rawHtml?: string, socialLinks?: object[] }} meta
   * @returns {object[]}
   */
  function detect(doc, meta) {
    const results = [];

    // ── Gather social links ──────────────────────────────────
    // Prefer pre-extracted data from LeadExtractor to avoid double work.
    let socialLinks = [];

    if (Array.isArray(meta?.socialLinks) && meta.socialLinks.length > 0) {
      socialLinks = meta.socialLinks;
    } else {
      // Re-scan the doc for social URLs (lightweight: only <a href>)
      const QUICK_PLATFORMS = [
        { key: 'facebook',  re: /(?:facebook|fb)\.com\//i },
        { key: 'instagram', re: /instagram\.com\//i },
        { key: 'linkedin',  re: /linkedin\.com\//i },
        { key: 'twitter',   re: /(?:twitter|x)\.com\//i },
        { key: 'tiktok',    re: /tiktok\.com\//i },
        { key: 'youtube',   re: /youtube\.com\//i },
        { key: 'whatsapp',  re: /(?:wa\.me|whatsapp\.com)/i },
      ];
      const seen = new Set();
      try {
        doc.querySelectorAll('a[href]').forEach(el => {
          const href = el.getAttribute('href') || '';
          for (const { key, re } of QUICK_PLATFORMS) {
            if (re.test(href) && !seen.has(key)) {
              seen.add(key);
              socialLinks.push({ platform: key, url: href });
            }
          }
        });
      } catch (_) {}
    }

    const platformKeys = new Set(
      socialLinks.map(s => (s.platform || '').toLowerCase())
    );

    // ── 1. No social presence at all ────────────────────────
    if (platformKeys.size === 0) {
      results.push({
        type:       'no-social-presence',
        category:   'Social',
        severity:   'high',
        confidence: 0.85,
        message:    'No social media profile links found on this page. Social proof and shareability are missing.',
        metadata:   { platformsFound: [] }
      });
      return results;
    }

    // ── 2. Very sparse presence ──────────────────────────────
    if (platformKeys.size < MIN_SOCIAL_COUNT + 1) {
      results.push({
        type:       'sparse-social-presence',
        category:   'Social',
        severity:   'medium',
        confidence: 0.75,
        message:    `Only ${platformKeys.size} social platform${platformKeys.size !== 1 ? 's' : ''} linked. Consider adding more channels to broaden reach.`,
        metadata:   { platformsFound: Array.from(platformKeys) }
      });
    }

    // ── 3. Missing primary platforms ─────────────────────────
    const missingPrimary = [...PRIMARY_PLATFORMS].filter(p => !platformKeys.has(p));

    if (missingPrimary.length >= 2) {
      results.push({
        type:       'missing-primary-social',
        category:   'Social',
        severity:   'low',
        confidence: 0.7,
        message:    `Missing links to: ${missingPrimary.join(', ')}. These are high-traffic platforms for most businesses.`,
        metadata:   { missingPlatforms: missingPrimary, foundPlatforms: Array.from(platformKeys) }
      });
    }

    return results;
  }

  // ── Export ─────────────────────────────────────────────────
  if (typeof window !== 'undefined') {
    window.Detectors = window.Detectors || {};
    window.Detectors.SocialPresenceDetector = { detect };
  }

})();
