import { describe, it, expect } from 'vitest';

const { buildGraph } = globalThis.GraphBuilder;

describe('GraphBuilder.buildGraph — hub per contact', () => {
  it('creates separate business nodes for GMaps contacts', () => {
    const sessions = [{
      id: 'g1',
      type: 'gmaps',
      name: 'Google Maps — 3 businesses',
      createdAt: '2026-05-27T10:00:00.000Z',
      contacts: [
        { email: 'a@pizza.com', gmapsData: { name: 'Pizza Place' }, sourceUrl: 'https://pizza.com' },
        { email: 'b@cafe.com', gmapsData: { name: 'Corner Cafe' }, sourceUrl: 'https://cafe.com' },
        { phone: '+1 555 0100', gmapsData: { name: 'Auto Shop' }, sourceUrl: 'https://autoshop.com' },
      ],
    }];

    const { nodes, links } = buildGraph(sessions);
    const businesses = nodes.filter(n => n.type === 'business');

    expect(businesses).toHaveLength(3);
    expect(businesses.map(n => n.label).sort()).toEqual(['Auto Shop', 'Corner Cafe', 'Pizza Place']);
    expect(nodes.some(n => n.label.startsWith('Google Maps'))).toBe(false);
    expect(links.some(l => l.edgeType === 'has_email')).toBe(true);
  });

  it('creates domain nodes per sourceUrl for CSV sessions', () => {
    const sessions = [{
      id: 'c1',
      type: 'csv',
      name: 'urls.csv',
      createdAt: '2026-05-27T10:00:00.000Z',
      contacts: [
        { email: 'hi@alpha.com', sourceUrl: 'https://www.alpha.com/page' },
        { email: 'hey@beta.io', sourceUrl: 'https://beta.io' },
      ],
    }];

    const { nodes } = buildGraph(sessions);
    const domains = nodes.filter(n => n.type === 'domain');

    expect(domains.map(n => n.label).sort()).toEqual(['alpha.com', 'beta.io']);
    expect(nodes.some(n => n.label === 'urls.csv')).toBe(false);
  });

  it('uses session name as fallback when sourceUrl is missing', () => {
    const sessions = [{
      id: 'm1',
      type: 'manual',
      name: 'example.com',
      contacts: [{ email: 'test@example.com' }],
    }];

    const { nodes } = buildGraph(sessions);
    expect(nodes.some(n => n.type === 'domain' && n.label === 'example.com')).toBe(true);
  });
});

describe('GraphBuilder.buildGraph — edges', () => {
  it('adds shared_email edges between hubs with the same email', () => {
    const sessions = [{
      id: 's1',
      type: 'manual',
      name: 'batch',
      contacts: [
        { email: 'shared@vendor.com', sourceUrl: 'https://alpha.com' },
        { email: 'shared@vendor.com', sourceUrl: 'https://beta.com' },
      ],
    }];

    const { links } = buildGraph(sessions);
    expect(links.some(l => l.edgeType === 'shared_email' && l.sharedEmail === 'shared@vendor.com')).toBe(true);
  });

  it('adds shared_phone edges between hubs with the same phone', () => {
    const sessions = [{
      id: 's2',
      type: 'manual',
      name: 'batch',
      contacts: [
        { phone: '+1 555 9999', sourceUrl: 'https://alpha.com' },
        { phone: '+1 555 9999', sourceUrl: 'https://beta.com' },
      ],
    }];

    const { links } = buildGraph(sessions);
    expect(links.some(l => l.edgeType === 'shared_phone')).toBe(true);
  });

  it('links business hub to website domain when different from business name', () => {
    const sessions = [{
      id: 'g2',
      type: 'gmaps',
      name: 'Google Maps — 1 businesses',
      contacts: [{
        gmapsData: { name: 'Joe\'s Pizza' },
        sourceUrl: 'https://joespizza.com',
        phone: '+1 555 0001',
      }],
    }];

    const { nodes, links } = buildGraph(sessions);
    expect(nodes.some(n => n.type === 'domain' && n.label === 'joespizza.com')).toBe(true);
    expect(links.some(l => l.edgeType === 'has_website')).toBe(true);
  });
});

describe('GraphBuilder.buildGraph — social nodes', () => {
  it('creates social nodes linked to hub', () => {
    const sessions = [{
      id: 's3',
      type: 'manual',
      name: 'site.com',
      contacts: [{
        email: 'a@site.com',
        sourceUrl: 'https://site.com',
        socialLinks: [{ platform: 'LinkedIn', url: 'https://linkedin.com/company/acme' }],
      }],
    }];

    const { nodes, links } = buildGraph(sessions);
    expect(nodes.some(n => n.type === 'social' && n.platform === 'LinkedIn')).toBe(true);
    expect(links.some(l => l.edgeType === 'has_social')).toBe(true);
  });
});
