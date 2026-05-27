/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — pages/graphify.js
   Knowledge Graph viewer — D3 v7 force-directed layout
   Reads: chrome.storage.local (le_history)
═══════════════════════════════════════════════════════════ */
'use strict';

const buildGraph = sessions => window.GraphBuilder.buildGraph(sessions);

// ─── Storage bridge (chrome ext or standalone) ─────────────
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

// ─── Node colour helpers ────────────────────────────────────
const NODE_COLORS = {
  domain:   '#3B82F6',
  business: '#A855F7',
  phone:    '#F97316',
  social:   '#64748B',
};

function emailColor(verif) {
  switch (verif) {
    case 'valid':        return '#22C55E';
    case 'invalid':      return '#EF4444';
    case 'risky':        return '#EAB308';
    case 'bounce':       return '#F87171';
    case 'basic_valid':  return '#4ADE80';
    case 'basic_invalid': return '#FB923C';
    default:             return '#64748B';
  }
}

function nodeColor(node) {
  if (node.type === 'email') return emailColor(node.verificationStatus);
  if (node.type === 'social') return node.color || NODE_COLORS.social;
  return NODE_COLORS[node.type] || '#888';
}

function nodeRadius(node, degree) {
  const base = { domain: 14, business: 14, email: 10, phone: 10, social: 9 }[node.type] || 10;
  return Math.min(base + Math.sqrt(degree || 0) * 1.5, 28);
}

function nodeGlyph(type) {
  return { domain: 'D', business: 'B', email: 'E', phone: 'P', social: 'S' }[type] || '?';
}

// ─── Compute degree map (for node sizing) ──────────────────
function computeDegrees(nodes, links) {
  const deg = new Map(nodes.map(n => [n.id, 0]));
  for (const l of links) {
    const s = typeof l.source === 'object' ? l.source.id : l.source;
    const t = typeof l.target === 'object' ? l.target.id : l.target;
    deg.set(s, (deg.get(s) || 0) + 1);
    deg.set(t, (deg.get(t) || 0) + 1);
  }
  return deg;
}

function linkEndpointId(endpoint) {
  return typeof endpoint === 'object' ? endpoint.id : endpoint;
}

function edgeClass(edgeType) {
  if (edgeType === 'shared_email') return ' shared-edge';
  if (edgeType === 'shared_phone') return ' shared-phone-edge';
  return '';
}

// ─── State ─────────────────────────────────────────────────
let _allNodes      = [];
let _allLinks      = [];
let _simulation    = null;
let _svg           = null;
let _zoomBeh       = null;
let _gMain         = null;
let _selectedId    = null;
let _periodDays    = 30;
let _isPremium     = false;

const _hiddenTypes   = new Set();
const _hiddenSources = new Set();
const _hiddenVerif   = new Set();

// ─── Session filtering (before buildGraph) ───────────────────
function filterSessions(sessions) {
  let list = Array.isArray(sessions) ? sessions : [];

  if (window.HistoryStats?.resolveVisibleSessions) {
    list = window.HistoryStats.resolveVisibleSessions(list, _isPremium).visible;
  } else if (window.Subscription?.filterSessionsByRetention) {
    const maxDays = window.Subscription.getHistoryRetentionDays(_isPremium);
    list = window.Subscription.filterSessionsByRetention(list, maxDays);
  }

  if (_periodDays > 0) {
    const cutoff = Date.now() - _periodDays * 86400000;
    list = list.filter(s => new Date(s.createdAt || 0).getTime() >= cutoff);
  }

  if (_hiddenSources.size > 0) {
    const allowed = ['manual', 'csv', 'gmaps'].filter(t => !_hiddenSources.has(t));
    if (allowed.length === 0) return [];
    list = list.filter(s => allowed.includes(s.type || 'manual'));
  }

  return list;
}

function nodeIsVisible(node) {
  if (_hiddenTypes.has(node.type)) return false;
  if (node.type === 'email') {
    const status = node.verificationStatus || 'unverified';
    if (_hiddenVerif.has(status)) return false;
  }
  return true;
}

function getVisibleGraph() {
  const visibleNodes = _allNodes.filter(nodeIsVisible);
  const visibleIds   = new Set(visibleNodes.map(n => n.id));
  const visibleLinks = _allLinks.filter(l => {
    const s = linkEndpointId(l.source);
    const t = linkEndpointId(l.target);
    return visibleIds.has(s) && visibleIds.has(t);
  });
  return { visibleNodes, visibleLinks };
}

// ─── D3 Rendering ──────────────────────────────────────────
function renderGraph(nodes, links) {
  const wrap  = document.getElementById('gfy-canvas');
  const empty = document.getElementById('gfy-empty');

  d3.select('#gfy-canvas svg').remove();
  if (_simulation) { _simulation.stop(); _simulation = null; }

  const loadEl = wrap.querySelector('.gfy-loading');
  if (loadEl) loadEl.classList.add('hidden');

  if (!nodes.length) {
    empty.classList.remove('hidden');
    updateStats([], []);
    return;
  }
  empty.classList.add('hidden');

  const W = wrap.clientWidth  || 800;
  const H = wrap.clientHeight || 600;

  const svg = d3.select(wrap).append('svg').attr('width', '100%').attr('height', '100%');
  _svg = svg;

  const zoom = d3.zoom()
    .scaleExtent([0.05, 8])
    .on('zoom', event => { _gMain.attr('transform', event.transform); });
  _zoomBeh = zoom;
  svg.call(zoom);
  svg.on('dblclick.zoom', null);

  const g = svg.append('g');
  _gMain = g;

  const deg = computeDegrees(nodes, links);

  const linkSel = g.append('g').attr('class', 'links')
    .selectAll('line')
    .data(links)
    .join('line')
    .attr('class', d => `link${edgeClass(d.edgeType)}`)
    .attr('stroke-opacity', d => (d.edgeType === 'shared_email' || d.edgeType === 'shared_phone') ? 0.6 : 0.5);

  const nodeSel = g.append('g').attr('class', 'nodes')
    .selectAll('g')
    .data(nodes, d => d.id)
    .join('g')
    .attr('class', 'node')
    .attr('data-id', d => d.id)
    .call(d3.drag().on('start', dragStart).on('drag', dragged).on('end', dragEnd))
    .on('click', (event, d) => { event.stopPropagation(); selectNode(d, nodes, links); })
    .on('mouseenter', (_event, d) => {
      const tip = document.getElementById('gfy-tooltip');
      if (!tip) return;
      tip.textContent = d.label;
      tip.style.display = '';
    })
    .on('mousemove', event => {
      const tip = document.getElementById('gfy-tooltip');
      if (!tip) return;
      const rect = wrap.getBoundingClientRect();
      tip.style.left = (event.clientX - rect.left + 12) + 'px';
      tip.style.top  = (event.clientY - rect.top  - 28) + 'px';
    })
    .on('mouseleave', () => {
      const tip = document.getElementById('gfy-tooltip');
      if (tip) tip.style.display = 'none';
    });

  nodeSel.append('circle')
    .attr('r', d => nodeRadius(d, deg.get(d.id)))
    .attr('fill', d => nodeColor(d))
    .attr('stroke', d => darken(nodeColor(d), 0.3))
    .attr('fill-opacity', 0.9);

  nodeSel.append('text')
    .attr('class', 'node-glyph')
    .attr('text-anchor', 'middle')
    .text(d => nodeGlyph(d.type));

  nodeSel.append('text')
    .attr('class', 'node-label')
    .attr('dy', d => nodeRadius(d, deg.get(d.id)) + 12)
    .attr('text-anchor', 'middle')
    .text(d => truncate(d.label, 20));

  const sim = d3.forceSimulation(nodes)
    .force('link', d3.forceLink(links)
      .id(d => d.id)
      .distance(d => (d.edgeType === 'shared_email' || d.edgeType === 'shared_phone') ? 120 : 80)
      .strength(d => (d.edgeType === 'shared_email' || d.edgeType === 'shared_phone') ? 0.15 : 0.4))
    .force('charge', d3.forceManyBody().strength(d => -(80 + deg.get(d.id) * 15)))
    .force('center', d3.forceCenter(W / 2, H / 2))
    .force('collision', d3.forceCollide()
      .radius(d => nodeRadius(d, deg.get(d.id)) + 8)
      .strength(0.85))
    .alphaDecay(0.025)
    .on('tick', () => {
      linkSel
        .attr('x1', d => d.source.x)
        .attr('y1', d => d.source.y)
        .attr('x2', d => d.target.x)
        .attr('y2', d => d.target.y);
      nodeSel.attr('transform', d => `translate(${d.x},${d.y})`);
    });

  _simulation = sim;
  svg.on('click', () => deselectNode());

  updateStats(nodes, links);
  updateBadge(nodes);
}

// ─── Drag handlers ─────────────────────────────────────────
function dragStart(event, d) {
  if (!event.active) _simulation.alphaTarget(0.3).restart();
  d.fx = d.x;
  d.fy = d.y;
}
function dragged(event, d) {
  d.fx = event.x;
  d.fy = event.y;
}
function dragEnd(event, d) {
  if (!event.active) _simulation.alphaTarget(0);
  d.fx = null;
  d.fy = null;
}

// ─── Selection & focus ─────────────────────────────────────
function selectNode(node, allNodes, allLinks) {
  _selectedId = node.id;

  const connectedIds = new Set([node.id]);
  allLinks.forEach(l => {
    const s = linkEndpointId(l.source);
    const t = linkEndpointId(l.target);
    if (s === node.id) connectedIds.add(t);
    if (t === node.id) connectedIds.add(s);
  });

  d3.selectAll('.node')
    .classed('selected', d => d.id === node.id)
    .classed('dimmed',   d => !connectedIds.has(d.id));

  d3.selectAll('.link')
    .classed('highlighted', d => {
      const s = linkEndpointId(d.source);
      const t = linkEndpointId(d.target);
      return s === node.id || t === node.id;
    });

  showPanel(node, allNodes, allLinks);
}

function focusNode(node) {
  const { visibleNodes, visibleLinks } = getVisibleGraph();
  const target = visibleNodes.find(n => n.id === node.id) || node;
  selectNode(target, visibleNodes, visibleLinks);

  const tryFocus = () => {
    if (target.x == null || !_svg || !_zoomBeh) return;
    const wrap  = document.getElementById('gfy-canvas');
    const W     = wrap.clientWidth;
    const H     = wrap.clientHeight;
    const scale = 1.6;
    const tx    = W / 2 - scale * target.x;
    const ty    = H / 2 - scale * target.y;
    _svg.transition().duration(400)
      .call(_zoomBeh.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
  };

  if (target.x != null) tryFocus();
  else setTimeout(tryFocus, 600);
}

function deselectNode() {
  _selectedId = null;
  d3.selectAll('.node').classed('selected', false).classed('dimmed', false);
  d3.selectAll('.link').classed('highlighted', false);
  closePanel();
}

// ─── Details Panel ─────────────────────────────────────────
function sessionTypeLabel(type) {
  return { manual: 'Manual Scan', csv: 'Bulk CSV', gmaps: 'Google Maps' }[type] || type || 'Unknown';
}

function showPanel(node, allNodes, allLinks) {
  const panel      = document.getElementById('gfy-panel');
  const panelBody  = document.getElementById('panel-body');
  const panelTitle = document.getElementById('panel-title');

  panel.classList.add('open');
  panelTitle.textContent = {
    domain: 'Domain', business: 'Business', email: 'Email', phone: 'Phone', social: 'Social',
  }[node.type] || 'Node';

  const neighbours = [];
  allLinks.forEach(l => {
    const s = linkEndpointId(l.source);
    const t = linkEndpointId(l.target);
    if (s === node.id) neighbours.push({ id: t, node: allNodes.find(n => n.id === t), edgeType: l.edgeType });
    if (t === node.id) neighbours.push({ id: s, node: allNodes.find(n => n.id === s), edgeType: l.edgeType });
  });

  const color = nodeColor(node);
  const hubCount = neighbours.filter(n => n.node?.type === 'domain' || n.node?.type === 'business').length;

  let html = `
    <div class="panel-node-type">
      <span class="panel-type-badge" style="background:${color}22;color:${color}">${node.type.toUpperCase()}</span>
      ${node.type === 'email' ? verifBadge(node.verificationStatus) : ''}
    </div>
    <div class="panel-field">
      <span class="panel-field-label">${node.type === 'phone' ? 'Number' : 'Identifier'}</span>
      <span class="panel-field-val mono">${esc(node.label)}</span>
    </div>`;

  if (node.address) {
    html += `<div class="panel-field">
      <span class="panel-field-label">Address</span>
      <span class="panel-field-val">${esc(node.address)}</span>
    </div>`;
  }

  if (node.sourceUrl && (node.type === 'domain' || node.type === 'business')) {
    html += `<div class="panel-field">
      <span class="panel-field-label">Website</span>
      <a class="panel-link" href="${esc(node.sourceUrl.startsWith('http') ? node.sourceUrl : 'https://' + node.sourceUrl)}" target="_blank" rel="noopener">${esc(truncate(node.sourceUrl, 40))}</a>
    </div>`;
  }

  if (node.url && node.type === 'social') {
    html += `<div class="panel-field">
      <span class="panel-field-label">Profile URL</span>
      <a class="panel-link" href="${esc(node.url)}" target="_blank" rel="noopener">${esc(truncate(node.url, 40))}</a>
    </div>`;
  }

  if (node.sessionTypes?.length) {
    html += `<div class="panel-field">
      <span class="panel-field-label">Source</span>
      <span class="panel-field-val">${esc([...new Set(node.sessionTypes)].map(sessionTypeLabel).join(', '))}</span>
    </div>`;
  }

  if (node.createdAt) {
    html += `<div class="panel-field">
      <span class="panel-field-label">First seen</span>
      <span class="panel-field-val">${new Date(node.createdAt).toLocaleDateString()}</span>
    </div>`;
  }

  if (node.type === 'phone' && hubCount) {
    html += `<div class="panel-field">
      <span class="panel-field-label">Linked to</span>
      <span class="panel-field-val">${hubCount} business${hubCount !== 1 ? 'es' : ''}/domain${hubCount !== 1 ? 's' : ''}</span>
    </div>`;
  }

  const socials = node.socialLinks || (node.type === 'social' && node.url ? [{ platform: node.label, url: node.url }] : []);
  if (socials.length) {
    html += `<div><p class="panel-section-title">Social profiles</p><div class="panel-social-list">`;
    for (const s of socials) {
      html += `<a class="panel-social-item" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.platform || 'Link')}</a>`;
    }
    html += `</div></div>`;
  }

  if (neighbours.length) {
    html += `<div><p class="panel-section-title">Connections (${neighbours.length})</p><div class="panel-connections-list">`;
    for (const { node: n, edgeType } of neighbours) {
      if (!n) continue;
      const nc = nodeColor(n);
      const edgeLabel = edgeType === 'shared_email' ? 'shared email'
        : edgeType === 'shared_phone' ? 'shared phone'
          : edgeType === 'has_website' ? 'website'
            : '';
      html += `<div class="panel-conn-item" data-node-id="${esc(n.id)}" title="${esc(n.label)}">
        <span class="panel-conn-dot" style="background:${nc}"></span>
        <span style="overflow:hidden;text-overflow:ellipsis;flex:1">${esc(truncate(n.label, 28))}</span>
        ${edgeLabel ? `<span class="panel-conn-tag">${edgeLabel}</span>` : ''}
      </div>`;
    }
    html += `</div></div>`;
  }

  html += `<div class="panel-actions">`;
  if (node.type === 'email' || node.type === 'phone') {
    html += `<button class="panel-action-btn" id="panel-copy" data-val="${esc(node.label)}">Copy ${node.type}</button>`;
  }
  const openUrl = node.sourceUrl || node.url;
  if (openUrl && node.type !== 'email' && node.type !== 'phone') {
    const href = openUrl.startsWith('http') ? openUrl : `https://${openUrl}`;
    html += `<button class="panel-action-btn panel-action-btn--outline" id="panel-open" data-url="${esc(href)}">Open website</button>`;
  }
  html += `</div>`;

  panelBody.innerHTML = html;

  panelBody.querySelectorAll('.panel-conn-item').forEach(el => {
    el.addEventListener('click', () => {
      const target = _allNodes.find(n => n.id === el.dataset.nodeId);
      if (target) focusNode(target);
    });
  });

  panelBody.querySelector('#panel-copy')?.addEventListener('click', e => {
    const val = e.currentTarget.dataset.val;
    navigator.clipboard.writeText(val).then(() => {
      e.currentTarget.textContent = 'Copied!';
      setTimeout(() => { e.currentTarget.textContent = `Copy ${node.type}`; }, 1500);
    });
  });

  panelBody.querySelector('#panel-open')?.addEventListener('click', e => {
    const url = e.currentTarget.dataset.url;
    if (url && typeof chrome !== 'undefined' && chrome.tabs?.create) {
      chrome.tabs.create({ url });
    } else if (url) {
      window.open(url, '_blank', 'noopener');
    }
  });
}

function closePanel() {
  document.getElementById('gfy-panel')?.classList.remove('open');
}

function verifBadge(status) {
  const cls = {
    valid: 'verif-valid', invalid: 'verif-invalid', risky: 'verif-risky',
    bounce: 'verif-bounce', basic_valid: 'verif-valid', basic_invalid: 'verif-invalid',
  }[status] || 'verif-unverified';
  return `<span class="panel-verif-badge ${cls}">${status || 'unverified'}</span>`;
}

// ─── Search ──────────────────────────────────────────────────
function runSearch(query) {
  const resultsEl = document.getElementById('gfy-search-results');
  if (!resultsEl) return;

  const q = query.trim().toLowerCase();
  if (!q) {
    resultsEl.hidden = true;
    resultsEl.innerHTML = '';
    return;
  }

  const { visibleNodes } = getVisibleGraph();
  const matches = visibleNodes
    .filter(n => (n.label || '').toLowerCase().includes(q) || (n.id || '').toLowerCase().includes(q))
    .slice(0, 12);

  if (!matches.length) {
    resultsEl.innerHTML = '<div class="gfy-search-empty">No matches</div>';
    resultsEl.hidden = false;
    return;
  }

  resultsEl.innerHTML = matches.map(n => `
    <button type="button" class="gfy-search-item" data-id="${esc(n.id)}">
      <span class="gfy-search-dot" style="background:${nodeColor(n)}"></span>
      <span>${esc(truncate(n.label, 36))}</span>
      <span class="gfy-search-type">${esc(n.type)}</span>
    </button>`).join('');
  resultsEl.hidden = false;

  resultsEl.querySelectorAll('.gfy-search-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const node = _allNodes.find(n => n.id === btn.dataset.id);
      if (node) {
        document.getElementById('gfy-search').value = node.label;
        resultsEl.hidden = true;
        focusNode(node);
      }
    });
  });
}

// ─── Filters ────────────────────────────────────────────────
function applyFilters() {
  const { visibleNodes, visibleLinks } = getVisibleGraph();
  renderGraph(visibleNodes, visibleLinks);
  setTimeout(zoomFit, 900);
}

function toggleChipSet(chip, set, onReload) {
  const key = chip.dataset.type || chip.dataset.source || chip.dataset.verif;
  if (set.has(key)) {
    set.delete(key);
    chip.classList.add('active');
    chip.classList.remove('inactive');
  } else {
    set.add(key);
    chip.classList.remove('active');
    chip.classList.add('inactive');
  }
  if (onReload) loadAndRender();
  else applyFilters();
}

// ─── Zoom controls ─────────────────────────────────────────
function zoomBy(factor) {
  if (!_svg || !_zoomBeh) return;
  _svg.transition().duration(250).call(_zoomBeh.scaleBy, factor);
}

function zoomFit() {
  if (!_svg || !_zoomBeh || !_gMain) return;
  const wrap = document.getElementById('gfy-canvas');
  const W = wrap.clientWidth;
  const H = wrap.clientHeight;
  const bounds = _gMain.node().getBBox();
  if (!bounds.width || !bounds.height) return;

  const scale = Math.min(0.9 * W / bounds.width, 0.9 * H / bounds.height, 4);
  const tx = W / 2 - scale * (bounds.x + bounds.width / 2);
  const ty = H / 2 - scale * (bounds.y + bounds.height / 2);

  _svg.transition().duration(400)
    .call(_zoomBeh.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
}

// ─── Stats & badge ─────────────────────────────────────────
function updateStats(nodes, links) {
  document.getElementById('stat-nodes').textContent   = `${nodes.length} nodes`;
  document.getElementById('stat-edges').textContent   = `${links.length} edges`;
  document.getElementById('stat-domains').textContent = `${nodes.filter(n => n.type === 'domain' || n.type === 'business').length} hubs`;
  document.getElementById('stat-emails').textContent  = `${nodes.filter(n => n.type === 'email').length} emails`;
}

function updateBadge(nodes) {
  const leadCount = nodes.filter(n => n.type === 'email' || n.type === 'phone').length;
  document.getElementById('gfy-badge').textContent = `${leadCount} lead${leadCount !== 1 ? 's' : ''}`;
}

function updatePlanBadge(isPremium) {
  const badge = document.getElementById('plan-badge');
  if (!badge) return;
  badge.textContent = isPremium ? 'Pro' : 'Free';
  badge.className   = `gfy-plan-badge ${isPremium ? 'badge-paid' : 'badge-free'}`;
}

// ─── Export ────────────────────────────────────────────────
function exportJSON() {
  const data = {
    meta: {
      exported:  new Date().toISOString(),
      generator: 'Lead Excavator — Lead Graph',
      nodeCount: _allNodes.length,
      edgeCount: _allLinks.length,
    },
    nodes: _allNodes.map(n => ({
      id: n.id, type: n.type, label: n.label,
      verificationStatus: n.verificationStatus || null,
      createdAt: n.createdAt || null,
      url: n.url || n.sourceUrl || null,
    })),
    edges: _allLinks.map(l => ({
      source: linkEndpointId(l.source),
      target: linkEndpointId(l.target),
      type:   l.edgeType || 'has',
      sharedEmail: l.sharedEmail || null,
      sharedPhone: l.sharedPhone || null,
    })),
  };
  download('lead-graph.json', JSON.stringify(data, null, 2), 'application/json');
}

function exportCSV() {
  const rows = ['id,type,label,verificationStatus,connections'];
  const degMap = computeDegrees(_allNodes, _allLinks);
  for (const n of _allNodes) {
    rows.push([csvEsc(n.id), csvEsc(n.type), csvEsc(n.label), csvEsc(n.verificationStatus || ''), degMap.get(n.id) || 0].join(','));
  }
  download('lead-graph-nodes.csv', rows.join('\n'), 'text/csv');

  const erows = ['source,target,type,sharedEmail,sharedPhone'];
  for (const l of _allLinks) {
    erows.push([
      csvEsc(linkEndpointId(l.source)), csvEsc(linkEndpointId(l.target)),
      csvEsc(l.edgeType || 'has'), csvEsc(l.sharedEmail || ''), csvEsc(l.sharedPhone || ''),
    ].join(','));
  }
  setTimeout(() => download('lead-graph-edges.csv', erows.join('\n'), 'text/csv'), 400);
}

function download(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ─── Utility ────────────────────────────────────────────────
function truncate(str, max) {
  if (!str) return '';
  return str.length > max ? str.slice(0, max) + '…' : str;
}

function esc(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function csvEsc(val) {
  const s = String(val || '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function darken(hex, amount) {
  if (!hex || !hex.startsWith('#')) return hex;
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, ((n >> 16) & 255) - Math.round(255 * amount));
  const gr = Math.max(0, ((n >> 8)  & 255) - Math.round(255 * amount));
  const b = Math.max(0, ( n        & 255) - Math.round(255 * amount));
  return `rgb(${r},${gr},${b})`;
}

// ─── Load data ─────────────────────────────────────────────
async function loadAndRender() {
  const wrap = document.getElementById('gfy-canvas');
  let loader = wrap.querySelector('.gfy-loading');
  if (!loader) {
    loader = document.createElement('div');
    loader.className = 'gfy-loading';
    loader.innerHTML = '<div class="spinner"></div>';
    wrap.appendChild(loader);
  }
  loader.classList.remove('hidden');

  try {
    const subKeys = window.Subscription?.STORAGE_KEYS || [];
    const data = await storageGet([...subKeys, 'le_history', 'le_theme']);

    const theme = data.le_theme || localStorage.getItem('le_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('le_theme', theme); } catch {}

    if (window.Subscription?.computeAccess) {
      _isPremium = window.Subscription.isUnlimited(window.Subscription.computeAccess(data));
      updatePlanBadge(_isPremium);
    }

    const hist     = data.le_history || { sessions: [] };
    const sessions = filterSessions(Array.isArray(hist.sessions) ? hist.sessions : []);

    const { nodes, links } = buildGraph(sessions);
    _allNodes = nodes;
    _allLinks = links;

    const { visibleNodes, visibleLinks } = getVisibleGraph();
    renderGraph(visibleNodes, visibleLinks);
    setTimeout(zoomFit, 1200);
  } catch (err) {
    console.error('[Graphify] Error loading data:', err);
  } finally {
    loader.classList.add('hidden');
  }
}

// ─── Boot ─────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.get(['le_theme'], r => {
      const t = r.le_theme || 'dark';
      document.documentElement.setAttribute('data-theme', t);
      try { localStorage.setItem('le_theme', t); } catch {}
    });
  }

  document.getElementById('btn-back')?.addEventListener('click', () => {
    if (history.length > 1) history.back(); else window.close();
  });

  document.getElementById('btn-refresh')?.addEventListener('click', loadAndRender);
  document.getElementById('panel-close')?.addEventListener('click', deselectNode);

  document.querySelectorAll('.gfy-chip[data-type]').forEach(chip => {
    chip.addEventListener('click', () => toggleChipSet(chip, _hiddenTypes, false));
  });

  document.querySelectorAll('.gfy-chip[data-source]').forEach(chip => {
    chip.addEventListener('click', () => toggleChipSet(chip, _hiddenSources, true));
  });

  document.querySelectorAll('.gfy-chip[data-verif]').forEach(chip => {
    chip.addEventListener('click', () => toggleChipSet(chip, _hiddenVerif, false));
  });

  document.getElementById('period-select')?.addEventListener('change', e => {
    _periodDays = parseInt(e.target.value, 10);
    loadAndRender();
  });

  const searchInput = document.getElementById('gfy-search');
  searchInput?.addEventListener('input', e => runSearch(e.target.value));
  searchInput?.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      const first = document.querySelector('.gfy-search-item');
      if (first) first.click();
    }
    if (e.key === 'Escape') {
      document.getElementById('gfy-search-results').hidden = true;
    }
  });

  document.addEventListener('click', e => {
    if (!e.target.closest('.gfy-search-wrap')) {
      const results = document.getElementById('gfy-search-results');
      if (results) results.hidden = true;
    }
  });

  document.getElementById('btn-zoom-in')?.addEventListener('click',  () => zoomBy(1.4));
  document.getElementById('btn-zoom-out')?.addEventListener('click', () => zoomBy(0.7));
  document.getElementById('btn-zoom-fit')?.addEventListener('click', zoomFit);
  document.getElementById('btn-export-json')?.addEventListener('click', exportJSON);
  document.getElementById('btn-export-csv')?.addEventListener('click', exportCSV);

  document.addEventListener('keydown', e => {
    if (e.target.matches('input, textarea')) return;
    if (e.key === 'Escape') deselectNode();
    if (e.key === 'f' || e.key === 'F') zoomFit();
    if (e.key === '+' || e.key === '=') zoomBy(1.3);
    if (e.key === '-') zoomBy(0.77);
  });

  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && 'le_theme' in changes) {
        const t = changes.le_theme.newValue || 'dark';
        document.documentElement.setAttribute('data-theme', t);
        try { localStorage.setItem('le_theme', t); } catch {}
      }
    });
  }

  loadAndRender();
});
