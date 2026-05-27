import { describe, it, expect } from 'vitest';

const { isContactRevealTrigger, isSafeRevealAnchor, gatherRevealText } =
  globalThis.ContactReveal;

describe('ContactReveal — trigger text', () => {
  it('matches extended reveal phrases', () => {
    expect(isContactRevealTrigger('show email')).toBe(true);
    expect(isContactRevealTrigger('email us')).toBe(true);
    expect(isContactRevealTrigger('show address')).toBe(true);
    expect(isContactRevealTrigger('view contact info')).toBe(true);
    expect(isContactRevealTrigger('click to email')).toBe(true);
    expect(isContactRevealTrigger('expand contact')).toBe(true);
    expect(isContactRevealTrigger('unmask email')).toBe(true);
  });

  it('rejects long paragraph text and destructive actions', () => {
    expect(isContactRevealTrigger('x'.repeat(101))).toBe(false);
    expect(isContactRevealTrigger('submit order')).toBe(false);
    expect(isContactRevealTrigger('sign up for newsletter')).toBe(false);
  });

  it('requires strong signal on links', () => {
    expect(isContactRevealTrigger('contact', { isLink: true })).toBe(false);
    expect(isContactRevealTrigger('email us', { isLink: true })).toBe(true);
    expect(isContactRevealTrigger('show address', { isLink: true })).toBe(true);
  });
});

describe('ContactReveal — safe anchors', () => {
  it('allows hash and javascript anchors', () => {
    const a = document.createElement('a');
    a.href = '#contact-panel';
    expect(isSafeRevealAnchor(a)).toBe(true);
    a.href = 'javascript:void(0)';
    expect(isSafeRevealAnchor(a)).toBe(true);
  });

  it('blocks mailto and off-page navigation', () => {
    const a = document.createElement('a');
    a.href = 'mailto:sales@acme.co';
    expect(isSafeRevealAnchor(a)).toBe(false);
    a.href = '/contact';
    expect(isSafeRevealAnchor(a)).toBe(false);
  });
});

describe('ContactReveal — gatherRevealText', () => {
  it('uses aria-label when visible text is short', () => {
    const btn = document.createElement('button');
    btn.textContent = '…';
    btn.setAttribute('aria-label', 'Show email address');
    expect(gatherRevealText(btn)).toContain('show email');
    expect(isContactRevealTrigger(gatherRevealText(btn))).toBe(true);
  });
});
