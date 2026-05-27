/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — utils/contact-reveal.js
   Detect and click UI that reveals hidden contact info (email,
   phone, address) before EXTRACT_PAGE snapshots the DOM.
═══════════════════════════════════════════════════════════ */

'use strict';

/** @type {RegExp[]} */
const REVEAL_PATTERNS = [
  /show\s+(?:e-?mail|email|phone|contact(?:\s+info)?|number|address)/,
  /view\s+(?:e-?mail|email|phone|contact(?:\s+info)?|address)/,
  /see\s+(?:e-?mail|email|phone|contact|address)/,
  /display\s+(?:contact|e-?mail|email|address|number)/,
  /\b(?:e-?mail|email)\s+us\b/,
  /\b(?:show|view|see)\s+address\b/,
  /\breveal\s+(?:e-?mail|email|contact|phone|address)\b/,
  /\breveal\b/,
  /\bdisplay\s+contact\b/,
  /\bunmask\s+(?:e-?mail|email|contact)\b/,
  /\bunmask\b/,
  /\bclick\s+(?:for|to)\s+(?:e-?mail|email|see|view|contact)/,
  /\b(?:get|view)\s+(?:our\s+)?(?:e-?mail|email|contact\s+(?:info|details))\b/,
  /\bshow\s+(?:contact\s+)?details\b/,
  /\bopen\s+contact\b/,
  /\bexpand\s+(?:contact|e-?mail|email)\b/,
  /\b(?:contact|e-?mail|email)\b.*\bexpand\b/,
  /\bcontact\s+info\b/,
  /\brequest\s+e-?mail\b/,
  /\bshow\s+(?:the\s+)?(?:e-?mail|email)\b/,
];

const EXCLUDE_RE =
  /\b(submit|subscribe|sign\s*up|sign\s*in|log\s*in|log\s*out|logout|buy\s+now|add\s+to\s+cart|checkout|delete|remove|dismiss|accept\s+all|decline|cookies?|manage\s+cookies|cancel|unsubscribe|donate|pay\s+now|download\s+now|book\s+now|schedule|reservation)\b/i;

/** Nav-style "Contact" links need an explicit reveal verb */
const LINK_STRONG_RE =
  /show|view|see|reveal|unmask|display|expand|email\s+us|click\s+(?:for|to)|open\s+contact|contact\s+info|show\s+details|get\s+(?:our\s+)?(?:e-?mail|email)/i;

const CONTACT_SIGNATURE_RE =
  /contact|about|team|address|location|phone|e-?mail|email|reach|touch/i;

/**
 * @param {string} raw
 * @returns {string}
 */
function normalizeRevealText(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * @param {Element} el
 * @returns {string}
 */
function gatherRevealText(el) {
  const parts = [
    el.textContent,
    el.getAttribute('aria-label'),
    el.getAttribute('title'),
    el.getAttribute('data-label'),
  ];
  return normalizeRevealText(parts.filter(Boolean).join(' '));
}

/**
 * @param {string} text
 * @param {{ isLink?: boolean }} [opts]
 * @returns {boolean}
 */
function isContactRevealTrigger(text, opts = {}) {
  if (!text || text.length > 100) return false;
  if (EXCLUDE_RE.test(text)) return false;
  const matched = REVEAL_PATTERNS.some((rx) => rx.test(text));
  if (!matched) return false;
  if (opts.isLink && !LINK_STRONG_RE.test(text)) return false;
  return true;
}

/**
 * @param {HTMLAnchorElement} el
 * @returns {boolean}
 */
function isSafeRevealAnchor(el) {
  const href = (el.getAttribute('href') || '').trim().toLowerCase();
  if (href.startsWith('mailto:') || href.startsWith('tel:')) return false;
  if (!href || href === '#' || href.startsWith('#') || href.startsWith('javascript:')) {
    return true;
  }
  if (el.getAttribute('role') === 'button') return true;
  if (el.hasAttribute('data-bs-toggle') || el.hasAttribute('data-toggle')) return true;
  return false;
}

/**
 * @param {Element} el
 * @returns {string}
 */
function gatherContactSignature(el) {
  const parts = [
    el.id,
    typeof el.className === 'string' ? el.className : '',
    el.getAttribute('aria-controls'),
    el.getAttribute('aria-labelledby'),
    gatherRevealText(el),
  ];
  const parent = el.closest(
    '[id*="contact" i], [class*="contact" i], [id*="email" i], [class*="email" i], [id*="address" i], [class*="address" i]'
  );
  if (parent) {
    parts.push(parent.id, typeof parent.className === 'string' ? parent.className : '');
  }
  return normalizeRevealText(parts.filter(Boolean).join(' '));
}

/**
 * Click buttons, summary, safe anchors, aria-expanded accordions, and data-action hints.
 * @param {Document} doc
 */
function clickContactRevealTriggers(doc) {
  const root = doc || document;

  root.querySelectorAll('button, [role="button"], summary').forEach((el) => {
    const txt = gatherRevealText(el);
    if (isContactRevealTrigger(txt)) {
      try {
        el.click();
      } catch (_) {}
    }
  });

  root.querySelectorAll('a').forEach((el) => {
    if (!isSafeRevealAnchor(el)) return;
    const txt = gatherRevealText(el);
    if (isContactRevealTrigger(txt, { isLink: true })) {
      try {
        el.click();
      } catch (_) {}
    }
  });

  root.querySelectorAll('[aria-expanded="false"]').forEach((el) => {
    const sig = gatherContactSignature(el);
    if (CONTACT_SIGNATURE_RE.test(sig)) {
      try {
        el.click();
      } catch (_) {}
    }
  });

  root
    .querySelectorAll(
      '[data-action*="email" i], [data-action*="contact" i], [class*="reveal-email" i], [class*="show-email" i], [class*="email-reveal" i]'
    )
    .forEach((el) => {
      if (el.matches('a') && !isSafeRevealAnchor(el)) return;
      try {
        el.click();
      } catch (_) {}
    });
}

const ContactReveal = {
  normalizeRevealText,
  gatherRevealText,
  isContactRevealTrigger,
  isSafeRevealAnchor,
  gatherContactSignature,
  clickContactRevealTriggers,
  REVEAL_PATTERNS,
  EXCLUDE_RE,
  LINK_STRONG_RE,
  CONTACT_SIGNATURE_RE,
};

if (typeof window !== 'undefined') {
  window.ContactReveal = ContactReveal;
}
