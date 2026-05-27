/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — utils/graph-builder.js
   Build knowledge graph nodes/links from history sessions.
   Exported as window.GraphBuilder (testable, no ES modules).
═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const SOCIAL_COLORS = {
    linkedin:  '#0A66C2',
    facebook:  '#1877F2',
    twitter:   '#1DA1F2',
    x:         '#1DA1F2',
    instagram: '#E4405F',
    youtube:   '#FF0000',
    tiktok:    '#010101',
  };

  /** @param {string|null|undefined} url */
  function hostnameFromUrl(url) {
    if (!url) return null;
    try {
      const normalized = url.startsWith('http') ? url : `https://${url}`;
      return new URL(normalized).hostname.replace(/^www\./, '');
    } catch {
      return null;
    }
  }

  /**
   * @param {string} label
   * @param {'business'|'domain'} type
   */
  function normalizeHubId(label, type) {
    const s = String(label || '').trim();
    if (!s) return type === 'business' ? 'biz:unknown' : 'domain:unknown';
    if (type === 'business') return `biz:${s.toLowerCase()}`;
    return s.toLowerCase();
  }

  /**
   * @param {{ type?: string, name?: string }} session
   * @param {{ gmapsData?: { name?: string }, sourceUrl?: string }} contact
   */
  function hubFromContact(session, contact) {
    const isGmaps = session.type === 'gmaps';

    if (isGmaps) {
      const name = contact.gmapsData?.name;
      if (name) {
        return { id: normalizeHubId(name, 'business'), label: name, type: 'business' };
      }
      const host = hostnameFromUrl(contact.sourceUrl);
      if (host) {
        return { id: normalizeHubId(host, 'business'), label: host, type: 'business' };
      }
      return { id: 'biz:unknown', label: 'Unknown business', type: 'business' };
    }

    const host = hostnameFromUrl(contact.sourceUrl);
    if (host) {
      return { id: normalizeHubId(host, 'domain'), label: host, type: 'domain' };
    }
    const fallback = session.name || 'Unknown';
    return { id: normalizeHubId(fallback, 'domain'), label: fallback, type: 'domain' };
  }

  /** @param {string|null|undefined} platform */
  function socialColor(platform) {
    const key = String(platform || '').toLowerCase();
    return SOCIAL_COLORS[key] || '#64748B';
  }

  /**
   * @param {string} platform
   * @param {string} url
   */
  function socialNodeId(platform, url) {
    const p = (platform || 'social').toLowerCase();
    const u = String(url || '').toLowerCase().trim();
    return `social:${p}:${u.slice(0, 120)}`;
  }

  /**
   * Build nodes and links from history sessions.
   * @param {Array<{ id?: string, type?: string, name?: string, createdAt?: string, contacts?: object[] }>} sessions
   */
  function buildGraph(sessions) {
    const nodesMap = new Map();
    const linksSet = new Set();
    const links = [];

    const emailToHubs = new Map();
    const phoneToHubs = new Map();

    function addNode(id, props) {
      if (!nodesMap.has(id)) {
        nodesMap.set(id, { id, ...props });
      } else {
        const existing = nodesMap.get(id);
        if (props.verificationStatus && existing.verificationStatus === 'unverified') {
          existing.verificationStatus = props.verificationStatus;
        }
        if (props.address && !existing.address) existing.address = props.address;
        if (props.sourceUrl && !existing.sourceUrl) existing.sourceUrl = props.sourceUrl;
        if (props.url && !existing.url) existing.url = props.url;
        if (props.platform && !existing.platform) existing.platform = props.platform;
        if (props.createdAt && (!existing.createdAt || props.createdAt < existing.createdAt)) {
          existing.createdAt = props.createdAt;
        }
        if (props.sessionType && !existing.sessionTypes?.includes(props.sessionType)) {
          existing.sessionTypes = [...(existing.sessionTypes || []), props.sessionType];
        }
        if (Array.isArray(props.sessionTypes)) {
          const merged = [...(existing.sessionTypes || [])];
          for (const st of props.sessionTypes) {
            if (!merged.includes(st)) merged.push(st);
          }
          existing.sessionTypes = merged;
        }
        if (Array.isArray(props.socialLinks) && props.socialLinks.length) {
          const seen = new Set((existing.socialLinks || []).map(s => `${s.platform}:${s.url}`));
          for (const sl of props.socialLinks) {
            const k = `${sl.platform}:${sl.url}`;
            if (!seen.has(k)) {
              existing.socialLinks = [...(existing.socialLinks || []), sl];
              seen.add(k);
            }
          }
        }
      }
      return nodesMap.get(id);
    }

    function addLink(sourceId, targetId, props = {}) {
      const key = `${sourceId}||${targetId}||${props.edgeType || 'link'}`;
      const keyR = `${targetId}||${sourceId}||${props.edgeType || 'link'}`;
      if (linksSet.has(key) || linksSet.has(keyR)) return;
      linksSet.add(key);
      links.push({ source: sourceId, target: targetId, ...props });
    }

    function addSharedEdges(map, edgeType, sharedKeyProp) {
      for (const [itemId, hubIds] of map) {
        const unique = [...new Set(hubIds)];
        for (let i = 0; i < unique.length - 1; i++) {
          for (let j = i + 1; j < unique.length; j++) {
            addLink(unique[i], unique[j], { edgeType, [sharedKeyProp]: itemId });
          }
        }
      }
    }

    for (const session of sessions) {
      if (!session || !Array.isArray(session.contacts)) continue;

      for (const contact of session.contacts) {
        const hub = hubFromContact(session, contact);
        if (!hub.id) continue;

        addNode(hub.id, {
          type:         hub.type,
          label:        hub.label,
          sessionId:    session.id,
          sessionType:  session.type || 'manual',
          sessionTypes: [session.type || 'manual'],
          createdAt:    session.createdAt,
          sourceUrl:    contact.sourceUrl || '',
          address:      contact.address || '',
          socialLinks:  contact.socialLinks || [],
        });

        const websiteHost = hostnameFromUrl(contact.sourceUrl);
        if (websiteHost && websiteHost !== hub.label && hub.id !== normalizeHubId(websiteHost, 'domain')) {
          const domainId = normalizeHubId(websiteHost, 'domain');
          addNode(domainId, {
            type:      'domain',
            label:     websiteHost,
            createdAt: session.createdAt,
            sourceUrl: contact.sourceUrl,
          });
          addLink(hub.id, domainId, { edgeType: 'has_website' });
        }

        if (contact.email) {
          const emailId = contact.email.toLowerCase().trim();
          if (!emailId.includes('@')) continue;

          addNode(emailId, {
            type:               'email',
            label:              emailId,
            verificationStatus: contact.verificationStatus || 'unverified',
            socialLinks:        contact.socialLinks || [],
          });

          addLink(hub.id, emailId, { edgeType: 'has_email' });

          if (!emailToHubs.has(emailId)) emailToHubs.set(emailId, []);
          emailToHubs.get(emailId).push(hub.id);
        }

        if (contact.phone) {
          const phone = typeof contact.phone === 'string'
            ? contact.phone.trim()
            : (contact.phone.phone || '').trim();
          if (!phone) continue;

          const phoneId = `phone:${phone}`;
          addNode(phoneId, { type: 'phone', label: phone });
          addLink(hub.id, phoneId, { edgeType: 'has_phone' });

          if (!phoneToHubs.has(phoneId)) phoneToHubs.set(phoneId, []);
          phoneToHubs.get(phoneId).push(hub.id);
        }

        for (const sl of contact.socialLinks || []) {
          if (!sl?.url) continue;
          const sid = socialNodeId(sl.platform, sl.url);
          addNode(sid, {
            type:     'social',
            label:    sl.platform || 'Social',
            url:      sl.url,
            platform: sl.platform || 'social',
            color:    socialColor(sl.platform),
          });
          addLink(hub.id, sid, { edgeType: 'has_social' });
        }
      }
    }

    addSharedEdges(emailToHubs, 'shared_email', 'sharedEmail');
    addSharedEdges(phoneToHubs, 'shared_phone', 'sharedPhone');

    return { nodes: [...nodesMap.values()], links };
  }

  window.GraphBuilder = {
    buildGraph,
    hostnameFromUrl,
    hubFromContact,
    socialColor,
    socialNodeId,
    normalizeHubId,
  };
})();
