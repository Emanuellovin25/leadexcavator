import { describe, it, expect, beforeEach } from 'vitest';

const C = globalThis.Outreach.Config;
const TE = globalThis.Outreach.TemplateEngine;
const CB = globalThis.Outreach.ContextualBuilder;
const Builder = globalThis.OutreachBuilder;

describe('Outreach.Config.normalizeProblemType', () => {
  it('maps detector slugs to template buckets', () => {
    expect(C.normalizeProblemType('missing-title')).toBe('missing-title-tag');
    expect(C.normalizeProblemType('missing-viewport')).toBe('not-mobile-responsive');
    expect(C.normalizeProblemType('excessive-scripts')).toBe('heavy-page');
    expect(C.normalizeProblemType('no-json-ld')).toBe('no-schema-markup');
    expect(C.normalizeProblemType('missing-meta-description')).toBe('missing-meta-description');
  });

  it('returns generic for empty input', () => {
    expect(C.normalizeProblemType('')).toBe('generic');
    expect(C.normalizeProblemType('generic')).toBe('generic');
  });
});

describe('Outreach.Config.getIssuesForDetectors', () => {
  it('maps detector hits to issue picker ids', () => {
    const ids = C.getIssuesForDetectors([
      { type: 'missing-viewport', severity: 'high' },
      { type: 'no-cta-detected', severity: 'medium' },
    ]);
    expect(ids).toContain('weak_mobile');
    expect(ids).toContain('weak_cta');
  });
});

describe('Outreach.TemplateEngine.assemble', () => {
  beforeEach(() => {
    globalThis.Outreach.ContextualBuilder?.clearCache?.();
    globalThis.Outreach.SubjectLineEngine?.clearCache?.();
  });

  it('uses specific problem copy when detector slug is aliased', () => {
    const result = TE.assemble({
      detectorResults: [{ type: 'missing-title', severity: 'high' }],
      tone: 'founder',
      length: 'short',
      siteUrl: 'acme.com',
      businessName: 'Acme',
    });
    expect(result.problemType).toBe('missing-title-tag');
    expect(result.isContextualized).toBe(true);
    expect(result.message.toLowerCase()).toMatch(/title|seo/);
  });

  it('includes custom issue text in problem slot', () => {
    const result = TE.assemble({
      tone: 'founder',
      length: 'medium',
      siteUrl: 'acme.com',
      customIssues: ['contact form is broken'],
    });
    expect(result.message.toLowerCase()).toContain('contact form');
    expect(result.isContextualized).toBe(true);
  });

  it('uses ctaAngle from contextual builder when issues selected', () => {
    const ctx = CB.build(['weak_cta'], 'consultant-lite');
    expect(ctx.ctaAngle).toBeTruthy();

    const result = TE.assemble({
      tone: 'consultant-lite',
      length: 'medium',
      siteUrl: 'shop.com',
      manualIssues: ['weak_cta'],
    });
    expect(result.parts.cta).toBeTruthy();
    expect(result.isContextualized).toBe(true);
  });

  it('uses pageSignals for smart compliments on long messages', () => {
    const result = TE.assemble({
      tone: 'consultant-lite',
      length: 'long',
      siteUrl: 'studio.com',
      pageSignals: ['strong_hero'],
      pageData: { heroHasHeadingAndCta: true },
    });
    expect(result.parts.compliment).toBeTruthy();
    expect(result.isContextualized).toBe(true);
  });
});

describe('OutreachBuilder.buildWithSubject', () => {
  it('generates subject aligned with normalized problem type', () => {
    const result = Builder.buildWithSubject({
      detectorResults: [{ type: 'no-cta-detected', severity: 'high' }],
      tone: 'founder',
      siteUrl: 'biz.com',
      businessName: 'Biz',
    });
    expect(result.subject).toBeTruthy();
    expect(result.problemType).toBe('no-cta-detected');
  });
});
