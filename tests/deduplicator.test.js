import { describe, it, expect, beforeEach } from 'vitest';

const DD = globalThis.DuplicateDetector;

beforeEach(() => {
  DD.buildHistoryIndex([]);
});

describe('DuplicateDetector._canonicalPhoneKey', () => {
  it('returns null for empty or too-short numbers', () => {
    expect(DD._canonicalPhoneKey(null)).toBeNull();
    expect(DD._canonicalPhoneKey('')).toBeNull();
    expect(DD._canonicalPhoneKey('12345')).toBeNull();
  });

  it('normalises Romanian 0040 prefix to +40', () => {
    expect(DD._canonicalPhoneKey('0040721234567')).toBe('+40721234567');
  });

  it('keeps + prefix when long enough', () => {
    expect(DD._canonicalPhoneKey('+1 555 123 4567')).toBe('+15551234567');
  });

  it('keeps leading-zero local numbers when long enough', () => {
    expect(DD._canonicalPhoneKey('0721 234 567')).toBe('0721234567');
  });

  it('accepts bare digit strings without prefix', () => {
    expect(DD._canonicalPhoneKey('5551234567')).toBe('5551234567');
  });
});

describe('DuplicateDetector.annotateSessions', () => {
  it('returns empty/null input unchanged', () => {
    expect(DD.annotateSessions([])).toEqual([]);
    expect(DD.annotateSessions(null)).toBeNull();
  });

  it('marks first contact as unique and second same-email as intra-session duplicate', () => {
    const sessions = [
      {
        id: 's1',
        name: 'Scan A',
        createdAt: '2026-05-01T10:00:00.000Z',
        contacts: [
          { email: 'team@acme.co' },
          { email: 'team@acme.co' },
        ],
      },
    ];

    DD.annotateSessions(sessions);

    expect(sessions[0].contacts[0].isDuplicate).toBe(false);
    expect(sessions[0].contacts[1].isDuplicate).toBe(true);
    expect(sessions[0].contacts[1].duplicateOf).toMatchObject({
      scope: 'intra-session',
      matchType: 'email',
      sessionId: 's1',
    });
  });

  it('marks newer session contact as cross-session duplicate of older session', () => {
    const sessions = [
      {
        id: 's-new',
        name: 'New scan',
        createdAt: '2026-05-27T10:00:00.000Z',
        contacts: [{ email: 'dup@example.com' }],
      },
      {
        id: 's-old',
        name: 'Old scan',
        createdAt: '2026-05-01T10:00:00.000Z',
        contacts: [{ email: 'dup@example.com' }],
      },
    ];

    DD.annotateSessions(sessions);

    expect(sessions[1].contacts[0].isDuplicate).toBe(false);
    expect(sessions[0].contacts[0].isDuplicate).toBe(true);
    expect(sessions[0].contacts[0].duplicateOf).toMatchObject({
      scope: 'cross-session',
      matchType: 'email',
      sessionId: 's-old',
      sessionName: 'Old scan',
    });
  });

  it('matches emails case-insensitively', () => {
    const sessions = [
      {
        id: 's2',
        name: 'Later',
        createdAt: '2026-05-20T10:00:00.000Z',
        contacts: [{ email: 'Team@Acme.CO' }],
      },
      {
        id: 's1',
        name: 'Earlier',
        createdAt: '2026-05-01T10:00:00.000Z',
        contacts: [{ email: 'team@acme.co' }],
      },
    ];

    DD.annotateSessions(sessions);

    expect(sessions[0].contacts[0].isDuplicate).toBe(true);
    expect(sessions[0].contacts[0].duplicateOf.matchType).toBe('email');
  });

  it('detects cross-session phone duplicates when canonical keys match', () => {
    const sessions = [
      {
        id: 's2',
        name: 'Later',
        createdAt: '2026-05-20T10:00:00.000Z',
        contacts: [{ phone: '+1-555-123-4567' }],
      },
      {
        id: 's1',
        name: 'Earlier',
        createdAt: '2026-05-01T10:00:00.000Z',
        contacts: [{ phone: '+1 555 123 4567' }],
      },
    ];

    DD.annotateSessions(sessions);

    expect(sessions[0].contacts[0].isDuplicate).toBe(true);
    expect(sessions[0].contacts[0].duplicateOf).toMatchObject({
      scope: 'cross-session',
      matchType: 'phone',
      sessionId: 's1',
    });
  });
});

describe('DuplicateDetector.annotateBulkContacts', () => {
  it('flags contact already present in history', () => {
    const existingSessions = [
      {
        id: 'hist-1',
        name: 'Past bulk',
        createdAt: '2026-05-01T10:00:00.000Z',
        contacts: [{ email: 'known@site.com' }],
      },
    ];
    const contacts = [{ email: 'known@site.com' }];

    DD.annotateBulkContacts(contacts, existingSessions);

    expect(contacts[0].isDuplicate).toBe(true);
    expect(contacts[0].duplicateOf).toMatchObject({
      scope: 'cross-session',
      matchType: 'email',
      sessionId: 'hist-1',
    });
  });

  it('flags second occurrence within the same bulk batch as intra-scan duplicate', () => {
    const contacts = [{ email: 'a@b.com' }, { email: 'a@b.com' }];

    DD.annotateBulkContacts(contacts, []);

    expect(contacts[0].isDuplicate).toBe(false);
    expect(contacts[1].isDuplicate).toBe(true);
    expect(contacts[1].duplicateOf).toMatchObject({
      scope: 'intra-scan',
      matchType: 'email',
      sessionId: 'current',
      sessionName: 'this scan',
    });
  });
});

describe('DuplicateDetector stats helpers', () => {
  it('getDuplicateStats counts total, duplicates, and unique', () => {
    const contacts = [
      { isDuplicate: false },
      { isDuplicate: true },
      { isDuplicate: true },
    ];

    expect(DD.getDuplicateStats(contacts)).toEqual({
      total: 3,
      duplicates: 2,
      unique: 1,
    });
    expect(DD.getDuplicateStats(null)).toEqual({ total: 0, duplicates: 0, unique: 0 });
  });

  it('countSessionDuplicates counts flagged contacts in a session', () => {
    const session = {
      contacts: [{ isDuplicate: false }, { isDuplicate: true }, { isDuplicate: true }],
    };

    expect(DD.countSessionDuplicates(session)).toBe(2);
    expect(DD.countSessionDuplicates({ contacts: [] })).toBe(0);
  });
});

describe('DuplicateDetector.buildHistoryIndex + checkContact', () => {
  it('finds email from another session but not the current one', () => {
    const sessions = [
      {
        id: 'cur',
        name: 'Current',
        createdAt: '2026-05-27T10:00:00.000Z',
        contacts: [{ email: 'me@here.com' }],
      },
      {
        id: 'other',
        name: 'Other',
        createdAt: '2026-05-01T10:00:00.000Z',
        contacts: [{ email: 'other@site.com' }],
      },
    ];

    DD.buildHistoryIndex(sessions);

    expect(DD.checkContact({ email: 'other@site.com' }, 'cur')).toMatchObject({
      matchType: 'email',
      sessionId: 'other',
    });
    expect(DD.checkContact({ email: 'me@here.com' }, 'cur')).toBeNull();
    expect(DD.checkContact({ email: 'unknown@x.com' }, 'cur')).toBeNull();
  });

  it('finds phone matches across sessions when canonical keys match', () => {
    const sessions = [
      {
        id: 's1',
        name: 'First',
        createdAt: '2026-05-01T10:00:00.000Z',
        contacts: [{ phone: '+1 555 123 4567' }],
      },
    ];

    DD.buildHistoryIndex(sessions);

    expect(DD.checkContact({ phone: '+1-555-123-4567' }, 's2')).toMatchObject({
      matchType: 'phone',
      sessionId: 's1',
    });
  });
});
