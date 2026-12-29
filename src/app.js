const TOPIC_META = {
  '产品思考': { short: '产品', shape: 'circle', color: '#E2362B', ink: '#FFFFFF', pos: { x: 205, y: 120 } },
  '内容与商业': { short: '商业', shape: 'square', color: '#1D4ED8', ink: '#FFFFFF', pos: { x: 445, y: 95 } },
  '科技与 AI': { short: '科技', shape: 'triangle', color: '#F5C400', ink: '#121212', pos: { x: 675, y: 145 } },
  '文化与考据': { short: '文化', shape: 'diamond', color: '#121212', ink: '#F5C400', pos: { x: 640, y: 325 } },
  '读书笔记': { short: '读书', shape: 'circle', color: '#1D4ED8', ink: '#FFFFFF', pos: { x: 375, y: 345 } },
  '生活随笔': { short: '生活', shape: 'square', color: '#E2362B', ink: '#FFFFFF', pos: { x: 165, y: 295 } },
};

const TONES = ['tone-red', 'tone-blue', 'tone-yellow', 'tone-black'];

const state = {
  data: null,
  seriesList: [],
  activeSeries: null,
  activePost: null,
  selectedFilter: '全部',
  nodes: [],
  edges: [],
  dragIdx: -1,
  mouse: { x: 430, y: 220, active: false },
  searchMatches: [],
  searchIndex: 0,
};

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/* =========================================================
   1. 全屏包豪斯几何粒子背景 + 点击几何爆裂
   ========================================================= */
function initBauhausBg() {
  const canvas = document.getElementById('bauhaus-bg');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let w = 0;
  let h = 0;
  const colors = ['#E2362B', '#1D4ED8', '#F5C400', '#121212'];
  const shapes = ['circle', 'square', 'triangle'];
  const items = [];
  const bursts = [];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  for (let i = 0; i < 24; i++) {
    items.push({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.4,
      size: 6 + Math.random() * 10,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.015,
      color: colors[i % colors.length],
      shape: shapes[i % shapes.length],
    });
  }

  window.addEventListener('click', (e) => {
    for (let i = 0; i < 10; i++) {
      const ang = (Math.PI * 2 * i) / 10 + Math.random() * 0.3;
      const spd = 2.6 + Math.random() * 3.8;
      bursts.push({
        x: e.clientX,
        y: e.clientY,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 6 + Math.random() * 7,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 0.2,
        alpha: 0.95,
        color: colors[i % colors.length],
        shape: shapes[i % shapes.length],
      });
    }
  });

  function drawShape(x, y, size, rot, shape, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.strokeStyle = '#121212';
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    if (shape === 'circle') {
      ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
    } else if (shape === 'square') {
      ctx.rect(-size / 2, -size / 2, size, size);
    } else {
      ctx.moveTo(0, -size * 0.6);
      ctx.lineTo(size * 0.58, size * 0.48);
      ctx.lineTo(-size * 0.58, size * 0.48);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function loop() {
    ctx.clearRect(0, 0, w, h);
    for (const p of items) {
      p.x = (p.x + p.vx + w) % w;
      p.y = (p.y + p.vy + h) % h;
      p.rot += p.vrot;
      drawShape(p.x, p.y, p.size, p.rot, p.shape, p.color, 0.22);
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.x += b.vx;
      b.y += b.vy;
      b.vx *= 0.94;
      b.vy *= 0.94;
      b.rot += b.vrot;
      b.alpha *= 0.92;
      drawShape(b.x, b.y, b.size, b.rot, b.shape, b.color, b.alpha);
      if (b.alpha < 0.04) bursts.splice(i, 1);
    }
    requestAnimationFrame(loop);
  }
  loop();
}

/* =========================================================
   2. HERO 右侧实时互动包豪斯几何构成艺术装置
   ========================================================= */
function initHeroBauhausArt() {
  const canvas = document.getElementById('hero-art-canvas');
  const box = document.getElementById('hero-art-box');
  if (!canvas || !box) return;
  const ctx = canvas.getContext('2d');
  let w = 0;
  let h = 0;
  const pointer = { x: 260, y: 160, active: false };

  const blocks = [
    { rx: 0.26, ry: 0.34, r: 74, type: 'circle', color: '#E2362B', depth: 1.2 },
    { rx: 0.68, ry: 0.28, r: 92, type: 'square', color: '#1D4ED8', depth: 0.85 },
    { rx: 0.5, ry: 0.56, r: 88, type: 'triangle', color: '#F5C400', depth: 1.45 },
    { rx: 0.22, ry: 0.68, r: 44, type: 'ring', color: '#121212', depth: 1.1 },
    { rx: 0.78, ry: 0.64, r: 34, type: 'circle', color: '#121212', depth: 1.6 },
  ];

  function resize() {
    const rect = box.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = rect.width;
    h = rect.height;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  box.addEventListener('mousemove', (e) => {
    const rect = box.getBoundingClientRect();
    pointer.x = e.clientX - rect.left;
    pointer.y = e.clientY - rect.top;
    pointer.active = true;
  });
  box.addEventListener('mouseleave', () => {
    pointer.active = false;
  });

  let t = 0;
  function render() {
    t += 0.016;
    ctx.clearRect(0, 0, w, h);

    // 精密包豪斯背景辅助线
    ctx.strokeStyle = 'rgba(18, 18, 18, 0.14)';
    ctx.lineWidth = 1.5;
    for (let x = 40; x < w; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 40; y < h; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // 主对角构图黑线
    ctx.strokeStyle = '#121212';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.12, h * 0.82);
    ctx.lineTo(w * 0.88, h * 0.14);
    ctx.stroke();

    const offsetX = pointer.active ? (pointer.x / w - 0.5) * 34 : Math.sin(t) * 10;
    const offsetY = pointer.active ? (pointer.y / h - 0.5) * 28 : Math.cos(t * 0.8) * 10;

    blocks.forEach((b, i) => {
      const cx = b.rx * w + offsetX * b.depth + Math.sin(t + i) * 5;
      const cy = b.ry * h + offsetY * b.depth + Math.cos(t + i * 1.3) * 5;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#121212';

      if (b.type === 'circle') {
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(0, 0, b.r * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (b.type === 'ring') {
        ctx.beginPath();
        ctx.arc(0, 0, b.r * 0.65, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, b.r * 0.3, 0, Math.PI * 2);
        ctx.fillStyle = '#F5C400';
        ctx.fill();
        ctx.stroke();
      } else if (b.type === 'square') {
        ctx.rotate(Math.sin(t * 0.6) * 0.08 + (pointer.active ? offsetX * 0.004 : 0));
        ctx.fillStyle = b.color;
        ctx.fillRect(-b.r / 2, -b.r / 2, b.r, b.r);
        ctx.strokeRect(-b.r / 2, -b.r / 2, b.r, b.r);
      } else if (b.type === 'triangle') {
        ctx.rotate(-Math.cos(t * 0.5) * 0.06);
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.moveTo(0, -b.r * 0.62);
        ctx.lineTo(b.r * 0.62, b.r * 0.5);
        ctx.lineTo(-b.r * 0.62, b.r * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    });

    requestAnimationFrame(render);
  }
  render();
}

/* =========================================================
   3. 可拖拽包豪斯几何思维图谱（圆 / 方 / 三角 / 菱形）
   ========================================================= */
function buildGraphNodes() {
  const nodes = [
    {
      id: 'core',
      series: null,
      bx: 430,
      by: 220,
      x: 430,
      y: 220,
      vx: 0,
      vy: 0,
      r: 36,
      short: '思考',
      label: '',
      shape: 'square',
      color: '#121212',
      ink: '#F5C400',
      isCore: true,
    },
  ];
  const edges = [];

  state.seriesList.forEach((s, idx) => {
    const pos = s.pos || {
      x: 430 + Math.cos((idx / state.seriesList.length) * Math.PI * 2) * 230,
      y: 220 + Math.sin((idx / state.seriesList.length) * Math.PI * 2) * 130,
    };
    const id = `node-${idx}`;
    nodes.push({
      id,
      series: s.name,
      bx: pos.x,
      by: pos.y,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      r: 30 + Math.min(8, s.posts.length * 2),
      short: s.short,
      label: s.name,
      shape: s.shape || 'circle',
      color: s.color || '#1D4ED8',
      ink: s.ink || '#FFFFFF',
    });
    edges.push(['core', id]);
  });

  for (let i = 1; i < nodes.length; i++) {
    const next = i + 1 < nodes.length ? i + 1 : 1;
    edges.push([nodes[i].id, nodes[next].id]);
  }

  state.nodes = nodes;
  state.edges = edges;
}

function renderGraphSVG() {
  const edgesEl = document.getElementById('graph-edges');
  const nodesEl = document.getElementById('graph-nodes');
  if (!edgesEl || !nodesEl) return;

  edgesEl.innerHTML = '';
  nodesEl.innerHTML = '';

  state.edges.forEach(([aId, bId]) => {
    const a = state.nodes.find((n) => n.id === aId);
    const b = state.nodes.find((n) => n.id === bId);
    const active = a.series === state.activeSeries || b.series === state.activeSeries;

    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', String(a.x));
    line.setAttribute('y1', String(a.y));
    line.setAttribute('x2', String(b.x));
    line.setAttribute('y2', String(b.y));
    line.setAttribute('stroke', active ? '#E2362B' : '#121212');
    line.setAttribute('stroke-width', active ? '3' : '1.4');
    line.setAttribute('opacity', active ? '1' : '0.3');
    if (active) line.setAttribute('class', 'edge-flow');
    edgesEl.appendChild(line);
  });

  state.nodes.forEach((node, idx) => {
    const isActive = node.series === state.activeSeries;
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('transform', `translate(${node.x}, ${node.y})`);
    g.style.cursor = state.dragIdx === idx ? 'grabbing' : 'grab';

    g.addEventListener('mousedown', (e) => {
      e.stopPropagation();
      state.dragIdx = idx;
      if (node.series) selectSeries(node.series);
    });
    g.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      if (node.series) selectSeries(node.series);
      openReader(state.activePost);
    });

    const fill = isActive || node.isCore ? node.color : '#FFFFFF';
    const textFill = isActive || node.isCore ? node.ink : '#121212';
    const r = node.r;

    // 硬边阴影几何底层
    const makeGeo = (offset, fillColor, strokeColor) => {
      let el;
      if (node.shape === 'circle') {
        el = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        el.setAttribute('cx', String(offset));
        el.setAttribute('cy', String(offset));
        el.setAttribute('r', String(r));
      } else if (node.shape === 'square') {
        el = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        el.setAttribute('x', String(-r + offset));
        el.setAttribute('y', String(-r + offset));
        el.setAttribute('width', String(r * 2));
        el.setAttribute('height', String(r * 2));
      } else if (node.shape === 'diamond') {
        el = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
        const d = r * 1.18;
        el.setAttribute('points', `${offset},${-d + offset} ${d + offset},${offset} ${offset},${d + offset} ${-d + offset},${offset}`);
      } else {
        el = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
        el.setAttribute('points', `${offset},${-r * 1.15 + offset} ${r * 1.12 + offset},${r * 0.92 + offset} ${-r * 1.12 + offset},${r * 0.92 + offset}`);
      }
      el.setAttribute('fill', fillColor);
      if (strokeColor) {
        el.setAttribute('stroke', strokeColor);
        el.setAttribute('stroke-width', isActive ? '3' : '2.2');
      }
      return el;
    };

    g.appendChild(makeGeo(isActive ? 6 : 4, '#121212', null));
    g.appendChild(makeGeo(0, fill, '#121212'));

    const inner = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    inner.setAttribute('y', node.shape === 'triangle' ? '12' : '5');
    inner.setAttribute('text-anchor', 'middle');
    inner.setAttribute('fill', textFill);
    inner.setAttribute('font-family', '"Noto Sans SC", sans-serif');
    inner.setAttribute('font-size', '14');
    inner.setAttribute('font-weight', '900');
    inner.textContent = node.short;
    g.appendChild(inner);

    if (!node.isCore) {
      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('y', String(r + 24));
      label.setAttribute('text-anchor', 'middle');
      label.setAttribute('fill', '#121212');
      label.setAttribute('font-family', '"Noto Sans SC", sans-serif');
      label.setAttribute('font-size', isActive ? '14' : '13');
      label.setAttribute('font-weight', '900');
      label.textContent = node.label;
      g.appendChild(label);
    }

    nodesEl.appendChild(g);
  });
}

function startGraphLoop() {
  const wrap = document.getElementById('graph-stage');
  const cxEl = document.getElementById('crosshair-x');
  const cyEl = document.getElementById('crosshair-y');

  wrap.addEventListener('mousemove', (e) => {
    const rect = wrap.getBoundingClientRect();
    const rx = e.clientX - rect.left;
    const ry = e.clientY - rect.top;
    state.mouse.x = (rx / rect.width) * 860;
    state.mouse.y = (ry / rect.height) * 440;
    state.mouse.active = true;
    cxEl.style.left = `${rx}px`;
    cyEl.style.top = `${ry}px`;
    cxEl.style.opacity = '1';
    cyEl.style.opacity = '1';
  });

  wrap.addEventListener('mouseleave', () => {
    state.mouse.active = false;
    state.dragIdx = -1;
    cxEl.style.opacity = '0';
    cyEl.style.opacity = '0';
  });

  window.addEventListener('mouseup', () => {
    state.dragIdx = -1;
  });

  document.getElementById('reset-graph-btn').addEventListener('click', () => {
    state.nodes.forEach((n) => {
      n.x = n.bx;
      n.y = n.by;
      n.vx = 0;
      n.vy = 0;
    });
  });

  let t = 0;
  function tick() {
    t += 0.02;
    state.nodes.forEach((n, idx) => {
      if (state.dragIdx === idx && state.mouse.active) {
        n.x += (Math.min(810, Math.max(50, state.mouse.x)) - n.x) * 0.35;
        n.y += (Math.min(390, Math.max(50, state.mouse.y)) - n.y) * 0.35;
        n.vx = 0;
        n.vy = 0;
      } else {
        let tx = n.bx + Math.sin(t + idx * 1.2) * 4.5;
        let ty = n.by + Math.cos(t * 0.9 + idx * 1.4) * 4.5;
        if (state.mouse.active && state.dragIdx === -1) {
          const dx = state.mouse.x - n.x;
          const dy = state.mouse.y - n.y;
          const d = Math.hypot(dx, dy);
          if (d < 185 && d > 1) {
            const pull = (1 - d / 185) * 18;
            tx += (dx / d) * pull;
            ty += (dy / d) * pull;
          }
        }
        n.vx = (n.vx + (tx - n.x) * 0.08) * 0.82;
        n.vy = (n.vy + (ty - n.y) * 0.08) * 0.82;
        n.x += n.vx;
        n.y += n.vy;
      }
    });
    renderGraphSVG();
    requestAnimationFrame(tick);
  }
  tick();
}

/* =========================================================
   4. 焦点联动卡片 & 蒙德里安文章网格
   ========================================================= */
function renderTopicQuickBar() {
  const bar = document.getElementById('topic-quick-bar');
  bar.innerHTML = state.seriesList
    .map(
      (s) => `<button type="button" class="quick-pill ${s.name === state.activeSeries ? 'active' : ''}" data-series="${escapeHtml(s.name)}">${escapeHtml(s.name)}</button>`
    )
    .join('');

  bar.querySelectorAll('.quick-pill').forEach((btn) => {
    btn.addEventListener('click', () => selectSeries(btn.dataset.series));
  });
}

function renderInspector(post) {
  if (!post) return;
  state.activePost = post;
  const inspector = document.getElementById('stage-inspector');
  inspector.classList.remove('swap');
  void inspector.offsetWidth;
  inspector.classList.add('swap');

  const meta = TOPIC_META[state.activeSeries];
  const stripe = document.getElementById('insp-stripe');
  stripe.style.background = meta?.color || '#1D4ED8';
  stripe.style.color = meta?.ink || '#FFFFFF';

  document.getElementById('insp-series').textContent = state.activeSeries || post.tags[0] || '随笔';
  document.getElementById('insp-year').textContent = post.date;
  document.getElementById('insp-title').textContent = post.title;
  document.getElementById('insp-summary').textContent = post.summary;

  const coverWrap = document.getElementById('insp-cover-wrap');
  const coverImg = document.getElementById('insp-cover');
  if (post.cover) {
    coverImg.src = post.cover;
    coverImg.alt = post.title;
    coverWrap.hidden = false;
    coverImg.onerror = () => (coverWrap.hidden = true);
  } else {
    coverWrap.hidden = true;
  }

  const series = state.seriesList.find((s) => s.name === state.activeSeries);
  const peersEl = document.getElementById('insp-peers');
  const peers = series ? series.posts.slice(0, 5) : [];
  peersEl.innerHTML =
    peers.length > 1
      ? peers
          .map(
            (p) => `<button type="button" class="peer-btn ${p.slug === post.slug ? 'active' : ''}" data-slug="${escapeHtml(p.slug)}">${escapeHtml(p.title.length > 12 ? `${p.title.slice(0, 12)}…` : p.title)}</button>`
          )
          .join('')
      : '';

  peersEl.querySelectorAll('.peer-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.data.posts.find((x) => x.slug === btn.dataset.slug);
      if (target) renderInspector(target);
    });
  });
}

function selectSeries(name) {
  const series = state.seriesList.find((s) => s.name === name);
  if (!series) return;
  state.activeSeries = name;
  renderTopicQuickBar();
  renderInspector(series.posts[0]);
}

function renderFilterStrip() {
  const strip = document.getElementById('filter-strip');
  const names = ['全部', ...state.seriesList.map((s) => s.name)];
  strip.innerHTML = names
    .map(
      (name) => `<button type="button" class="filter-btn ${name === state.selectedFilter ? 'active' : ''}" data-filter="${escapeHtml(name)}">${escapeHtml(name)}</button>`
    )
    .join('');

  strip.querySelectorAll('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedFilter = btn.dataset.filter;
      strip.querySelectorAll('.filter-btn').forEach((b) => b.classList.toggle('active', b === btn));
      renderMondrianGrid();
    });
  });
}

function renderMondrianGrid() {
  const grid = document.getElementById('mondrian-grid');
  const posts = state.data.posts
    .filter((p) => state.selectedFilter === '全部' || p.tags.includes(state.selectedFilter))
    .slice(0, 4);

  grid.innerHTML = posts
    .map((p, idx) => {
      const tone = TONES[idx % TONES.length];
      let spanClass = '';
      if (state.selectedFilter === '全部') {
        if (idx === 0) spanClass = 'span-8';
        else if (idx === 1) spanClass = 'span-4';
      }
      return `
        <article class="m-card ${tone} ${spanClass}" data-slug="${escapeHtml(p.slug)}" style="animation-delay:${idx * 45}ms">
          <div class="m-card-bar"></div>
          <div class="m-card-body">
            <div class="m-card-top">
              <span class="m-year">${escapeHtml(p.date)}</span>
              <span class="m-geo-mark" aria-hidden="true"></span>
            </div>
            <h3 class="m-title">${escapeHtml(p.title)}</h3>
            <p class="m-summary">${escapeHtml(p.summary)}</p>
            ${
              p.cover
                ? `<div class="m-cover"><img src="${escapeHtml(p.cover)}" alt="${escapeHtml(p.title)}" loading="lazy" /></div>`
                : ''
            }
          </div>
          <div class="m-card-foot">
            <div class="m-tags">
              ${p.tags.map((t) => `<span class="m-tag">${escapeHtml(t)}</span>`).join('')}
            </div>
            <span class="m-go" aria-hidden="true">→</span>
          </div>
        </article>
      `;
    })
    .join('');

  grid.querySelectorAll('.m-card').forEach((card) => {
    card.addEventListener('click', () => {
      const target = state.data.posts.find((p) => p.slug === card.dataset.slug);
      if (target) openReader(target);
    });
    const img = card.querySelector('.m-cover img');
    if (img) img.addEventListener('error', () => img.closest('.m-cover')?.remove());
  });
}

/* =========================================================
   5. 时间轴 & 待写灵感 & 跑马灯
   ========================================================= */
function renderArchiveSection() {
  const board = document.getElementById('timeline-board');
  const byYear = new Map();
  for (const p of state.data.posts) {
    if (!byYear.has(p.year)) byYear.set(p.year, []);
    byYear.get(p.year).push(p);
  }

  board.innerHTML = Array.from(byYear.entries())
    .map(
      ([year, list]) => `
      <div class="tl-group">
        <div class="tl-year-bar">${escapeHtml(year)}</div>
        ${list
          .map(
            (p) => `
            <button type="button" class="tl-row" data-slug="${escapeHtml(p.slug)}">
              <span class="tl-row-title">${escapeHtml(p.title)}</span>
              <span class="tl-row-tag">${escapeHtml(p.tags[0] || '')}</span>
            </button>
          `
          )
          .join('')}
      </div>
    `
    )
    .join('');

  board.querySelectorAll('.tl-row').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.data.posts.find((p) => p.slug === btn.dataset.slug);
      if (target) openReader(target);
    });
  });
}

function renderMarquee() {
  const track = document.getElementById('marquee-track');
  const chunk = state.data.posts
    .map((p) => `<span class="marquee-item">${escapeHtml(p.title)}</span><i class="marquee-geo"></i>`)
    .join('');
  track.innerHTML = chunk + chunk;
}

/* =========================================================
   6. 侧滑阅读器 + 搜索 + 全局事件
   ========================================================= */
const readerModal = document.getElementById('reader-modal');
const readerScroll = document.getElementById('reader-scroll-body');
const progressBar = document.getElementById('reading-progress-bar');

function syncBodyScrollLock() {
  const lightboxEl = document.getElementById('lightbox');
  const locked =
    !readerModal.hidden ||
    !searchModal.hidden ||
    (lightboxEl && !lightboxEl.hidden);
  document.documentElement.style.overflow = locked ? 'hidden' : '';
  document.body.style.overflow = locked ? 'hidden' : '';
}

function openReader(post) {
  if (!post) return;
  state.activePost = post;
  window.location.hash = `#/post/${encodeURIComponent(post.slug)}`;

  document.getElementById('modal-essay-meta').textContent = post.date;
  document.getElementById('modal-essay-title').textContent = post.title;
  document.getElementById('modal-essay-tags').innerHTML = post.tags
    .map((t) => `<span class="reader-tag">${escapeHtml(t)}</span>`)
    .join('');

  const contentEl = document.getElementById('modal-essay-content');
  contentEl.innerHTML = post.html;

  // Render Mermaid diagrams if present
  const mermaidNodes = contentEl.querySelectorAll('.mermaid');
  if (mermaidNodes.length > 0) {
    import('https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs')
      .then(({ default: mermaid }) => {
        mermaid.initialize({ startOnLoad: false, theme: 'base' });
        return mermaid.run({ nodes: Array.from(mermaidNodes) });
      })
      .catch(() => {});
  }

  const bodyGrid = document.getElementById('reader-body-grid');
  const tocCol = document.getElementById('reader-toc-col');
  const tocList = document.getElementById('reader-toc-list');
  if (post.toc && post.toc.length >= 2) {
    bodyGrid.classList.add('with-toc');
    tocCol.hidden = false;
    tocList.innerHTML = post.toc
      .map(
        (item) => `<li><button type="button" class="reader-toc-btn" data-target="${item.id}" style="padding-left:${(item.level - 2) * 10}px">${escapeHtml(item.text)}</button></li>`
      )
      .join('');
    tocList.querySelectorAll('.reader-toc-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        contentEl.querySelector(`#${btn.dataset.target}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  } else {
    bodyGrid.classList.remove('with-toc');
    tocCol.hidden = true;
  }

  contentEl.querySelectorAll('img[data-lightbox="true"]').forEach((img) => {
    img.addEventListener('click', () => {
      document.getElementById('lightbox-img').src = img.src;
      document.getElementById('lightbox-caption').textContent =
        img.closest('figure')?.querySelector('figcaption')?.textContent || img.alt || '';
      document.getElementById('lightbox').hidden = false;
    });
  });

  const idx = state.data.posts.findIndex((p) => p.slug === post.slug);
  const prev = idx > 0 ? state.data.posts[idx - 1] : null;
  const next = idx < state.data.posts.length - 1 ? state.data.posts[idx + 1] : null;
  const navEl = document.getElementById('reader-nav');
  navEl.innerHTML = `
    ${prev ? `<button type="button" class="reader-nav-btn prev" data-slug="${escapeHtml(prev.slug)}"><span class="nav-dir">← 上一篇</span><span>${escapeHtml(prev.title)}</span></button>` : '<div></div>'}
    ${next ? `<button type="button" class="reader-nav-btn next" data-slug="${escapeHtml(next.slug)}"><span class="nav-dir">下一篇 →</span><span>${escapeHtml(next.title)}</span></button>` : '<div></div>'}
  `;
  navEl.querySelectorAll('.reader-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.data.posts.find((p) => p.slug === btn.dataset.slug);
      if (target) openReader(target);
    });
  });

  readerModal.hidden = false;
  syncBodyScrollLock();
  readerScroll.scrollTop = 0;
  progressBar.style.transform = 'scaleX(0.05)';
}

function closeReader() {
  readerModal.hidden = true;
  syncBodyScrollLock();
  if (window.location.hash.startsWith('#/post/')) history.replaceState(null, '', '#top');
}

const searchModal = document.getElementById('search-modal');
const searchInput = document.getElementById('search-input');
const searchResults = document.getElementById('search-results');

function openSearch() {
  searchModal.hidden = false;
  syncBodyScrollLock();
  searchInput.value = '';
  renderSearch('');
  requestAnimationFrame(() => searchInput.focus());
}

function closeSearch() {
  searchModal.hidden = true;
  syncBodyScrollLock();
}

function highlight(text, q) {
  if (!q) return escapeHtml(text);
  return escapeHtml(text).replace(new RegExp(`(${escapeRegExp(q)})`, 'gi'), '<mark>$1</mark>');
}

function renderSearch(query) {
  const q = query.trim();
  const ql = q.toLowerCase();
  const posts = state.data?.posts || [];
  const matches = ql
    ? posts.filter(
        (p) =>
          p.title.toLowerCase().includes(ql) ||
          p.tags.some((t) => t.toLowerCase().includes(ql)) ||
          p.searchText.toLowerCase().includes(ql)
      )
    : posts.slice(0, 6);

  state.searchMatches = matches;
  state.searchIndex = 0;

  if (!matches.length) {
    searchResults.innerHTML = `<div style="padding:28px;text-align:center;color:var(--ink-muted);font-weight:700;">未找到相关文章</div>`;
    return;
  }

  searchResults.innerHTML = matches
    .map(
      (p, i) => `
      <button type="button" class="search-item ${i === 0 ? 'selected' : ''}" data-idx="${i}">
        <span class="search-item-title">${q ? highlight(p.title, q) : escapeHtml(p.title)}</span>
        <span class="search-item-year">${escapeHtml(p.date)}</span>
      </button>
    `
    )
    .join('');

  searchResults.querySelectorAll('.search-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.searchMatches[Number(btn.dataset.idx)];
      closeSearch();
      if (target) openReader(target);
    });
  });
}

function bindEvents() {
  document.getElementById('hero-read-btn').addEventListener('click', () => openReader(state.activePost));
  document.getElementById('insp-read-btn').addEventListener('click', () => openReader(state.activePost));
  document.getElementById('close-reader-btn').addEventListener('click', closeReader);
  readerModal.addEventListener('click', (e) => {
    if (e.target === readerModal) closeReader();
  });

  readerScroll.addEventListener('scroll', () => {
    const max = readerScroll.scrollHeight - readerScroll.clientHeight;
    progressBar.style.transform = `scaleX(${max > 0 ? Math.min(1, Math.max(0.05, readerScroll.scrollTop / max)) : 1})`;
  });

  document.getElementById('font-size-btn').addEventListener('click', (e) => {
    const isLarge = document.documentElement.getAttribute('data-font-size') === 'large';
    document.documentElement.setAttribute('data-font-size', isLarge ? 'normal' : 'large');
    e.currentTarget.textContent = isLarge ? '放大字号' : '标准字号';
  });

  document.getElementById('open-search-btn').addEventListener('click', openSearch);
  document.getElementById('search-close-btn').addEventListener('click', closeSearch);
  searchModal.addEventListener('click', (e) => {
    if (e.target === searchModal) closeSearch();
  });
  searchInput.addEventListener('input', (e) => renderSearch(e.target.value));
  searchInput.addEventListener('keydown', (e) => {
    const items = searchResults.querySelectorAll('.search-item');
    if (e.key === 'ArrowDown' && items.length) {
      e.preventDefault();
      state.searchIndex = (state.searchIndex + 1) % items.length;
      items.forEach((el, i) => el.classList.toggle('selected', i === state.searchIndex));
    } else if (e.key === 'ArrowUp' && items.length) {
      e.preventDefault();
      state.searchIndex = (state.searchIndex - 1 + items.length) % items.length;
      items.forEach((el, i) => el.classList.toggle('selected', i === state.searchIndex));
    } else if (e.key === 'Enter' && state.searchMatches[state.searchIndex]) {
      e.preventDefault();
      const target = state.searchMatches[state.searchIndex];
      closeSearch();
      openReader(target);
    }
  });

  const lightbox = document.getElementById('lightbox');
  document.getElementById('lightbox-close').addEventListener('click', () => (lightbox.hidden = true));
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) lightbox.hidden = true;
  });

  document.getElementById('footer-top-btn').addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (searchModal.hidden) openSearch();
      else closeSearch();
    } else if (e.key === 'Escape') {
      if (!lightbox.hidden) lightbox.hidden = true;
      else if (!searchModal.hidden) closeSearch();
      else if (!readerModal.hidden) closeReader();
    }
  });

  const pageProgress = document.getElementById('page-progress');
  const sections = ['stage-section', 'grid-section', 'archive-section'];
  window.addEventListener(
    'scroll',
    () => {
      const top = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      pageProgress.style.width = `${max > 0 ? Math.min(100, (top / max) * 100) : 0}%`;

      let activeSec = sections[0];
      for (const id of sections) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 240) activeSec = id;
      }
      document.querySelectorAll('.bh-nav-link').forEach((a) => {
        a.classList.toggle('active', a.dataset.section === activeSec);
      });
    },
    { passive: true }
  );
}

async function init() {
  bindEvents();
  initBauhausBg();
  initHeroBauhausArt();

  const res = await fetch('./data/blog.json');
  state.data = await res.json();

  const { site, posts } = state.data;
  document.getElementById('site-brand').textContent = site.title;

  const seriesOrder = Object.keys(TOPIC_META);
  const seriesMap = new Map();
  for (const p of posts) {
    const primaryTag = p.tags[0] || '生活随笔';
    if (!seriesMap.has(primaryTag)) seriesMap.set(primaryTag, []);
    seriesMap.get(primaryTag).push(p);
  }
  const extra = [...seriesMap.keys()].filter((k) => !seriesOrder.includes(k));
  const ordered = [...seriesOrder.filter((k) => seriesMap.has(k)), ...extra];

  state.seriesList = ordered.map((name, idx) => {
    const meta = TOPIC_META[name] || {
      short: name.slice(0, 2),
      shape: ['circle', 'square', 'triangle'][idx % 3],
      color: ['#E2362B', '#1D4ED8', '#F5C400'][idx % 3],
      ink: '#FFFFFF',
    };
    return { name, ...meta, posts: seriesMap.get(name) };
  });

  state.activeSeries = state.seriesList[0]?.name || null;

  buildGraphNodes();
  renderTopicQuickBar();
  renderInspector(state.seriesList[0]?.posts[0]);
  renderFilterStrip();
  renderMondrianGrid();
  renderArchiveSection();
  renderMarquee();
  startGraphLoop();

  if (window.location.hash.startsWith('#/post/')) {
    const slug = decodeURIComponent(window.location.hash.slice(7));
    const found = posts.find((p) => p.slug === slug);
    if (found) openReader(found);
  }
}

init();
