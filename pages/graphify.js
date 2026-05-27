/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — pages/graphify.js
   Knowledge Graph viewer — D3 v7 force-directed layout
   Reads: chrome.storage.local (le_history)
═══════════════════════════════════════════════════════════ */
'use strict';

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
};

function emailColor(verif) {
  switch (verif) {
    case 'valid':   return '#22C55E';
    case 'invalid': return '#EF4444';
    case 'risky':   return '#EAB308';
    case 'bounce':  return '#F87171';
    default:        return '#64748B';
  }
}

function nodeColor(node) {
  if (node.type === 'email') return emailColor(node.verificationStatus);
  return NODE_COLORS[node.type] || '#888';
}

function nodeRadius(node, degree) {
  const base = { domain: 14, business: 14, email: 10, phone: 10 }[node.type] || 10;
  return Math.min(base + Math.sqrt(degree || 0) * 1.5, 28);
}

function nodeGlyph(type) {
  return { domain: 'D', business: 'B', email: 'E', phone: 'P' }[type] || '?';
}

// ─── Data processing ────────────────────────────────────────

/**
 * Build nodes and links arrays from le_history sessions.
 * Returns { nodes, links }
 */
function buildGraph(sessions) {
  const nodesMap  = new Map(); // id → node
  const linksSet  = new Set(); // "sourceId||targetId" dedup
  const links     = [];

  // email → [domainId, ...] for shared-email detection
  const emailToDomains = new Map();

  function addNode(id, props) {
    if (!nodesMap.has(id)) {
      nodesMap.set(id, { id, ...props });
    } else {
      // Merge: upgrade verif status if better
      const existing = nodesMap.get(id);
      if (props.verificationStatus && existing.verificationStatus === 'unverified') {
        existing.verificationStatus = props.verificationStatus;
      }
    }
    return nodesMap.get(id);
  }

  function addLink(sourceId, targetId, props = {}) {
    const key = `${sourceId}||${targetId}`;
    const keyR = `${targetId}||${sourceId}`;
    if (linksSet.has(key) || linksSet.has(keyR)) return;
    linksSet.add(key);
    links.push({ source: sourceId, target: targetId, ...props });
  }

  for (const session of sessions) {
    if (!session || !Array.isArray(session.contacts)) continue;

    const isGmaps   = session.type === 'gmaps';
    const nodeType  = isGmaps ? 'business' : 'domain';

    // Derive domain id from session name or first contact sourceUrl
    let domainId = session.name;
    if (!domainId && session.contacts[0]?.sourceUrl) {
      try { domainId = new URL(session.contacts[0].sourceUrl).hostname.replace(/^www\./, ''); } catch {}
    }
    if (!domainId) continue;

    addNode(domainId, {
      type:      nodeType,
      label:     domainId,
      sessionId: session.id,
      createdAt: session.createdAt,
    });

    for (const contact of session.contacts) {
      if (contact.email) {
        const emailId = contact.email.toLowerCase().trim();
        if (!emailId.includes('@')) continue;

        addNode(emailId, {
          type:               'email',
          label:              emailId,
          emailType:          contact.emailType || 'generic',
          verificationStatus: contact.verificationStatus || 'unverified',
          socialLinks:        contact.socialLinks || [],
        });

        addLink(domainId, emailId, { edgeType: 'has_email' });

        // Track for shared-email detection
        if (!emailToDomains.has(emailId)) emailToDomains.set(emailId, []);
        emailToDomains.get(emailId).push(domainId);
      }

      if (contact.phone) {
        const phone = typeof contact.phone === 'string'
          ? contact.phone.trim()
          : (contact.phone.phone || '').trim();
        if (!phone) continue;

        const phoneId = `phone:${phone}`;
        addNode(phoneId, { type: 'phone', label: phone });
        addLink(domainId, phoneId, { edgeType: 'has_phone' });
      }
    }
  }

  // Add shared-email edges between domains
  for (const [emailId, domainIds] of emailToDomains) {
    const unique = [...new Set(domainIds)];
    for (let i = 0; i < unique.length - 1; i++) {
      for (let j = i + 1; j < unique.length; j++) {
        addLink(unique[i], unique[j], { edgeType: 'shared_email', sharedEmail: emailId });
      }
    }
  }

  return { nodes: [...nodesMap.values()], links };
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

// ─── State ─────────────────────────────────────────────────
let _allNodes   = [];
let _allLinks   = [];
let _simulation = null;
let _svg        = null;
let _zoomBeh    = null;
let _gMain      = null;  // main g element that gets zoomed
let _selectedId = null;
let _hiddenTypes = new Set();

// ─── D3 Rendering ──────────────────────────────────────────
function renderGraph(nodes, links) {
  const wrap = document.getElementById('gfy-canvas');
  const empty = document.getElementById('gfy-empty');

  // Remove any previous SVG
  d3.select('#gfy-canvas svg').remove();
  if (_simulation) { _simulation.stop(); _simulation = null; }

  // Loading overlay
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

  // Build SVG
  const svg = d3.select(wrap)
    .append('svg')
    .attr('width', '100%')
    .attr('height', '100%');

  _svg = svg;

  // Arrow marker (not used but declared for future directed mode)
  svg.append('defs').append('marker')
    .attr('id', 'arrow')
    .attr('viewBox', '0 -5 10 10')
    .attr('refX', 20)
    .attr('markerWidth', 6)
    .attr('markerHeight', 6)
    .attr('orient', 'auto')
    .append('path')
    .attr('d', 'M0,-5L10,0L0,5')
    .attr('fill', 'rgba(255,255,255,0.2)');

  // Zoom behaviour
  const zoom = d3.zoom()
    .scaleExtent([0.05, 8])
    .on('zoom', (event) => {
      _gMain.attr('transform', event.transform);
    });
  _zoomBeh = zoom;
  svg.call(zoom);
  svg.on('dblclick.zoom', null);

  // Main group
  const g = svg.append('g');
  _gMain = g;

  // Degree map for sizing
  const deg = computeDegrees(nodes, links);

  // Edges
  const linkSel = g.append('g').attr('class', 'links')
    .selectAll('line')
    .data(links)
    .join('line')
    .attr('class', d => `link${d.edgeType === 'shared_email' ? ' shared-edge' : ''}`)
    .attr('stroke-opacity', d => d.edgeType === 'shared_email' ? 0.6 : 0.5);

  // Nodes
  const nodeSel = g.append('g').attr('class', 'nodes')
    .selectAll('g')
    .data(nodes, d => d.id)
    .join('g')
    .attr('class', 'node')
    .attr('data-id', d => d.id)
    .call(
      d3.drag()
        .on('start', dragStart)
        .on('drag',  dragged)
        .on('end',   dragEnd)
    )
    .on('click', (event, d) => {
      event.stopPropagation();
      selectNode(d, nodes, links);
    })
    .on('mouseenter', (event, d) => {
      const tip = document.getElementById('gfy-tooltip');
      if (!tip) return;
      tip.textContent = d.label;
      tip.style.display = '';
    })
    .on('mousemove', (event) => {
      const tip = document.getElementById('gfy-tooltip');
      if (!tip) return;
      const wrap = document.getElementById('gfy-canvas');
      const rect = wrap.getBoundingClientRect();
      tip.style.left = (event.clientX - rect.left + 12) + 'px';
      tip.style.top  = (event.clientY - rect.top  - 28) + 'px';
    })
    .on('mouseleave', () => {
      const tip = document.getElementById('gfy-tooltip');
      if (tip) tip.style.display = 'none';
    });

  // Circles
  nodeSel.append('circle')
    .attr('r', d => nodeRadius(d, deg.get(d.id)))
    .attr('fill', d => nodeColor(d))
    .attr('stroke', d => darken(nodeColor(d), 0.3))
    .attr('fill-opacity', 0.9);

  // Glyphs (letter in centre)
  nodeSel.append('text')
    .attr('class', 'node-glyph')
    .attr('text-anchor', 'middle')
    .text(d => nodeGlyph(d.type));

  // Labels (below node)
  nodeSel.append('text')
    .attr('class', 'node-label')
    .attr('dy', d => nodeRadius(d, deg.get(d.id)) + 12)
    .attr('text-anchor', 'middle')
    .text(d => truncate(d.label, 20));

  // Force simulation
  const sim = d3.forceSimulation(nodes)
    .force('link', d3.forceLink(links)
      .id(d => d.id)
      .distance(d => d.edgeType === 'shared_email' ? 120 : 80)
      .strength(d => d.edgeType === 'shared_email' ? 0.15 : 0.4))
    .force('charge', d3.forceManyBody()
      .strength(d => -(80 + deg.get(d.id) * 15)))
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

  // Click background → deselect
  svg.on('click', () => {
    deselectNode();
  });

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

// ─── Selection ─────────────────────────────────────────────
function selectNode(node, allNodes, allLinks) {
  _selectedId = node.id;

  // Highlight connected nodes
  const connectedIds = new Set([node.id]);
  allLinks.forEach(l => {
    const s = typeof l.source === 'object' ? l.source.id : l.source;
    const t = typeof l.target === 'object' ? l.target.id : l.target;
    if (s === node.id) connectedIds.add(t);
    if (t === node.id) connectedIds.add(s);
  });

  d3.selectAll('.node')
    .classed('selected', d => d.id === node.id)
    .classed('dimmed',   d => !connectedIds.has(d.id));

  d3.selectAll('.link')
    .classed('highlighted', d => {
      const s = typeof d.source === 'object' ? d.source.id : d.source;
      const t = typeof d.target === 'object' ? d.target.id : d.target;
      return s === node.id || t === node.id;
    });

  showPanel(node, allNodes, allLinks);
}

function deselectNode() {
  _selectedId = null;
  d3.selectAll('.node').classed('selected', false).classed('dimmed', false);
  d3.selectAll('.link').classed('highlighted', false);
  closePanel();
}

// ─── Details Panel ─────────────────────────────────────────
function showPanel(node, allNodes, allLinks) {
  const panel     = document.getElementById('gfy-panel');
  const panelBody = document.getElementById('panel-body');
  const panelTitle = document.getElementById('panel-title');

  panel.classList.add('open');
  panelTitle.textContent = {
    domain: 'Domain', business: 'Business', email: 'Email', phone: 'Phone',
  }[node.type] || 'Node';

  // Find neighbours
  const neighbours = [];
  allLinks.forEach(l => {
    const s = typeof l.source === 'object' ? l.source.id : l.source;
    const t = typeof l.target === 'object' ? l.target.id : l.target;
    if (s === node.id) neighbours.push({ id: t, node: allNodes.find(n => n.id === t), edgeType: l.edgeType });
    if (t === node.id) neighbours.push({ id: s, node: allNodes.find(n => n.id === s), edgeType: l.edgeType });
  });

  const color = nodeColor(node);

  let html = `
    <div class="panel-node-type">
      <span class="panel-type-badge" style="background:${color}22;color:${color}">${node.type.toUpperCase()}</span>
      ${node.type === 'email' ? verifBadge(node.verificationStatus) : ''}
    </div>
    <div class="panel-field">
      <span class="panel-field-label">${node.type === 'phone' ? 'Number' : 'Identifier'}</span>
      <span class="panel-field-val mono">${esc(node.label)}</span>
    </div>`;

  if (node.emailType) {
    html += `<div class="panel-field">
      <span class="panel-field-label">Email type</span>
      <span class="panel-field-val">${esc(node.emailType)}</span>
    </div>`;
  }

  if (node.createdAt) {
    html += `<div class="panel-field">
      <span class="panel-field-label">First seen</span>
      <span class="panel-field-val">${new Date(node.createdAt).toLocaleDateString()}</span>
    </div>`;
  }

  if (neighbours.length) {
    html += `<div>
      <p class="panel-section-title">Connections (${neighbours.length})</p>
      <div class="panel-connections-list">`;

    for (const { node: n, edgeType } of neighbours) {
      if (!n) continue;
      const nc = nodeColor(n);
      html += `<div class="panel-conn-item" data-node-id="${esc(n.id)}" title="${esc(n.label)}">
        <span class="panel-conn-dot" style="background:${nc}"></span>
        <span style="overflow:hidden;text-overflow:ellipsis;flex:1">${esc(truncate(n.label, 28))}</span>
        ${edgeType === 'shared_email' ? '<span style="font-size:9px;opacity:0.5;flex-shrink:0">shared</span>' : ''}
      </div>`;
    }
    html += `</div></div>`;
  }

  // Copy button for emails and phones
  if (node.type === 'email' || node.type === 'phone') {
    html += `<button class="panel-copy-btn" id="panel-copy" data-val="${esc(node.label)}">Copy ${node.type}</button>`;
  }

  panelBody.innerHTML = html;

  // Click connection → jump to that node
  panelBody.querySelectorAll('.panel-conn-item').forEach(el => {
    el.addEventListener('click', () => {
      const target = _allNodes.find(n => n.id === el.dataset.nodeId);
      if (target) selectNode(target, _allNodes, _allLinks);
    });
  });

  // Copy button
  panelBody.querySelector('#panel-copy')?.addEventListener('click', e => {
    const val = e.currentTarget.dataset.val;
    navigator.clipboard.writeText(val).then(() => {
      e.currentTarget.textContent = 'Copied!';
      setTimeout(() => { e.currentTarget.textContent = `Copy ${node.type}`; }, 1500);
    });
  });
}

function closePanel() {
  document.getElementById('gfy-panel').classList.remove('open');
}

function verifBadge(status) {
  const cls = { valid: 'verif-valid', invalid: 'verif-invalid', risky: 'verif-risky', bounce: 'verif-bounce' }[status] || 'verif-unverified';
  return `<span class="panel-verif-badge ${cls}">${status || 'unverified'}</span>`;
}

// ─── Filters ────────────────────────────────────────────────
function applyFilters() {
  if (!_svg) return;

  // Hide/show nodes without restarting simulation
  d3.selectAll('.node').each(function(d) {
    d3.select(this).style('display', _hiddenTypes.has(d.type) ? 'none' : '');
  });

  // Hide links where either endpoint type is hidden
  d3.selectAll('.link').each(function(d) {
    const sType = (typeof d.source === 'object' ? d.source : _allNodes.find(n => n.id === d.source))?.type;
    const tType = (typeof d.target === 'object' ? d.target : _allNodes.find(n => n.id === d.target))?.type;
    d3.select(this).style('display', (_hiddenTypes.has(sType) || _hiddenTypes.has(tType)) ? 'none' : '');
  });

  // Update status bar counts to reflect visible nodes/links
  const visibleNodes = _allNodes.filter(n => !_hiddenTypes.has(n.type));
  const visibleIds   = new Set(visibleNodes.map(n => n.id));
  const visibleLinks = _allLinks.filter(l => {
    const s = typeof l.source === 'object' ? l.source.id : l.source;
    const t = typeof l.target === 'object' ? l.target.id : l.target;
    return visibleIds.has(s) && visibleIds.has(t);
  });
  updateStats(visibleNodes, visibleLinks);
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

  const scale = Math.min(
    0.9 * W / bounds.width,
    0.9 * H / bounds.height,
    4
  );
  const tx = W / 2 - scale * (bounds.x + bounds.width / 2);
  const ty = H / 2 - scale * (bounds.y + bounds.height / 2);

  _svg.transition().duration(400)
    .call(_zoomBeh.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
}

// ─── Stats & badge ─────────────────────────────────────────
function updateStats(nodes, links) {
  document.getElementById('stat-nodes').textContent  = `${nodes.length} nodes`;
  document.getElementById('stat-edges').textContent  = `${links.length} edges`;
  document.getElementById('stat-domains').textContent = `${nodes.filter(n => n.type === 'domain' || n.type === 'business').length} domains`;
  document.getElementById('stat-emails').textContent  = `${nodes.filter(n => n.type === 'email').length} emails`;
}

function updateBadge(nodes) {
  const leadCount = nodes.filter(n => n.type === 'email' || n.type === 'phone').length;
  document.getElementById('gfy-badge').textContent = `${leadCount} lead${leadCount !== 1 ? 's' : ''}`;
}

// ─── Export ────────────────────────────────────────────────
function exportJSON() {
  const data = {
    meta: {
      exported:   new Date().toISOString(),
      generator:  'Lead Excavator — Lead Graph',
      nodeCount:  _allNodes.length,
      edgeCount:  _allLinks.length,
    },
    nodes: _allNodes.map(n => ({
      id:                 n.id,
      type:               n.type,
      label:              n.label,
      emailType:          n.emailType          || null,
      verificationStatus: n.verificationStatus || null,
      createdAt:          n.createdAt          || null,
    })),
    edges: _allLinks.map(l => ({
      source:      typeof l.source === 'object' ? l.source.id : l.source,
      target:      typeof l.target === 'object' ? l.target.id : l.target,
      type:        l.edgeType || 'has',
      sharedEmail: l.sharedEmail || null,
    })),
  };

  download('lead-graph.json', JSON.stringify(data, null, 2), 'application/json');
}

function exportCSV() {
  const rows = ['id,type,label,emailType,verificationStatus,connections'];
  const degMap = computeDegrees(_allNodes, _allLinks);

  for (const n of _allNodes) {
    rows.push([
      csvEsc(n.id),
      csvEsc(n.type),
      csvEsc(n.label),
      csvEsc(n.emailType || ''),
      csvEsc(n.verificationStatus || ''),
      degMap.get(n.id) || 0,
    ].join(','));
  }

  download('lead-graph-nodes.csv', rows.join('\n'), 'text/csv');

  // Also export edges
  const erows = ['source,target,type,sharedEmail'];
  for (const l of _allLinks) {
    const s = typeof l.source === 'object' ? l.source.id : l.source;
    const t = typeof l.target === 'object' ? l.target.id : l.target;
    erows.push([csvEsc(s), csvEsc(t), csvEsc(l.edgeType || 'has'), csvEsc(l.sharedEmail || '')].join(','));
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
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, ((n >> 16) & 255) - Math.round(255 * amount));
  const gr = Math.max(0, ((n >> 8)  & 255) - Math.round(255 * amount));
  const b = Math.max(0, ( n        & 255) - Math.round(255 * amount));
  return `rgb(${r},${gr},${b})`;
}

// ─── Load data ─────────────────────────────────────────────
async function loadAndRender() {
  // Show spinner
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
    const data = await storageGet(['le_history', 'le_theme']);

    // Sync theme
    const theme = data.le_theme || localStorage.getItem('le_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('le_theme', theme); } catch {}

    const hist     = data.le_history || { sessions: [] };
    const sessions = Array.isArray(hist.sessions) ? hist.sessions : [];

    const { nodes, links } = buildGraph(sessions);
    _allNodes = nodes;
    _allLinks = links;

    // Apply any active type filters
    const visibleNodes = nodes.filter(n => !_hiddenTypes.has(n.type));
    const visibleIds   = new Set(visibleNodes.map(n => n.id));
    const visibleLinks = links.filter(l => {
      const s = typeof l.source === 'object' ? l.source.id : l.source;
      const t = typeof l.target === 'object' ? l.target.id : l.target;
      return visibleIds.has(s) && visibleIds.has(t);
    });

    renderGraph(visibleNodes, visibleLinks);

    // Auto fit after simulation settles
    setTimeout(zoomFit, 1200);

  } catch (err) {
    console.error('[Graphify] Error loading data:', err);
  } finally {
    loader.classList.add('hidden');
  }
}

// ─── Boot ─────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {

  // Theme
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.get(['le_theme'], r => {
      const t = r.le_theme || 'dark';
      document.documentElement.setAttribute('data-theme', t);
      try { localStorage.setItem('le_theme', t); } catch {}
    });
  }

  // Back button
  document.getElementById('btn-back')?.addEventListener('click', () => {
    if (history.length > 1) history.back(); else window.close();
  });

  // Refresh
  document.getElementById('btn-refresh')?.addEventListener('click', loadAndRender);

  // Panel close
  document.getElementById('panel-close')?.addEventListener('click', deselectNode);

  // Filter chips
  document.querySelectorAll('.gfy-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const type = chip.dataset.type;
      if (_hiddenTypes.has(type)) {
        _hiddenTypes.delete(type);
        chip.classList.add('active');
        chip.classList.remove('inactive');
      } else {
        _hiddenTypes.add(type);
        chip.classList.remove('active');
        chip.classList.add('inactive');
      }
      applyFilters();
    });
  });

  // Zoom controls
  document.getElementById('btn-zoom-in')?.addEventListener('click',  () => zoomBy(1.4));
  document.getElementById('btn-zoom-out')?.addEventListener('click', () => zoomBy(0.7));
  document.getElementById('btn-zoom-fit')?.addEventListener('click', zoomFit);

  // Export
  document.getElementById('btn-export-json')?.addEventListener('click', exportJSON);
  document.getElementById('btn-export-csv')?.addEventListener('click',  exportCSV);

  // Keyboard shortcuts
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') deselectNode();
    if (e.key === 'f' || e.key === 'F') zoomFit();
    if (e.key === '+' || e.key === '=') zoomBy(1.3);
    if (e.key === '-') zoomBy(0.77);
  });

  // Live theme changes (extension storage)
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
