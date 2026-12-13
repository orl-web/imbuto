(function () {
  const canvas = document.getElementById('graph-canvas');
  const ctx = canvas.getContext('2d');
  const sidePanel = document.getElementById('side-panel');
  const listView = document.getElementById('list-view');
  const emptyState = document.getElementById('empty-state');
  const legend = document.getElementById('legend');
  const searchInput = document.getElementById('search-input');
  const btnGraphView = document.getElementById('btn-graph-view');
  const btnListView = document.getElementById('btn-list-view');
  const graphPane = document.querySelector('.graph-pane');

  const TYPE_COLORS = {
    text: '#ff8a3d',
    image: '#4db8ff',
    drawing: '#b38aff',
    audio: '#5ad1a0',
    video: '#ff6b81',
    file: '#f4c95d',
  };
  const TYPE_LABELS = { text: 'Text', image: 'Photo', drawing: 'Sketch', audio: 'Voice', video: 'Video', file: 'File' };

  let nodes = [];
  let edges = [];
  let notesById = {};
  let cssWidth = 0, cssHeight = 0;
  let view = { x: 0, y: 0, scale: 1 };
  let dragNode = null;
  let dragMoved = false;
  let panning = false;
  let panLast = null;
  let hoverNode = null;
  let selectedId = null;
  let query = '';
  let mode = 'graph';
  let settled = false;

  legend.innerHTML = Object.keys(TYPE_COLORS)
    .map((t) => `<span class="chip" style="color:${TYPE_COLORS[t]}"><span class="type-badge type-${t}" style="margin-right:4px"></span>${TYPE_LABELS[t]}</span>`)
    .join('');

  function resize() {
    const rect = graphPane.getBoundingClientRect();
    cssWidth = rect.width;
    cssHeight = rect.height;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(cssWidth * dpr));
    canvas.height = Math.max(1, Math.round(cssHeight * dpr));
    canvas.style.width = cssWidth + 'px';
    canvas.style.height = cssHeight + 'px';
  }
  window.addEventListener('resize', resize);
  resize();

  function degreeOf(id) {
    let d = 0;
    edges.forEach((e) => { if (e.source === id || e.target === id) d++; });
    return d;
  }

  function layoutInit(freshIds) {
    const cx = cssWidth / 2 || 400;
    const cy = cssHeight / 2 || 300;
    const list = nodes.filter((n) => freshIds.has(n.id));
    list.forEach((n, i) => {
      const angle = (i / Math.max(list.length, 1)) * Math.PI * 2;
      const r = Math.min(cssWidth, cssHeight || 600) * 0.28;
      n.x = cx + Math.cos(angle) * r + (Math.random() - 0.5) * 30;
      n.y = cy + Math.sin(angle) * r + (Math.random() - 0.5) * 30;
      n.vx = 0;
      n.vy = 0;
    });
  }

  function tick() {
    if (!nodes.length) return;
    const cx = cssWidth / 2;
    const cy = cssHeight / 2;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j];
        let dx = a.x - b.x, dy = a.y - b.y;
        let distSq = dx * dx + dy * dy;
        if (distSq < 4) distSq = 4;
        const dist = Math.sqrt(distSq);
        const force = 42000 / distSq;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        if (a !== dragNode) { a.vx += fx; a.vy += fy; }
        if (b !== dragNode) { b.vx -= fx; b.vy -= fy; }
      }
    }
    edges.forEach((e) => {
      const a = nodes.find((x) => x.id === e.source);
      const b = nodes.find((x) => x.id === e.target);
      if (!a || !b) return;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 1);
      const ideal = e.kind === 'link' ? 110 : 160;
      const k = 0.018 * Math.min(e.weight, 5);
      const force = (dist - ideal) * k;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      if (a !== dragNode) { a.vx += fx; a.vy += fy; }
      if (b !== dragNode) { b.vx -= fx; b.vy -= fy; }
    });
    let energy = 0;
    nodes.forEach((n) => {
      if (n === dragNode) return;
      n.vx += (cx - n.x) * 0.0012;
      n.vy += (cy - n.y) * 0.0012;
      n.vx *= 0.82;
      n.vy *= 0.82;
      n.x += n.vx;
      n.y += n.vy;
      energy += n.vx * n.vx + n.vy * n.vy;
    });
    settled = !dragNode && energy / Math.max(nodes.length, 1) < 0.01;
  }

  function nodeRadius(n) {
    return 9 + Math.min(degreeOf(n.id) * 1.6, 11);
  }

  function matchesQuery(n) {
    if (!query) return true;
    const hay = (n.title + ' ' + (n.tags || []).join(' ')).toLowerCase();
    return hay.includes(query);
  }

  function draw() {
    const dpr = window.devicePixelRatio || 1;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);
    ctx.translate(view.x, view.y);
    ctx.scale(view.scale, view.scale);

    const showAllLabels = nodes.length <= 25;
    const active = query ? nodes.filter(matchesQuery) : null;

    edges.forEach((e) => {
      const a = nodes.find((x) => x.id === e.source);
      const b = nodes.find((x) => x.id === e.target);
      if (!a || !b) return;
      const dim = active && (!matchesQuery(a) || !matchesQuery(b));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = e.kind === 'link'
        ? `rgba(255,138,61,${dim ? 0.08 : 0.5})`
        : `rgba(255,255,255,${dim ? 0.03 : 0.1})`;
      ctx.lineWidth = Math.min(e.weight, 4) * (e.kind === 'link' ? 0.9 : 0.6);
      ctx.stroke();
    });

    nodes.forEach((n) => {
      const r = nodeRadius(n);
      const color = TYPE_COLORS[n.type] || TYPE_COLORS.text;
      const dim = active && !matchesQuery(n);
      const isSelected = n.id === selectedId;
      const isHover = n === hoverNode;

      ctx.globalAlpha = dim ? 0.18 : 1;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      if (isSelected || isHover) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 18;
      } else {
        ctx.shadowBlur = 0;
      }
      ctx.fill();
      ctx.shadowBlur = 0;

      if (isSelected) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, r + 4, 0, Math.PI * 2);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      if (!dim && (showAllLabels || isHover || isSelected)) {
        ctx.font = '12px -apple-system, Segoe UI, sans-serif';
        ctx.fillStyle = 'rgba(232,234,237,0.92)';
        ctx.textAlign = 'center';
        const label = n.title.length > 26 ? n.title.slice(0, 24) + '…' : n.title;
        ctx.fillText(label, n.x, n.y + r + 14);
      }
      ctx.globalAlpha = 1;
    });

    ctx.restore();
  }

  function loop() {
    if (!settled) tick();
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  function screenToWorld(sx, sy) {
    return { x: (sx - view.x) / view.scale, y: (sy - view.y) / view.scale };
  }

  function nodeAt(worldX, worldY) {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const r = nodeRadius(n) + 7;
      const dx = n.x - worldX, dy = n.y - worldY;
      if (dx * dx + dy * dy <= r * r) return n;
    }
    return null;
  }

  function getPos(evt) {
    const rect = canvas.getBoundingClientRect();
    return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
  }

  canvas.addEventListener('pointerdown', (e) => {
    const pos = getPos(e);
    const world = screenToWorld(pos.x, pos.y);
    const hit = nodeAt(world.x, world.y);
    dragMoved = false;
    if (hit) {
      dragNode = hit;
      settled = false;
      canvas.setPointerCapture(e.pointerId);
    } else {
      panning = true;
      panLast = pos;
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const pos = getPos(e);
    if (dragNode) {
      dragMoved = true;
      const world = screenToWorld(pos.x, pos.y);
      dragNode.x = world.x;
      dragNode.y = world.y;
      dragNode.vx = 0;
      dragNode.vy = 0;
    } else if (panning) {
      view.x += pos.x - panLast.x;
      view.y += pos.y - panLast.y;
      panLast = pos;
    } else {
      const world = screenToWorld(pos.x, pos.y);
      hoverNode = nodeAt(world.x, world.y);
      canvas.style.cursor = hoverNode ? 'pointer' : 'grab';
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (dragNode && !dragMoved) {
      selectNode(dragNode.id);
    }
    dragNode = null;
    panning = false;
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const pos = getPos(e);
    const world = screenToWorld(pos.x, pos.y);
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    const newScale = Math.min(Math.max(view.scale * delta, 0.25), 3);
    view.x = pos.x - world.x * newScale;
    view.y = pos.y - world.y * newScale;
    view.scale = newScale;
  }, { passive: false });

  function panTo(n) {
    view.x = cssWidth / 2 - n.x * view.scale;
    view.y = cssHeight / 2 - n.y * view.scale;
  }

  async function selectNode(id) {
    selectedId = id;
    const n = nodes.find((x) => x.id === id);
    if (n) panTo(n);
    try {
      const data = await api(`/api/notes/${id}`);
      renderPanel(data.note);
    } catch (err) {
      toast('Could not load note: ' + err.message, 'error');
    }
  }

  function renderPanel(note) {
    const mediaHtml = renderMedia(note);
    const linkItems = (note.links || [])
      .map((lid) => notesById[lid])
      .filter(Boolean)
      .map((l) => `<a class="panel-link-item" data-id="${l.id}" href="#">${escapeHtml(l.title)}</a>`)
      .join('');
    sidePanel.innerHTML = `
      <div class="panel-header">
        <h3>${escapeHtml(note.title)}</h3>
        <button class="close-btn" id="panel-close">×</button>
      </div>
      <div class="panel-meta">
        <span class="type-badge type-${note.type}">${TYPE_LABELS[note.type] || note.type}</span>
        &nbsp;·&nbsp; ${fmtDate(note.created)} &nbsp;·&nbsp; via ${escapeHtml(note.source || '')}
      </div>
      <div class="panel-tags">${(note.tags || []).map((t) => `<span class="chip">${escapeHtml(t)}</span>`).join('')}</div>
      <div class="panel-media">${mediaHtml}</div>
      <div class="panel-body">${escapeHtml(note.body || '')}</div>
      ${linkItems ? `<div class="panel-links"><h4>Linked notes</h4>${linkItems}</div>` : ''}
    `;
    sidePanel.classList.add('open');
    sidePanel.querySelector('#panel-close').onclick = () => {
      sidePanel.classList.remove('open');
      selectedId = null;
    };
    sidePanel.querySelectorAll('.panel-link-item').forEach((el) => {
      el.onclick = (e) => { e.preventDefault(); selectNode(el.dataset.id); };
    });
  }

  function renderMedia(note) {
    if (!note.media) return '';
    const src = '/vault/' + note.media;
    if (note.type === 'image' || note.type === 'drawing') return `<img src="${src}" alt="" />`;
    if (note.type === 'audio') return `<audio controls src="${src}"></audio>`;
    if (note.type === 'video') return `<video controls src="${src}"></video>`;
    if (note.type === 'file') {
      const label = note.filename || 'original file';
      return `<a class="download-link" href="${src}" download="${escapeHtml(note.filename || '')}">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>
        Download ${escapeHtml(label)}
      </a>`;
    }
    return '';
  }

  function renderList() {
    const filtered = nodes
      .filter(matchesQuery)
      .map((n) => notesById[n.id])
      .filter(Boolean)
      .sort((a, b) => new Date(b.created) - new Date(a.created));
    if (!filtered.length) {
      listView.innerHTML = `<p style="color:var(--text-faint)">Nothing matches.</p>`;
      return;
    }
    listView.innerHTML = filtered.map((n) => `
      <div class="note-card" data-id="${n.id}">
        <div class="note-card-top">
          <h4>${escapeHtml(n.title)}</h4>
          <span class="type-badge type-${n.type}">${TYPE_LABELS[n.type] || n.type}</span>
        </div>
        <p>${escapeHtml((n.body || '').slice(0, 140))}</p>
        <div class="panel-tags">${(n.tags || []).map((t) => `<span class="chip">${escapeHtml(t)}</span>`).join('')}</div>
      </div>
    `).join('');
    listView.querySelectorAll('.note-card').forEach((el) => {
      el.onclick = () => {
        setMode('graph');
        selectNode(el.dataset.id);
      };
    });
  }

  function setMode(next) {
    mode = next;
    btnGraphView.classList.toggle('active', mode === 'graph');
    btnListView.classList.toggle('active', mode === 'list');
    document.getElementById('graph-canvas').style.display = mode === 'graph' ? 'block' : 'none';
    document.querySelector('.graph-toolbar + #legend') && null;
    legend.style.display = mode === 'graph' ? 'flex' : 'none';
    listView.classList.toggle('open', mode === 'list');
  }
  btnGraphView.onclick = () => setMode('graph');
  btnListView.onclick = () => setMode('list');

  searchInput.addEventListener('input', () => {
    query = searchInput.value.trim().toLowerCase();
    renderList();
  });

  async function loadData() {
    try {
      const [graphData, notesData] = await Promise.all([api('/api/graph'), api('/api/notes')]);
      notesById = {};
      notesData.notes.forEach((n) => { notesById[n.id] = n; });

      const prevById = {};
      nodes.forEach((n) => { prevById[n.id] = n; });

      const freshIds = new Set();
      nodes = graphData.nodes.map((n) => {
        const prev = prevById[n.id];
        if (prev) return { ...prev, ...n };
        freshIds.add(n.id);
        return { ...n };
      });
      edges = graphData.edges;

      if (freshIds.size) settled = false;
      layoutInit(freshIds);

      emptyState.style.display = nodes.length ? 'none' : 'flex';
      renderList();

      if (selectedId && !notesById[selectedId]) {
        sidePanel.classList.remove('open');
        selectedId = null;
      }
    } catch (err) {
      toast('Could not reach imbuto server: ' + err.message, 'error');
    }
  }

  loadData();
  setInterval(loadData, 4000);
})();
