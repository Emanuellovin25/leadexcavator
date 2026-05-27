/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — popup/modules/stats.js
   Stats screen in side panel (KPIs, activity chart, breakdown, top sites)
═══════════════════════════════════════════════════════════ */

'use strict';

window.Stats = (() => {
  let _activePeriod = '7';

  /**
   * statsScreenInit — reads le_history and renders stats for the active period.
   */
  function statsScreenInit() {
    const loading  = document.getElementById('stats-loading');
    const error    = document.getElementById('stats-error');
    const content  = document.getElementById('stats-content');
    const empty    = document.getElementById('stats-empty');

    loading.style.display  = '';
    error.style.display    = 'none';
    content.style.display  = 'none';
    empty.style.display    = 'none';

    try {
      chrome.storage.local.get([...window.Subscription.STORAGE_KEYS, 'le_history'], stored => {
        try {
          const { hasAccess: isPremium } = window.Subscription.computeAccess(stored);
          const maxDays  = window.Subscription.getHistoryRetentionDays(isPremium);
          const hist     = stored.le_history || { sessions: [] };
          const allSessions = Array.isArray(hist.sessions) ? hist.sessions : [];
          const sessions = window.Subscription.filterSessionsByRetention(allSessions, maxDays);

          const period = _activePeriod;
          const now    = Date.now();
          let cutoff   = 0;
          if (period === '7')  cutoff = now - 7  * 86400000;
          if (period === '30') cutoff = now - 30 * 86400000;

          const filtered = sessions.filter(s => {
            if (!cutoff) return true;
            const ts = s.createdAt ? new Date(s.createdAt).getTime() : 0;
            return ts >= cutoff;
          });

          if (filtered.length === 0 && sessions.length === 0) {
            loading.style.display = 'none';
            empty.style.display   = '';
            return;
          }

          let totalEmails = 0, totalPhones = 0, totalMaps = 0;
          filtered.forEach(s => {
            const isGmaps = s.type === 'gmaps';
            (s.contacts || []).forEach(c => {
              if (c.email)  totalEmails++;
              if (c.phone)  totalPhones++;
              if (isGmaps)  totalMaps++;
            });
          });

          let prevEmails = 0, prevPhones = 0, prevMaps = 0, prevScans = 0;
          if (cutoff) {
            const prevCutoff = cutoff - (now - cutoff);
            const prevFiltered = sessions.filter(s => {
              const ts = s.createdAt ? new Date(s.createdAt).getTime() : 0;
              return ts >= prevCutoff && ts < cutoff;
            });
            prevScans = prevFiltered.length;
            prevFiltered.forEach(s => {
              const isGmaps = s.type === 'gmaps';
              (s.contacts || []).forEach(c => {
                if (c.email)  prevEmails++;
                if (c.phone)  prevPhones++;
                if (isGmaps)  prevMaps++;
              });
            });
          }

          _setKpi('stat-total-scans', filtered.length);
          _setKpi('stat-emails',      totalEmails);
          _setKpi('stat-phones',      totalPhones);
          _setKpi('stat-maps',        totalMaps);

          if (cutoff) {
            _setDelta('stat-total-scans-delta', filtered.length, prevScans);
            _setDelta('stat-emails-delta',      totalEmails,     prevEmails);
            _setDelta('stat-phones-delta',      totalPhones,     prevPhones);
            _setDelta('stat-maps-delta',        totalMaps,       prevMaps);
          } else {
            ['stat-total-scans-delta','stat-emails-delta','stat-phones-delta','stat-maps-delta']
              .forEach(id => { const el = document.getElementById(id); if (el) el.classList.add('hidden'); });
          }

          const activityMeta = document.getElementById('stats-activity-meta');
          const chartWrap    = document.getElementById('stats-chart-bars');
          const chartSkel    = document.getElementById('stats-chart-skeleton');
          const chartEmpty   = document.getElementById('stats-chart-empty');

          const buckets = _buildBuckets(filtered, period);
          const maxVal  = Math.max(...Object.values(buckets), 1);
          const labels  = Object.keys(buckets).sort();

          const totalLeads = filtered.reduce((acc, s) => acc + (s.contacts ? s.contacts.length : 0), 0);
          if (activityMeta) activityMeta.textContent = `${totalLeads} lead${totalLeads !== 1 ? 's' : ''} · ${filtered.length} scan${filtered.length !== 1 ? 's' : ''}`;

          if (labels.length === 0 || filtered.length === 0) {
            chartSkel.style.display  = 'none';
            chartEmpty.style.display = '';
            chartWrap.style.display  = 'none';
          } else {
            chartSkel.style.display  = 'none';
            chartEmpty.style.display = 'none';
            chartWrap.style.display  = '';
            chartWrap.innerHTML = labels.map(day => {
              const val = buckets[day] || 0;
              const pct = Math.max(Math.round((val / maxVal) * 100), val > 0 ? 4 : 0);
              const lbl = _formatDayLabel(day, period);
              return `<div class="stats-chart-bar-wrap" style="--h:${pct}%" title="${lbl}: ${val}">
              <div class="stats-chart-bar">
                <div class="stats-chart-bar-fill" style="height:100%"></div>
                <span class="stats-chart-bar-label">${lbl}</span>
              </div>
            </div>`;
            }).join('');
          }

          const breakdownList  = document.getElementById('stats-breakdown-list');
          const breakdownEmpty = document.getElementById('stats-breakdown-empty');
          const sourceCounts   = {};
          filtered.forEach(s => {
            const type = s.type === 'gmaps' ? 'Google Maps' : s.type === 'csv' ? 'Bulk CSV' : 'Manual Scan';
            sourceCounts[type] = (sourceCounts[type] || 0) + (s.contacts ? s.contacts.length : 0);
          });
          const sourceEntries = Object.entries(sourceCounts).sort((a, b) => b[1] - a[1]);
          const totalSource   = sourceEntries.reduce((acc, [, v]) => acc + v, 0) || 1;
          const _srcModifier  = { 'Manual Scan': 'email', 'Bulk CSV': 'social', 'Google Maps': 'maps' };

          if (sourceEntries.length === 0) {
            breakdownList.innerHTML      = '';
            breakdownEmpty.style.display = '';
          } else {
            breakdownEmpty.style.display = 'none';
            breakdownList.innerHTML = sourceEntries.map(([label, count]) => {
              const pct = Math.round((count / totalSource) * 100);
              const mod = _srcModifier[label] || 'email';
              return `<div class="stats-breakdown-row">
              <span class="stats-breakdown-pill stats-breakdown-pill--${mod}">${label}</span>
              <div class="stats-breakdown-bar-track"><div class="stats-breakdown-bar-fill stats-breakdown-bar-fill--${mod}" style="width:${pct}%"></div></div>
              <span class="stats-breakdown-count">${count} <span class="stats-breakdown-pct">${pct}%</span></span>
            </div>`;
            }).join('');
          }

          const topsitesList  = document.getElementById('stats-topsites-list');
          const topsitesEmpty = document.getElementById('stats-topsites-empty');
          const topsitesMeta  = document.getElementById('stats-topsites-meta');
          const domainCounts  = {};
          filtered.forEach(s => {
            (s.contacts || []).forEach(c => {
              if (!c.sourceUrl) return;
              try {
                const domain = new URL(c.sourceUrl).hostname.replace(/^www\./, '');
                domainCounts[domain] = (domainCounts[domain] || 0) + 1;
              } catch (_) {}
            });
          });
          const topEntries = Object.entries(domainCounts).sort((a, b) => b[1] - a[1]).slice(0, 10);

          if (topsitesMeta) topsitesMeta.textContent = topEntries.length ? `${topEntries.length} site${topEntries.length !== 1 ? 's' : ''}` : '';

          if (topEntries.length === 0) {
            topsitesList.innerHTML      = '';
            topsitesEmpty.style.display = '';
          } else {
            topsitesEmpty.style.display = 'none';
            topsitesList.innerHTML = topEntries.map(([domain, count]) => {
              return `<div class="stats-topsite-row">
              <div class="stats-topsite-favicon"><img src="https://www.google.com/s2/favicons?domain=${domain}&sz=16" width="16" height="16" onerror="this.style.display='none'"></div>
              <span class="stats-topsite-domain">${domain}</span>
              <span class="stats-topsite-count">${count}</span>
            </div>`;
            }).join('');
          }

          loading.style.display = 'none';
          content.style.display = '';

        } catch (err) {
          console.error('[Stats] render error', err);
          loading.style.display = 'none';
          error.style.display   = '';
          const errMsg = document.getElementById('stats-error-msg');
          if (errMsg) errMsg.textContent = err.message || 'Something went wrong.';
        }
      });
    } catch (err) {
      loading.style.display = 'none';
      error.style.display   = '';
    }
  }

  function _setKpi(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val >= 1000 ? (val / 1000).toFixed(1) + 'k' : String(val);
  }

  function _setDelta(id, current, prev) {
    const el = document.getElementById(id);
    if (!el) return;
    const diff = current - prev;
    el.classList.remove('hidden', 'delta-up', 'delta-down', 'delta-flat');
    if (diff > 0) {
      el.textContent = `+${diff}`;
      el.classList.add('delta-up');
    } else if (diff < 0) {
      el.textContent = String(diff);
      el.classList.add('delta-down');
    } else {
      el.textContent = '—';
      el.classList.add('delta-flat');
    }
  }

  function _buildBuckets(sessions, period) {
    const buckets = {};
    const now     = new Date();

    if (period === '7' || period === '30') {
      const days = period === '7' ? 7 : 30;
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        buckets[d.toISOString().slice(0, 10)] = 0;
      }
      sessions.forEach(s => {
        const day = s.createdAt ? s.createdAt.slice(0, 10) : null;
        if (day && day in buckets) buckets[day] += (s.contacts ? s.contacts.length : 0);
      });
    } else {
      sessions.forEach(s => {
        const month = s.createdAt ? s.createdAt.slice(0, 7) : null;
        if (month) buckets[month] = (buckets[month] || 0) + (s.contacts ? s.contacts.length : 0);
      });
    }
    return buckets;
  }

  function _formatDayLabel(key, period) {
    if (period === 'all') {
      const [y, m] = key.split('-');
      return new Date(+y, +m - 1, 1).toLocaleString('default', { month: 'short', year: '2-digit' });
    }
    const d = new Date(key + 'T00:00:00');
    return d.toLocaleString('default', { month: 'short', day: 'numeric' });
  }

  function _bindEvents() {
    document.getElementById('btn-stats')?.addEventListener('click', () => {
      showScreen('screen-stats');
      statsScreenInit();
    });

    document.querySelectorAll('.stats-period-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.stats-period-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        _activePeriod = tab.dataset.period;
        statsScreenInit();
      });
    });

    document.getElementById('btn-stats-retry')?.addEventListener('click', () => {
      statsScreenInit();
    });
  }

  _bindEvents();

  return { statsScreenInit };
})();
