/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — utils/deduplicator.js
   Cross-session & in-scan duplicate detection engine.

   Public API (window.DuplicateDetector)
   ──────────────────────────────────────────────────────────
   DuplicateDetector.annotateSessions(sessions)
     Mutates each contact in each session with:
       contact.isDuplicate  → boolean
       contact.duplicateOf  → { scope, sessionId, sessionName, createdAt, matchType }
     Call after HistoryStorage.load().

   DuplicateDetector.annotateBulkContacts(contacts, existingSessions)
     Same annotation for a fresh batch being built during a bulk scan.
     existingSessions = current le_history sessions array.

   DuplicateDetector.getDuplicateStats(contacts)
     → { total, duplicates, unique }

   DuplicateDetector.countSessionDuplicates(session)
     → number of contacts with isDuplicate === true

   DuplicateDetector.buildHistoryIndex(sessions)
     Populates the shared index so checkContact() can be called from popup.
   DuplicateDetector.checkContact(contact, currentSessionId)
     → null | { matchType, sessionId, sessionName, createdAt }
═══════════════════════════════════════════════════════════ */

'use strict';

window.DuplicateDetector = (() => {

  // ─── Shared cross-session index (email → meta, phone → meta) ──
  // Used by popup.js for on-the-fly checks during bulk/single scans.
  const _sharedEmail = new Map();
  const _sharedPhone = new Map();

  // ─── Phone normalisation (mirrors extractor.js logic) ─────────
  function _canonicalPhoneKey(phone) {
    if (!phone) return null;
    let digits = String(phone).replace(/[^\d+]/g, '');
    if (digits.startsWith('0040'))  digits = '+40' + digits.slice(4);
    if (digits.startsWith('+'))     return digits.length >= 9  ? digits : null;
    if (digits.startsWith('0'))     return digits.length >= 9  ? digits : null;
    // Bare digits without prefix (e.g. scraped international without + sign)
    if (digits.length >= 9)         return digits;
    return null;
  }

  // ─── Normalise domain from an email string ────────────────────
  function _emailDomain(email) {
    if (!email || !email.includes('@')) return null;
    return email.split('@')[1].toLowerCase().trim();
  }

  // ─── Build the shared index from existing sessions ────────────
  function buildHistoryIndex(sessions) {
    _sharedEmail.clear();
    _sharedPhone.clear();
    (sessions || []).slice().reverse().forEach(session => {
      const meta = { sessionId: session.id, sessionName: session.name, createdAt: session.createdAt };
      (session.contacts || []).forEach(c => {
        if (c.email) {
          const k = c.email.toLowerCase().trim();
          if (!_sharedEmail.has(k)) _sharedEmail.set(k, { ...meta, matchType: 'email' });
        }
        if (c.phone) {
          const k = _canonicalPhoneKey(c.phone);
          if (k && !_sharedPhone.has(k)) _sharedPhone.set(k, { ...meta, matchType: 'phone' });
        }
      });
    });
  }

  // ─── Check a single contact against the shared index ──────────
  function checkContact(contact, currentSessionId) {
    if (contact.email) {
      const k   = contact.email.toLowerCase().trim();
      const hit = _sharedEmail.get(k);
      if (hit && hit.sessionId !== currentSessionId) return hit;
    }
    if (contact.phone) {
      const k   = _canonicalPhoneKey(contact.phone);
      const hit = k ? _sharedPhone.get(k) : null;
      if (hit && hit.sessionId !== currentSessionId) return hit;
    }
    return null;
  }

  // ─── Annotate all sessions (history page use) ─────────────────
  // Sessions are stored newest-first; we iterate oldest-to-newest so
  // the FIRST occurrence of an email/phone is the canonical original,
  // and subsequent appearances in newer sessions are marked duplicate.
  function annotateSessions(sessions) {
    if (!sessions || !sessions.length) return sessions;

    const crossEmail = new Map(); // email key → { sessionId, sessionName, createdAt }
    const crossPhone = new Map();

    // Process oldest session first so the oldest copy is the "original"
    const ordered = sessions.slice().reverse();

    ordered.forEach(session => {
      const intraEmail = new Map(); // within this session
      const intraPhone = new Map();
      const sid  = session.id;
      const sName = session.name;
      const sDate = session.createdAt;

      (session.contacts || []).forEach(contact => {
        let dupInfo = null;

        // 1. Check cross-session (older sessions already in index)
        if (contact.email) {
          const k = contact.email.toLowerCase().trim();
          const hit = crossEmail.get(k);
          if (hit) {
            dupInfo = { scope: 'cross-session', matchType: 'email', ...hit };
          } else {
            // 2. Check intra-session (same session, already seen)
            const intraHit = intraEmail.get(k);
            if (intraHit) {
              dupInfo = { scope: 'intra-session', matchType: 'email', sessionId: sid, sessionName: sName, createdAt: sDate };
            } else {
              intraEmail.set(k, { sessionId: sid, sessionName: sName, createdAt: sDate });
            }
          }
        }

        if (!dupInfo && contact.phone) {
          const k = _canonicalPhoneKey(contact.phone);
          if (k) {
            const hit = crossPhone.get(k);
            if (hit) {
              dupInfo = { scope: 'cross-session', matchType: 'phone', ...hit };
            } else {
              const intraHit = intraPhone.get(k);
              if (intraHit) {
                dupInfo = { scope: 'intra-session', matchType: 'phone', sessionId: sid, sessionName: sName, createdAt: sDate };
              } else {
                intraPhone.set(k, { sessionId: sid, sessionName: sName, createdAt: sDate });
              }
            }
          }
        }

        if (dupInfo) {
          contact.isDuplicate = true;
          contact.duplicateOf = dupInfo;
        } else {
          contact.isDuplicate  = false;
          delete contact.duplicateOf;
        }
      });

      // After processing the session, add its unique contacts to cross-session index
      (session.contacts || []).forEach(c => {
        if (!c.isDuplicate) {
          if (c.email) {
            const k = c.email.toLowerCase().trim();
            if (!crossEmail.has(k)) crossEmail.set(k, { sessionId: sid, sessionName: sName, createdAt: sDate });
          }
          if (c.phone) {
            const k = _canonicalPhoneKey(c.phone);
            if (k && !crossPhone.has(k)) crossPhone.set(k, { sessionId: sid, sessionName: sName, createdAt: sDate });
          }
        }
      });
    });

    return sessions;
  }

  // ─── Annotate a fresh bulk-scan batch ─────────────────────────
  // existingSessions = current le_history array (already in storage).
  // contacts = the _bulkContacts array being assembled during the scan.
  function annotateBulkContacts(contacts, existingSessions) {
    // Build existing-history index — iterate oldest-first so first .set() wins
    const histEmail = new Map();
    const histPhone = new Map();
    (existingSessions || []).slice().reverse().forEach(s => {
      (s.contacts || []).forEach(c => {
        if (c.email) {
          const k = c.email.toLowerCase().trim();
          if (!histEmail.has(k)) histEmail.set(k, { sessionId: s.id, sessionName: s.name, createdAt: s.createdAt });
        }
        if (c.phone) {
          const k = _canonicalPhoneKey(c.phone);
          if (k && !histPhone.has(k)) histPhone.set(k, { sessionId: s.id, sessionName: s.name, createdAt: s.createdAt });
        }
      });
    });

    const seenEmail = new Map(); // within current batch
    const seenPhone = new Map();

    contacts.forEach(contact => {
      let dupInfo = null;

      if (contact.email) {
        const k = contact.email.toLowerCase().trim();
        const histHit = histEmail.get(k);
        if (histHit) {
          dupInfo = { scope: 'cross-session', matchType: 'email', ...histHit };
        } else {
          const batchHit = seenEmail.get(k);
          if (batchHit) {
            dupInfo = { scope: 'intra-scan', matchType: 'email', ...batchHit };
          } else {
            seenEmail.set(k, { sessionId: 'current', sessionName: 'this scan', createdAt: new Date().toISOString() });
          }
        }
      }

      if (!dupInfo && contact.phone) {
        const k = _canonicalPhoneKey(contact.phone);
        if (k) {
          const histHit = histPhone.get(k);
          if (histHit) {
            dupInfo = { scope: 'cross-session', matchType: 'phone', ...histHit };
          } else {
            const batchHit = seenPhone.get(k);
            if (batchHit) {
              dupInfo = { scope: 'intra-scan', matchType: 'phone', ...batchHit };
            } else {
              seenPhone.set(k, { sessionId: 'current', sessionName: 'this scan', createdAt: new Date().toISOString() });
            }
          }
        }
      }

      contact.isDuplicate = !!dupInfo;
      if (dupInfo) contact.duplicateOf = dupInfo;
      else delete contact.duplicateOf;
    });

    return contacts;
  }

  // ─── Stats helpers ────────────────────────────────────────────
  function getDuplicateStats(contacts) {
    const arr   = contacts || [];
    const dups  = arr.filter(c => c.isDuplicate).length;
    return { total: arr.length, duplicates: dups, unique: arr.length - dups };
  }

  function countSessionDuplicates(session) {
    return (session.contacts || []).filter(c => c.isDuplicate).length;
  }

  return {
    annotateSessions,
    annotateBulkContacts,
    getDuplicateStats,
    countSessionDuplicates,
    buildHistoryIndex,
    checkContact,
    _canonicalPhoneKey,
  };
})();
