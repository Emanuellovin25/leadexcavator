/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — utils/history-stats.js
   Shared history load, retention, aggregation for all UI surfaces
═══════════════════════════════════════════════════════════ */

'use strict';

window.HistoryStats = (() => {

  const MS_DAY = 86400000;

  /**
   * Plan retention window in days (0 = unlimited).
   * @param {boolean} hasAccess  Subscription.computeAccess().hasAccess
   */
  function getRetentionDays(hasAccess) {
    if (window.Subscription?.getHistoryRetentionDays) {
      return window.Subscription.getHistoryRetentionDays(hasAccess);
    }
    const cfg = typeof window !== 'undefined' ? window.Config : null;
    return hasAccess ? (cfg?.HISTORY_PAID_DAYS ?? 0) : (cfg?.HISTORY_FREE_DAYS ?? 14);
  }

  /** Filter sessions to retention window (read-side only). */
  function filterByRetention(sessions, maxDays) {
    if (window.Subscription?.filterSessionsByRetention) {
      return window.Subscription.filterSessionsByRetention(sessions, maxDays);
    }
    const list = Array.isArray(sessions) ? sessions : [];
    if (!maxDays || maxDays <= 0) return list;
    const cutoff = Date.now() - maxDays * MS_DAY;
    return list.filter(s => {
      const t = s.createdAt ? new Date(s.createdAt).getTime() : 0;
      return t >= cutoff;
    });
  }

  /** Optional UI period filter (7d, 30d, etc.) — independent of plan retention. */
  function filterByPeriod(sessions, periodDays) {
    const list = Array.isArray(sessions) ? sessions : [];
    if (!periodDays || periodDays <= 0) return list;
    const cutoff = Date.now() - periodDays * MS_DAY;
    return list.filter(s => {
      const ts = s.createdAt ? new Date(s.createdAt).getTime() : 0;
      return ts >= cutoff;
    });
  }

  /** Local calendar day key (YYYY-MM-DD). */
  function dayKeyLocal(isoOrTs) {
    const d = isoOrTs ? new Date(isoOrTs) : new Date();
    return d.toLocaleDateString('en-CA');
  }

  /** Sessions whose createdAt falls on today's local calendar day. */
  function filterToday(sessions) {
    const today = dayKeyLocal();
    return (sessions || []).filter(s => dayKeyLocal(s.createdAt) === today);
  }

  function retentionBannerMeta(allSessions, visibleSessions) {
    const all     = Array.isArray(allSessions) ? allSessions : [];
    const visible = Array.isArray(visibleSessions) ? visibleSessions : [];
    const freeDays = window.Config?.HISTORY_FREE_DAYS ?? 14;
    return {
      freeDays,
      hiddenCount: Math.max(0, all.length - visible.length),
      totalStored: all.length,
      visibleCount: visible.length,
    };
  }

  function extractCompanyFromUrl(url) {
    if (!url) return '';
    try {
      const seg = new URL(url).hostname
        .replace(/^www\./i, '')
        .split('.')[0]
        .replace(/[-_]/g, ' ');
      return seg.split(' ').filter(Boolean)
        .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
    } catch (_) { return ''; }
  }

  function resolveContactCompany(contact) {
    if (!contact) return '';
    return (
      contact.businessName ||
      contact.gmapsData?.name ||
      extractCompanyFromUrl(contact.sourceUrl) ||
      ''
    ).trim();
  }

  function contactGroupKey(contact) {
    if (!contact) return 'unknown';
    return (
      contact.gmapsData?.name ||
      contact.businessName ||
      contact.sourceUrl ||
      'unknown'
    ).trim().toLowerCase();
  }

  function _buildEntryFromContacts(session, groupContacts, groupKey) {
    const createdAt  = session.createdAt || new Date().toISOString();
    const timestamp  = new Date(createdAt).getTime();
    const date       = dayKeyLocal(createdAt);
    const first      = groupContacts[0] || {};

    const emails = [];
    const phones = [];
    const socialLinks = [];
    const seenSocial  = new Set();
    const sourceUrl   = first.sourceUrl || '';

    groupContacts.forEach(c => {
      if (c.email) emails.push({ email: c.email });
      if (c.phone) phones.push(typeof c.phone === 'string' ? c.phone : (c.phone || ''));
      (c.socialLinks || []).forEach(s => {
        const key = (s.url || '').toLowerCase();
        if (key && !seenSocial.has(key)) {
          seenSocial.add(key);
          socialLinks.push(s);
        }
      });
    });

    let hostname = 'Unknown';
    if (sourceUrl) {
      try { hostname = new URL(sourceUrl).hostname.replace(/^www\./, ''); }
      catch (_) {}
    }

    const businessName = resolveContactCompany(first) || session.name || hostname;

    return {
      id:              groupKey ? `${session.id}__${groupKey}` : session.id,
      timestamp,
      date,
      hostname,
      url:             sourceUrl,
      businessName,
      sessionType:     session.type || 'manual',
      parentSessionId: session.id,
      address:         first.address || '',
      emails,
      phones,
      socialLinks,
      contactCount:    groupContacts.length,
    };
  }

  /**
   * Convert le_history session → one or more flat entries (per business for gmaps/csv).
   * @param {object} session
   * @returns {object[]}
   */
  function sessionToEntries(session) {
    if (!session || !session.id) return [];

    const contacts = Array.isArray(session.contacts) ? session.contacts : [];
    const type     = session.type || 'manual';

    if (type === 'gmaps' || type === 'csv') {
      const groups = new Map();
      contacts.forEach(c => {
        const key = contactGroupKey(c);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(c);
      });
      const entries = [];
      groups.forEach((groupContacts, key) => {
        const entry = _buildEntryFromContacts(session, groupContacts, key);
        if (entry) entries.push(entry);
      });
      return entries;
    }

    const entry = _buildEntryFromContacts(session, contacts, '');
    return entry ? [entry] : [];
  }

  /**
   * Convert le_history session → flat entry for popup History / Recent Activity.
   * @param {object} session
   * @returns {object|null}
   */
  function sessionToEntry(session) {
    const entries = sessionToEntries(session);
    return entries.length ? entries[0] : null;
  }

  /** All sessions as display entries, newest first. */
  function sessionsToEntries(sessions) {
    return (sessions || [])
      .flatMap(s => sessionToEntries(s))
      .filter(Boolean)
      .sort((a, b) => b.timestamp - a.timestamp);
  }

  /**
   * Aggregate session list into KPI stats.
   * @param {object[]} sessions
   * @param {{ phoneMode?: 'all'|'phone-only' }} opts
   */
  function aggregateSessions(sessions, opts = {}) {
    const phoneMode = opts.phoneMode || 'all';
    let totalLeads = 0;
    let emails = 0;
    let phones = 0;
    let scans = 0;
    let emptyScans = 0;
    let mapsBusinesses = 0;
    const verif = {
      valid: 0, invalid: 0, bounce: 0, unverified: 0,
      basic_valid: 0, basic_invalid: 0, unknown: 0,
    };
    const domains = {};

    for (const s of sessions || []) {
      scans++;
      const contacts = Array.isArray(s.contacts) ? s.contacts : [];
      totalLeads += contacts.length;
      if (contacts.length === 0) emptyScans++;
      if (s.type === 'gmaps') mapsBusinesses += contacts.length;

      for (const c of contacts) {
        if (c.email) emails++;
        if (c.phone && (phoneMode === 'all' || !c.email)) phones++;

        const vs = (c.verificationStatus || 'unverified').toLowerCase();
        if (vs in verif) verif[vs]++;
        else verif.unverified++;
      }

      if (contacts.length === 0 && s.stats?.total > 0) {
        totalLeads += s.stats.total;
        emails     += s.stats.emails ?? 0;
        verif.valid         += s.stats.valid         || 0;
        verif.invalid       += s.stats.invalid       || 0;
        verif.bounce        += s.stats.bounce        || 0;
        verif.unverified    += s.stats.unverified    || 0;
        verif.basic_valid   += s.stats.basic_valid   || 0;
        verif.basic_invalid += s.stats.basic_invalid || 0;
        verif.unknown       += s.stats.unknown       || 0;
      }

      let domain = '';
      if (s.type === 'gmaps') {
        domain = sessionToEntry(s)?.hostname || s.name || '';
      } else {
        domain = s.name || '';
        if (!domain || domain === 'Unknown') {
          try {
            domain = new URL(contacts[0]?.sourceUrl || '').hostname.replace(/^www\./, '');
          } catch (_) { domain = ''; }
        }
      }
      if (domain && domain !== 'Unknown') {
        domains[domain] = (domains[domain] || 0) + (contacts.length || s.stats?.total || 0);
      }
    }

    const successRate = scans > 0 ? Math.round(((scans - emptyScans) / scans) * 100) : 0;
    const avgPerScan  = (scans - emptyScans) > 0
      ? (totalLeads / (scans - emptyScans)).toFixed(1)
      : '—';

    return {
      totalLeads, emails, phones, scans, emptyScans, successRate, avgPerScan,
      mapsBusinesses, verif, domains,
    };
  }

  /** Build daily/monthly chart buckets (contact counts). */
  function buildActivityBuckets(sessions, periodKey) {
    const buckets = {};
    const now     = new Date();

    if (periodKey === '7' || periodKey === '30' || periodKey === 7 || periodKey === 30) {
      const days = Number(periodKey) === 7 ? 7 : 30;
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        buckets[d.toISOString().slice(0, 10)] = 0;
      }
      (sessions || []).forEach(s => {
        const day = s.createdAt ? s.createdAt.slice(0, 10) : null;
        if (day && day in buckets) buckets[day] += (s.contacts?.length || 0);
      });
    } else {
      (sessions || []).forEach(s => {
        const month = s.createdAt ? s.createdAt.slice(0, 7) : null;
        if (month) buckets[month] = (buckets[month] || 0) + (s.contacts?.length || 0);
      });
    }
    return buckets;
  }

  /**
   * Resolve visible sessions from raw storage + plan access.
   * @param {object[]} allSessions
   * @param {boolean} hasAccess
   * @param {number} [periodDays]  Optional UI period (0 = all within retention)
   */
  function resolveVisibleSessions(allSessions, hasAccess, periodDays = 0) {
    const maxDays  = getRetentionDays(hasAccess);
    let visible    = filterByRetention(allSessions, maxDays);
    if (periodDays > 0) visible = filterByPeriod(visible, periodDays);
    return { allSessions, visible, maxDays, hasAccess };
  }

  /**
   * One-time migration: merge legacy scanHistory entries into le_history.
   * @param {function} storageGet  (keys, cb) => void
   * @param {function} storageSet  (obj, cb) => void
   */
  function migrateScanHistoryOnce(storageGet, storageSet) {
    storageGet(['scanHistory', 'le_history', 'le_scan_history_migrated'], data => {
      if (data.le_scan_history_migrated) return;

      const scanHistory = Array.isArray(data.scanHistory) ? data.scanHistory : [];
      const hist        = data.le_history || { sessions: [] };
      const sessions    = Array.isArray(hist.sessions) ? hist.sessions.slice() : [];
      const existingIds = new Set(sessions.map(s => s.id));

      scanHistory.forEach(entry => {
        if (!entry || existingIds.has(entry.id)) return;
        const contacts = [];
        const now      = entry.timestamp
          ? new Date(entry.timestamp).toISOString()
          : new Date().toISOString();
        (entry.emails || []).forEach(e => {
          contacts.push({
            email: e.email || '',
            phone: '',
            sourceUrl: entry.url || '',
            sourceType: 'Website',
            verificationStatus: 'unverified',
            dateExtracted: now,
            socialLinks: entry.socialLinks || [],
          });
        });
        (entry.phones || []).forEach(p => {
          contacts.push({
            email: '',
            phone: typeof p === 'string' ? p : (p.phone || ''),
            sourceUrl: entry.url || '',
            sourceType: 'Website',
            verificationStatus: 'unverified',
            dateExtracted: now,
            socialLinks: entry.socialLinks || [],
          });
        });
        sessions.push({
          id:        entry.id,
          createdAt: now,
          name:      entry.businessName || entry.hostname || 'Unknown',
          type:      'manual',
          contacts,
          stats:     { total: contacts.length, unverified: contacts.length },
        });
        existingIds.add(entry.id);
      });

      storageSet({
        le_history: { sessions },
        le_scan_history_migrated: true,
      });
    });
  }

  return {
    getRetentionDays,
    filterByRetention,
    filterByPeriod,
    filterToday,
    dayKeyLocal,
    retentionBannerMeta,
    sessionToEntry,
    sessionToEntries,
    sessionsToEntries,
    resolveContactCompany,
    aggregateSessions,
    buildActivityBuckets,
    resolveVisibleSessions,
    migrateScanHistoryOnce,
  };
})();
