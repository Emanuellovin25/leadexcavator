import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadHistoryStats() {
  global.window = global.window || {};
  global.window.Config = {
    HISTORY_FREE_DAYS: 14,
    HISTORY_PAID_DAYS: 0,
  };
  global.window.Subscription = {
    getHistoryRetentionDays: (hasAccess) => (hasAccess ? 0 : 14),
    filterSessionsByRetention: (sessions, maxDays) => {
      if (!maxDays || maxDays <= 0) return sessions;
      const cutoff = Date.now() - maxDays * 86400000;
      return sessions.filter(s => new Date(s.createdAt).getTime() >= cutoff);
    },
  };
  const code = fs.readFileSync(path.join(root, 'utils/history-stats.js'), 'utf8');
  // eslint-disable-next-line no-eval
  eval(code);
  return global.window.HistoryStats;
}

describe('HistoryStats', () => {
  let HistoryStats;

  beforeEach(() => {
    HistoryStats = loadHistoryStats();
  });

  it('filterByRetention keeps all sessions for paid (maxDays=0)', () => {
    const sessions = [
      { id: '1', createdAt: new Date(Date.now() - 30 * 86400000).toISOString(), contacts: [] },
      { id: '2', createdAt: new Date().toISOString(), contacts: [] },
    ];
    expect(HistoryStats.filterByRetention(sessions, 0)).toHaveLength(2);
  });

  it('filterByRetention hides sessions older than 14 days for Free', () => {
    const sessions = [
      { id: '1', createdAt: new Date(Date.now() - 20 * 86400000).toISOString(), contacts: [] },
      { id: '2', createdAt: new Date().toISOString(), contacts: [{ email: 'a@b.com' }] },
    ];
    const visible = HistoryStats.filterByRetention(sessions, 14);
    expect(visible).toHaveLength(1);
    expect(visible[0].id).toBe('2');
  });

  it('resolveVisibleSessions applies retention without dropping from allSessions', () => {
    const all = [
      { id: 'old', createdAt: new Date(Date.now() - 20 * 86400000).toISOString(), contacts: [] },
      { id: 'new', createdAt: new Date().toISOString(), contacts: [{ email: 'x@y.com' }] },
    ];
    const { allSessions, visible, maxDays } = HistoryStats.resolveVisibleSessions(all, false);
    expect(allSessions).toHaveLength(2);
    expect(visible).toHaveLength(1);
    expect(maxDays).toBe(14);
    expect(HistoryStats.retentionBannerMeta(allSessions, visible).hiddenCount).toBe(1);
  });

  it('sessionToEntry converts manual session with zero contacts', () => {
    const entry = HistoryStats.sessionToEntry({
      id: 'z1',
      createdAt: new Date().toISOString(),
      name: 'example.com',
      type: 'manual',
      contacts: [],
    });
    expect(entry).toBeTruthy();
    expect(entry.emails).toHaveLength(0);
    expect(entry.phones).toHaveLength(0);
    expect(entry.contactCount).toBe(0);
  });

  it('aggregateSessions counts scans including empty sessions', () => {
    const agg = HistoryStats.aggregateSessions([
      { id: 'a', contacts: [] },
      { id: 'b', contacts: [{ email: 'a@b.com', phone: '123' }] },
    ], { phoneMode: 'all' });
    expect(agg.scans).toBe(2);
    expect(agg.emptyScans).toBe(1);
    expect(agg.emails).toBe(1);
    expect(agg.phones).toBe(1);
  });

  it('migrateScanHistoryOnce merges legacy scanHistory into le_history', () => {
    const store = {
      scanHistory: [{
        id: 'legacy1',
        timestamp: Date.now(),
        hostname: 'foo.com',
        url: 'https://foo.com',
        businessName: 'Foo',
        emails: [{ email: 'hi@foo.com' }],
        phones: [],
      }],
      le_history: { sessions: [] },
    };
    HistoryStats.migrateScanHistoryOnce(
      (keys, cb) => cb(Object.fromEntries(keys.map(k => [k, store[k]]))),
      (obj, cb) => {
        Object.assign(store, obj);
        cb?.();
      }
    );
    expect(store.le_scan_history_migrated).toBe(true);
    expect(store.le_history.sessions).toHaveLength(1);
    expect(store.le_history.sessions[0].contacts[0].email).toBe('hi@foo.com');
  });
});
