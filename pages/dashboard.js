/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — pages/dashboard.js
   Reads from le_history + scanHistory in chrome.storage.local
   Pure-Canvas charts — no external dependencies (CSP-safe)
═══════════════════════════════════════════════════════════ */
'use strict';

// ─── Period state ─────────────────────────────────────────
let periodDays = 30; // 0 = all time

// ─── Storage bridge ───────────────────────────────────────
function storageGet(keys) {
  return new Promise(resolve => {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.get(keys, resolve);
    } else {
      const r = {};
      (Array.isArray(keys) ? keys : [keys]).forEach(k => {
        try { r[k] = JSON.parse(localStorage.getItem(k)); } catch { r[k] = null; }
      });
      resolve(r);
    }
  });
}

// ─── Boot ─────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Apply theme from chrome.storage (authoritative source)
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.get(['le_theme'], r => {
      const theme = r.le_theme || localStorage.getItem('le_theme') || 'dark';
      document.documentElement.setAttribute('data-theme', theme);
      try { localStorage.setItem('le_theme', theme); } catch(_) {}
      loadAndRender();
    });
  } else {
    loadAndRender();
  }

  document.getElementById('btn-back')?.addEventListener('click', () => {
    if (history.length > 1) history.back(); else window.close();
  });

  document.getElementById('btn-refresh')?.addEventListener('click', loadAndRender);

  document.getElementById('period-select')?.addEventListener('change', e => {
    periodDays = parseInt(e.target.value, 10);
    loadAndRender();
  });

  document.getElementById('btn-open-graph')?.addEventListener('click', () => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
      chrome.tabs.create({ url: chrome.runtime.getURL('pages/graphify.html') });
    }
  });

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(loadAndRender, 150);
  });

  // Live theme updates — reapply theme + redraw canvas charts
  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !('le_theme' in changes)) return;
      const theme = changes['le_theme'].newValue || 'dark';
      document.documentElement.setAttribute('data-theme', theme);
      try { localStorage.setItem('le_theme', theme); } catch(_) {}
      loadAndRender();
    });
  }
});

// ─── Load + aggregate ─────────────────────────────────────
async function loadAndRender() {
  const data = await storageGet([
    ...window.Subscription.STORAGE_KEYS,
    'le_history',
    'le_exports_count',
  ]);

  // Plan badge — Subscription.computeAccess (Stripe + referral + grace)
  const isPremium = window.Subscription.isUnlimited(
    window.Subscription.computeAccess(data)
  );
  const badge = document.getElementById('plan-badge');
  if (badge) {
    badge.textContent = isPremium ? 'Pro' : 'Free';
    badge.className   = `dash-plan-badge ${isPremium ? 'badge-paid' : 'badge-free'}`;
  }

  // Sessions — apply plan retention, then optional period filter
  const hist        = data.le_history || { sessions: [] };
  const allSessions = Array.isArray(hist.sessions) ? hist.sessions : [];
  const maxDays     = window.Subscription.getHistoryRetentionDays(isPremium);
  const retained    = window.Subscription.filterSessionsByRetention(allSessions, maxDays);

  const cutoff  = periodDays > 0 ? Date.now() - periodDays * 86400000 : 0;
  const sessions = cutoff
    ? retained.filter(s => new Date(s.createdAt || 0).getTime() >= cutoff)
    : retained;

  // Aggregate
  const agg = aggregate(sessions);
  agg.exportsTotal = data.le_exports_count || 0;

  renderKPIs(agg);
  renderActivityChart(sessions);
  renderVerifDonut(agg.verif);
  renderTopDomains(agg.domains);

  // Update activity title
  const titleEl = document.getElementById('activity-title');
  if (titleEl) {
    titleEl.textContent = periodDays === 0
      ? 'Activity — All time'
      : `Activity — Last ${periodDays} days`;
  }
}

// ─── Aggregate sessions → stats ───────────────────────────
function aggregate(sessions) {
  let totalLeads = 0, emails = 0, phones = 0, scans = 0, emptyScans = 0;
  const verif  = { valid: 0, invalid: 0, bounce: 0, unverified: 0, basic_valid: 0, basic_invalid: 0, unknown: 0 };
  const domains = {};

  for (const s of sessions) {
    scans++;
    const contacts = Array.isArray(s.contacts) ? s.contacts : [];
    totalLeads += contacts.length;

    if (contacts.length === 0) emptyScans++;

    for (const c of contacts) {
      if (c.email) emails++;
      if (c.phone && !c.email) phones++;

      // Verification
      const vs = (c.verificationStatus || 'unverified').toLowerCase();
      if (vs in verif) verif[vs]++;
      else verif.unverified++;
    }

    // Session-level stats (fallback if contacts list is incomplete)
    if (s.stats) {
      const st = s.stats;
      // Only use session stats if contacts array seems sparse.
      // st.total includes both emails and phones — use st.emails if available,
      // otherwise leave emails unchanged to avoid double-counting phones.
      if (contacts.length === 0 && st.total > 0) {
        totalLeads += st.total;
        emails     += st.emails ?? 0; // only count emails, not phones
        verif.valid          += st.valid          || 0;
        verif.invalid        += st.invalid        || 0;
        verif.bounce         += st.bounce         || 0;
        verif.unverified     += st.unverified     || 0;
        verif.basic_valid    += st.basic_valid    || 0;
        verif.basic_invalid  += st.basic_invalid  || 0;
        verif.unknown        += st.unknown        || 0;
      }
    }

    // Domain aggregation
    const domain = s.name || extractDomain(s.contacts?.[0]?.sourceUrl || '');
    if (domain && domain !== 'Unknown') {
      if (!domains[domain]) domains[domain] = 0;
      domains[domain] += contacts.length || (s.stats?.total || 0);
    }
  }

  const successRate = scans > 0 ? Math.round(((scans - emptyScans) / scans) * 100) : 0;
  const avgPerScan  = (scans - emptyScans) > 0
    ? (totalLeads / (scans - emptyScans)).toFixed(1)
    : '—';

  return { totalLeads, emails, phones, scans, emptyScans, successRate, avgPerScan, verif, domains };
}

function extractDomain(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

// ─── KPIs ─────────────────────────────────────────────────
function renderKPIs(agg) {
  setText('val-leads',   fmt(agg.totalLeads));
  setText('sub-leads',   `${fmt(agg.emails)} emails · ${fmt(agg.phones)} phones`);
  setText('val-emails',  fmt(agg.emails));
  setText('sub-emails',  agg.emails === 1 ? '1 address' : `${fmt(agg.emails)} addresses`);
  setText('val-phones',  fmt(agg.phones));
  setText('sub-phones',  agg.phones === 1 ? '1 number' : `${fmt(agg.phones)} numbers`);
  setText('val-rate',    `${agg.successRate}%`);
  setText('sub-rate',    `${fmt(agg.scans - agg.emptyScans)} of ${fmt(agg.scans)} scans`);
  setText('val-scans',   fmt(agg.scans));
  setText('sub-scans',   agg.scans === 1 ? '1 page scanned' : `${fmt(agg.scans)} pages scanned`);
  setText('val-empty',   fmt(agg.emptyScans));
  setText('sub-empty',   `${agg.scans > 0 ? Math.round((agg.emptyScans/agg.scans)*100) : 0}% of scans`);
  setText('val-exports', fmt(agg.exportsTotal));
  setText('val-avg',     agg.avgPerScan);
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

// ─── Activity bar chart ───────────────────────────────────
function renderActivityChart(sessions) {
  const canvas = document.getElementById('chart-activity');
  if (!canvas) return;

  // Build daily buckets
  const days  = periodDays > 0 ? periodDays : 90;
  const now   = new Date();
  const daily = [];

  for (let i = days - 1; i >= 0; i--) {
    const d   = new Date(now);
    d.setDate(d.getDate() - i);
    daily.push({ date: d.toISOString().slice(0, 10), leads: 0 });
  }

  const dateMap = {};
  daily.forEach(d => { dateMap[d.date] = d; });

  for (const s of sessions) {
    const key = (s.createdAt || '').slice(0, 10);
    if (dateMap[key]) {
      dateMap[key].leads += Array.isArray(s.contacts)
        ? s.contacts.length
        : (s.stats?.total || 0);
    }
  }

  drawBarChart(canvas, {
    labels:  daily.map(d => d.date),
    values:  daily.map(d => d.leads),
    color:   '#C0392B',
    h:       160
  });
}

// ─── Verification donut ───────────────────────────────────
function renderVerifDonut(verif) {
  const canvas = document.getElementById('chart-verif');
  if (!canvas) return;

  const segs = [
    { label: 'ZB Valid',      value: verif.valid,          color: '#22C55E' },
    { label: 'Basic OK',      value: verif.basic_valid,    color: '#3B82F6' },
    { label: 'Unverified',    value: verif.unverified,     color: '#444444' },
    { label: 'Basic Fail',    value: verif.basic_invalid,  color: '#A855F7' },
    { label: 'ZB Invalid',    value: verif.invalid,        color: '#C0392B' },
    { label: 'Bounce',        value: verif.bounce,         color: '#EAB308' },
    { label: 'Unknown',       value: verif.unknown,        color: '#64748B' },
  ].filter(s => s.value > 0);

  drawDonut(canvas, segs, 140);
  renderLegend('legend-verif', segs);
}

// ─── Legend ───────────────────────────────────────────────
function renderLegend(containerId, segs) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const total = segs.reduce((s, sg) => s + sg.value, 0);
  el.innerHTML = segs.map(sg => `
    <div class="legend-item">
      <span class="legend-dot" style="background:${sg.color}"></span>
      <span class="legend-label">${sg.label}</span>
      <span class="legend-val">${fmt(sg.value)}${total > 0 ? ` <span style="color:var(--text-dim);font-weight:400">(${Math.round(sg.value/total*100)}%)</span>` : ''}</span>
    </div>
  `).join('');
}

// ─── Top domains ──────────────────────────────────────────
function renderTopDomains(domains) {
  const el = document.getElementById('domains-list');
  if (!el) return;

  const sorted = Object.entries(domains)
    .filter(([, v]) => v > 0)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 8);

  if (!sorted.length) {
    el.innerHTML = `<div class="dash-empty"><div class="dash-empty-icon">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
    </div>No domains scanned yet</div>`;
    return;
  }

  const max    = sorted[0][1];
  const rankColors = ['domain-rank-1', 'domain-rank-2', 'domain-rank-3'];
  const total  = sorted.reduce((s, [, v]) => s + v, 0);

  el.innerHTML = sorted.map(([domain, count], i) => `
    <div class="domain-row">
      <span class="domain-rank ${rankColors[i] || ''}">${i + 1}</span>
      <div class="domain-info">
        <div class="domain-name">${escHtml(domain)}</div>
        <div class="domain-bar-wrap">
          <div class="domain-bar" style="width:${Math.round((count / max) * 100)}%"></div>
        </div>
      </div>
      <div class="domain-count">
        <span class="domain-num">${fmt(count)}</span>
        <span class="domain-pct">${Math.round((count / total) * 100)}%</span>
      </div>
    </div>
  `).join('');
}

/* ═══════════════════════════════════════════════════════════
   CANVAS CHART PRIMITIVES  (CSP-safe, no external libs)
═══════════════════════════════════════════════════════════ */

// ── Bar chart (activity) ───────────────────────────────────
// ── Theme-aware canvas colors ──────────────────────────────
function _chartColors() {
  const light = document.documentElement.getAttribute('data-theme') === 'light';
  return {
    grid:      light ? 'rgba(0,0,0,0.06)'   : 'rgba(255,255,255,0.04)',
    label:     light ? '#6C6C70'             : '#555555',
    empty:     light ? '#E5E5EA'             : '#222222',
    center:    light ? '#0D0D0D'             : '#FFFFFF',
  };
}

function drawBarChart(canvas, { labels, values, color, h }) {
  const dpr = window.devicePixelRatio || 1;
  const W   = canvas.parentElement.clientWidth - 32; // 32 = box padding L+R
  const H   = h; // fixed height, always use the passed value
  canvas.width  = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const pad  = { t: 16, r: 12, b: 28, l: 36 };
  const cW   = W - pad.l - pad.r;
  const cH   = H - pad.t - pad.b;
  const n    = labels.length;
  const maxV = Math.max(...values, 1);
  const yStep = niceStep(maxV);
  const yMax  = Math.ceil(maxV / yStep) * yStep || 1;

  ctx.clearRect(0, 0, W, H);
  const _cc = _chartColors();

  // Grid + Y labels
  ctx.font      = '10px system-ui';
  ctx.textAlign = 'right';
  for (let y = 0; y <= yMax; y += yStep) {
    const yp = pad.t + cH - (y / yMax) * cH;
    ctx.strokeStyle = _cc.grid;
    ctx.lineWidth   = 1;
    ctx.beginPath(); ctx.moveTo(pad.l, yp); ctx.lineTo(pad.l + cW, yp); ctx.stroke();
    ctx.fillStyle = _cc.label;
    ctx.fillText(fmtShort(y), pad.l - 5, yp + 3.5);
  }

  // Bars
  const barW  = Math.max(1, cW / n - 2);
  const xStep = Math.max(1, Math.floor(n / 8));

  values.forEach((v, i) => {
    if (!v) return;
    const x = pad.l + i * (cW / n) + (cW / n - barW) / 2;
    const bH = Math.max(1, (v / yMax) * cH);
    const y  = pad.t + cH - bH;

    // Gradient bar
    const grad = ctx.createLinearGradient(0, y, 0, y + bH);
    grad.addColorStop(0, color);
    grad.addColorStop(1, hexAlpha(color, 0.5));
    ctx.fillStyle = grad;
    roundRectFill(ctx, x, y, barW, bH, Math.min(3, barW / 2));
  });

  // X labels
  ctx.fillStyle = _cc.label;
  ctx.textAlign = 'center';
  labels.forEach((lbl, i) => {
    if (i % xStep !== 0 && i !== n - 1) return;
    ctx.fillText(lbl.slice(5), pad.l + i * (cW / n) + (cW / n) / 2, H - 4);
  });
}

// ── Donut chart ────────────────────────────────────────────
function drawDonut(canvas, segs, cssH) {
  const dpr = window.devicePixelRatio || 1;
  const W   = canvas.parentElement.clientWidth - 32; // 32 = box padding L+R
  const H   = cssH; // fixed height, always use the passed value
  canvas.width  = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const total  = segs.reduce((s, sg) => s + sg.value, 0);
  const active = segs.filter(s => s.value > 0);
  const cx     = W / 2;
  const cy     = H / 2;
  const outerR = Math.min(cx, cy) * 0.82;
  const innerR = outerR * 0.56;
  const gap    = active.length > 1 ? 0.03 : 0;

  const _cc2 = _chartColors();
  if (total === 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2, true);
    ctx.fillStyle = _cc2.empty;
    ctx.fill();
    ctx.fillStyle = _cc2.label;
    ctx.font      = '11px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('No data yet', cx, cy + 4);
    return;
  }

  // Arcs
  let angle = -Math.PI / 2;
  for (const seg of active) {
    const slice = (seg.value / total) * (Math.PI * 2 - active.length * gap);
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, angle + gap / 2, angle + gap / 2 + slice);
    ctx.arc(cx, cy, innerR, angle + gap / 2 + slice, angle + gap / 2, true);
    ctx.closePath();
    ctx.fillStyle = seg.color;
    ctx.fill();
    angle += slice + gap;
  }

  // Center total
  ctx.textAlign = 'center';
  ctx.fillStyle = _cc2.center;
  ctx.font      = `bold 17px system-ui`;
  ctx.fillText(fmt(total), cx, cy + 6);
}

// ── Helpers ────────────────────────────────────────────────
function roundRectFill(ctx, x, y, w, h, r) {
  r = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y,     x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x,     y + h, 0);
  ctx.arcTo(x,     y + h, x,     y,     0);
  ctx.arcTo(x,     y,     x + w, y,     r);
  ctx.closePath();
  ctx.fill();
}

function niceStep(max) {
  if (max <= 0) return 1;
  const rough = max / 4;
  const mag   = Math.pow(10, Math.floor(Math.log10(rough || 1)));
  for (const m of [1, 2, 5, 10]) if (m * mag >= rough) return m * mag;
  return mag * 10;
}

function hexAlpha(hex, a) {
  const r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
  return `rgba(${r},${g},${b},${a})`;
}

function fmt(n)     { return n == null ? '—' : (+n).toLocaleString(); }
function fmtShort(n){ return n >= 1000 ? `${(n/1000).toFixed(1)}k` : String(n); }
function escHtml(s) {
  return String(s).replace(/[&<>"']/g, c =>
    ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c]);
}
