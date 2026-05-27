'use strict';

/* ═══════════════════════════════════════════════════════════
   Tech Stack Detector — item 4 of manual-scan improvements
   Detects CMS, e-commerce platforms, JS frameworks, and
   marketing tools from the page DOM + <head> HTML.
   Exposed as window.TechStackDetector = { detect }.
═══════════════════════════════════════════════════════════ */

(function () {

  const STACKS = [
    // ── CMS / Website builders ────────────────────────────
    {
      id: 'wordpress',
      label: 'WP',
      full: 'WordPress',
      test: d => !!d.querySelector('link[href*="/wp-content/"], link[href*="/wp-includes/"], script[src*="/wp-content/"], script[src*="/wp-includes/"]'),
    },
    {
      id: 'shopify',
      label: 'Shopify',
      full: 'Shopify',
      test: (d, h) => /cdn\.shopify\.com|Shopify\.theme|shopify-section/.test(h),
    },
    {
      id: 'wix',
      label: 'Wix',
      full: 'Wix',
      test: (d, h) => !!d.querySelector('#SITE_CONTAINER') || /wixstatic\.com/.test(h),
    },
    {
      id: 'squarespace',
      label: 'Sqsp',
      full: 'Squarespace',
      test: d => !!d.querySelector('meta[name="generator"][content*="Squarespace"]') || /squarespace/.test(d.body?.className || ''),
    },
    {
      id: 'webflow',
      label: 'Webflow',
      full: 'Webflow',
      test: (d, h) => !!d.querySelector('meta[name="generator"][content*="Webflow"]') || /webflow\.com/.test(h),
    },
    {
      id: 'woocommerce',
      label: 'WooComm',
      full: 'WooCommerce',
      test: (d, h) => !!d.querySelector('link[href*="woocommerce"], script[src*="woocommerce"]') || /woocommerce/.test(h + (d.body?.className || '')),
    },
    {
      id: 'magento',
      label: 'Magento',
      full: 'Magento',
      test: (d, h) => !!d.querySelector('meta[name="generator"][content*="Magento"]') || /\/mage\/|magentosite\.cloud/.test(h),
    },
    {
      id: 'joomla',
      label: 'Joomla',
      full: 'Joomla',
      test: d => !!d.querySelector('meta[name="generator"][content*="Joomla"]'),
    },
    {
      id: 'drupal',
      label: 'Drupal',
      full: 'Drupal',
      test: d => !!d.querySelector('meta[name="generator"][content*="Drupal"]'),
    },
    // ── JS Frameworks ─────────────────────────────────────
    {
      id: 'nextjs',
      label: 'Next.js',
      full: 'Next.js',
      test: (d, h) => !!d.querySelector('#__next') || /\/_next\/static\//.test(h),
    },
    {
      id: 'nuxt',
      label: 'Nuxt',
      full: 'Nuxt',
      test: (d, h) => !!d.querySelector('#__nuxt') || /\/_nuxt\//.test(h),
    },
    // ── CRM / Marketing ───────────────────────────────────
    {
      id: 'hubspot',
      label: 'HubSpot',
      full: 'HubSpot',
      test: (d, h) => /js\.hs-scripts\.com|hs-analytics\.net|hscta-iframe|hubspot\.com\/hs\/hsstatic/.test(h),
    },
    {
      id: 'klaviyo',
      label: 'Klaviyo',
      full: 'Klaviyo',
      test: (d, h) => /klaviyo\.com|klaviyo/.test(h),
    },
    {
      id: 'mailchimp',
      label: 'Mailchimp',
      full: 'Mailchimp',
      test: (d, h) => /list-manage\.com|mailchimp\.com/.test(h),
    },
    // ── Analytics / Tag Management ────────────────────────
    {
      id: 'gtm',
      label: 'GTM',
      full: 'Google Tag Manager',
      test: (d, h) => /googletagmanager\.com\/gtm\.js/.test(h),
    },
    // ── Payments ──────────────────────────────────────────
    {
      id: 'stripe',
      label: 'Stripe',
      full: 'Stripe',
      test: (d, h) => /js\.stripe\.com/.test(h),
    },
  ];

  /**
   * Detect tech stack from a document.
   * @param {Document} doc
   * @returns {{ id: string, label: string, full: string }[]}
   */
  function detect(doc) {
    if (!doc) return [];
    // Read head HTML once — substring to keep it fast
    const headHtml = ((doc.head?.innerHTML || '') + (doc.body?.className || '')).substring(0, 6000);
    const detected = [];
    for (const stack of STACKS) {
      try {
        if (stack.test(doc, headHtml)) {
          detected.push({ id: stack.id, label: stack.label, full: stack.full });
        }
      } catch (_) {}
    }
    return detected;
  }

  if (typeof window !== 'undefined') {
    window.TechStackDetector = { detect };
  }

})();
