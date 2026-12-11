import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
} from 'd3-force';

const FOLDER_META = {
  '': { label: 'Racine', color: '#a393ff', anchor: { x: 0.5, y: 0.5 } },
  '01-Architecture': { label: 'Architecture', color: '#eea15e', anchor: { x: 0.25, y: 0.3 } },
  '02-Playbook': { label: 'Playbook', color: '#62c39b', anchor: { x: 0.74, y: 0.27 } },
  '03-Equipe-et-depot': { label: 'Équipe & dépôt', color: '#68afe8', anchor: { x: 0.75, y: 0.73 } },
  '04-Rapport-audit': { label: 'Rapport d’audit', color: '#e8c45f', anchor: { x: 0.25, y: 0.73 } },
  '99-Annexes': { label: 'Annexes', color: '#df82a2', anchor: { x: 0.5, y: 0.15 } },
};

function normalize(value = '') {
  return String(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function truncate(value, length) {
  return value.length > length ? `${value.slice(0, length - 1)}…` : value;
}

export function createGraph({ canvas, wrap, nodes, resolveLink, onOpen }) {
  const context = canvas.getContext('2d');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const folderMeta = FOLDER_META;
  const byId = new Map(nodes.map((note) => [note.id, note]));
  const byNormalized = new Map();

  for (const note of nodes) {
    byNormalized.set(normalize(note.id), note.id);
    byNormalized.set(normalize(note.name), note.id);
    byNormalized.set(normalize(note.path), note.id);
  }

  const graphNodes = nodes.map((note, index) => ({
    ...note,
    graphId: note.id,
    degree: 0,
    radius: 5,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    _index: index,
  }));
  const graphById = new Map(graphNodes.map((node) => [node.id, node]));

  function resolve(target) {
    const id = resolveLink ? resolveLink(target) : null;
    if (id && graphById.has(id)) return id;
    const direct = byNormalized.get(normalize(target));
    return direct && graphById.has(direct) ? direct : null;
  }

  const rawLinks = [];
  const seenLinks = new Set();
  for (const note of graphNodes) {
    for (const target of note.links || []) {
      const sourceId = note.id;
      const targetId = resolve(target);
      if (!targetId || targetId === sourceId) continue;
      const key = `${sourceId}->${targetId}`;
      if (seenLinks.has(key)) continue;
      seenLinks.add(key);
      rawLinks.push({ source: sourceId, target: targetId });
      graphById.get(sourceId).degree += 1;
      graphById.get(targetId).degree += 1;
    }
  }

  for (const node of graphNodes) {
    node.radius = 4.2 + Math.min(5.2, Math.sqrt(node.degree + 1) * 1.35);
  }

  const state = {
    width: 1,
    height: 1,
    dpr: 1,
    tx: 0,
    ty: 0,
    scale: 1,
    hovered: null,
    selected: null,
    filter: '',
    dragNode: null,
    dragMoved: false,
    panning: false,
    panStart: null,
    pointer: { x: 0, y: 0 },
    userMoved: false,
    visible: false,
    disposed: false,
  };

  const simulation = forceSimulation(graphNodes)
    .alphaDecay(0.028)
    .velocityDecay(0.38)
    .force('link', forceLink(rawLinks.map((link) => ({ ...link }))).id((node) => node.id).distance(78).strength(0.24))
    .force('charge', forceManyBody().strength((node) => -165 - node.degree * 9).distanceMax(650))
    .force('collide', forceCollide().radius((node) => node.radius + 17).iterations(2))
    .force('x', forceX((node) => state.width * (folderMeta[node.folder]?.anchor.x || 0.5)).strength(0.055))
    .force('y', forceY((node) => state.height * (folderMeta[node.folder]?.anchor.y || 0.5)).strength(0.055));

  for (const [index, node] of graphNodes.entries()) {
    const anchor = folderMeta[node.folder]?.anchor || { x: 0.5, y: 0.5 };
    const angle = (index / graphNodes.length) * Math.PI * 2;
    node.x = state.width * anchor.x + Math.cos(angle) * 62;
    node.y = state.height * anchor.y + Math.sin(angle) * 62;
  }

  simulation.stop();
  for (let index = 0; index < 130; index += 1) simulation.tick();
  simulation.on('tick', draw);

  const tooltip = document.createElement('div');
  tooltip.className = 'graph-tooltip';
  tooltip.hidden = true;
  wrap.append(tooltip);

  function folderInfo(node) {
    return folderMeta[node.folder] || { label: node.folder || 'Racine', color: '#9a9a9a', anchor: { x: 0.5, y: 0.5 } };
  }

  function matchesFilter(node) {
    if (!state.filter) return true;
    const haystack = normalize(`${node.title} ${node.name} ${node.folder}`);
    return haystack.includes(state.filter);
  }

  function resize() {
    const rect = wrap.getBoundingClientRect();
    state.width = Math.max(1, rect.width);
    state.height = Math.max(1, rect.height);
    state.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(state.width * state.dpr);
    canvas.height = Math.round(state.height * state.dpr);
    simulation.force('x', forceX((node) => state.width * (folderMeta[node.folder]?.anchor.x || 0.5)).strength(0.055));
    simulation.force('y', forceY((node) => state.height * (folderMeta[node.folder]?.anchor.y || 0.5)).strength(0.055));
    draw();
  }

  function nodeAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left - state.tx) / state.scale;
    const y = (clientY - rect.top - state.ty) / state.scale;
    let closest = null;
    let distance = Infinity;
    for (const node of graphNodes) {
      if (!matchesFilter(node)) continue;
      const current = Math.hypot(node.x - x, node.y - y);
      if (current <= node.radius + 9 / state.scale && current < distance) {
        closest = node;
        distance = current;
      }
    }
    return closest;
  }

  function draw() {
    if (state.disposed) return;
    const dark = document.documentElement.dataset.theme !== 'light';
    context.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    context.clearRect(0, 0, state.width, state.height);
    context.save();
    context.translate(state.tx, state.ty);
    context.scale(state.scale, state.scale);

    const hasFilter = Boolean(state.filter);
    const linkOpacity = dark ? 0.23 : 0.18;
    for (const link of simulation.force('link').links()) {
      const source = link.source;
      const target = link.target;
      const bothVisible = matchesFilter(source) && matchesFilter(target);
      const touchesHover = state.hovered && (state.hovered.id === source.id || state.hovered.id === target.id);
      if (hasFilter && !bothVisible && !touchesHover) continue;
      context.beginPath();
      context.moveTo(source.x, source.y);
      context.lineTo(target.x, target.y);
      context.strokeStyle = dark
        ? (touchesHover ? 'rgba(180,165,255,.52)' : `rgba(190,190,190,${linkOpacity})`)
        : (touchesHover ? 'rgba(92,74,190,.48)' : `rgba(80,80,80,${linkOpacity})`);
      context.lineWidth = touchesHover ? 1.15 : 0.7;
      context.stroke();
    }

    const labelsAllowed = state.scale > 0.5;
    for (const node of graphNodes) {
      const visible = matchesFilter(node);
      const hovered = state.hovered?.id === node.id;
      const selected = state.selected?.id === node.id;
      const info = folderInfo(node);
      const dimmed = (hasFilter && !visible) || (state.hovered && !hovered && !isNeighbor(node));
      context.globalAlpha = dimmed ? 0.18 : 1;

      if ((hovered || selected) && !dimmed) {
        context.beginPath();
        context.arc(node.x, node.y, node.radius + 7, 0, Math.PI * 2);
        context.fillStyle = hexToRgba(info.color, dark ? 0.14 : 0.1);
        context.fill();
      }

      context.beginPath();
      context.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      context.fillStyle = info.color;
      context.fill();
      context.lineWidth = hovered || selected ? 2 : 1.25;
      context.strokeStyle = dark ? 'rgba(24,24,24,.9)' : 'rgba(255,255,255,.95)';
      context.stroke();

      if (node.folder === '' && node.degree > 8) {
        context.beginPath();
        context.arc(node.x, node.y, node.radius + 3.3, 0, Math.PI * 2);
        context.strokeStyle = hexToRgba(info.color, 0.35);
        context.lineWidth = 1;
        context.stroke();
      }

      if ((labelsAllowed || hovered) && !dimmed) {
        const label = truncate(node.title, state.scale < 0.7 ? 21 : 30);
        context.font = `${hovered ? '600' : '450'} 11.5px "Segoe UI", system-ui, sans-serif`;
        context.textAlign = 'center';
        context.textBaseline = 'top';
        context.fillStyle = dark
          ? (hovered ? 'rgba(235,232,245,.96)' : 'rgba(215,215,215,.76)')
          : (hovered ? 'rgba(35,35,35,.96)' : 'rgba(60,60,60,.72)');
        context.fillText(label, node.x, node.y + node.radius + 6);
      }
      context.globalAlpha = 1;
    }

    context.restore();
  }

  function isNeighbor(node) {
    if (!state.hovered) return false;
    const links = simulation.force('link').links();
    return links.some((link) => (
      (link.source.id === state.hovered.id && link.target.id === node.id)
      || (link.target.id === state.hovered.id && link.source.id === node.id)
    ));
  }

  function hexToRgba(hex, alpha) {
    const normalized = hex.replace('#', '');
    const value = Number.parseInt(normalized.length === 3
      ? normalized.split('').map((character) => character + character).join('')
      : normalized, 16);
    return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},${alpha})`;
  }

  function updateTooltip(node) {
    if (!node) {
      tooltip.hidden = true;
      return;
    }
    const info = folderInfo(node);
    tooltip.innerHTML = `<strong>${escapeText(node.title)}</strong><small>${escapeText(info.label)} · ${node.degree} lien${node.degree > 1 ? 's' : ''}</small>`;
    tooltip.style.left = `${Math.min(state.pointer.x + 12, state.width - 235)}px`;
    tooltip.style.top = `${Math.min(state.pointer.y + 12, state.height - 70)}px`;
    tooltip.hidden = false;
  }

  function escapeText(value) {
    const element = document.createElement('span');
    element.textContent = value || '';
    return element.innerHTML;
  }

  function setPointer(event) {
    const rect = canvas.getBoundingClientRect();
    state.pointer.x = event.clientX - rect.left;
    state.pointer.y = event.clientY - rect.top;
  }

  function pointerDown(event) {
    if (event.button !== 0) return;
    canvas.setPointerCapture?.(event.pointerId);
    state.userMoved = true;
    setPointer(event);
    const node = nodeAt(event.clientX, event.clientY);
    state.dragNode = node;
    state.dragMoved = false;
    state.panning = !node;
    state.panStart = {
      x: event.clientX,
      y: event.clientY,
      tx: state.tx,
      ty: state.ty,
    };
    if (node) {
      node.fx = node.x;
      node.fy = node.y;
      simulation.alphaTarget(reducedMotion ? 0 : 0.1).restart();
    } else {
      canvas.classList.add('dragging');
    }
  }

  function pointerMove(event) {
    setPointer(event);
    if (state.dragNode) {
      const rect = canvas.getBoundingClientRect();
      const x = (event.clientX - rect.left - state.tx) / state.scale;
      const y = (event.clientY - rect.top - state.ty) / state.scale;
      const distance = Math.hypot(
        event.clientX - state.panStart.x,
        event.clientY - state.panStart.y,
      );
      if (distance > 3) state.dragMoved = true;
      state.dragNode.fx = x;
      state.dragNode.fy = y;
      draw();
      updateTooltip(state.dragNode);
      return;
    }
    if (state.panning) {
      const dx = event.clientX - state.panStart.x;
      const dy = event.clientY - state.panStart.y;
      if (Math.hypot(dx, dy) > 3) state.dragMoved = true;
      state.tx = state.panStart.tx + dx;
      state.ty = state.panStart.ty + dy;
      draw();
      return;
    }
    const hovered = nodeAt(event.clientX, event.clientY);
    if (hovered?.id !== state.hovered?.id) {
      state.hovered = hovered;
      draw();
    }
    updateTooltip(hovered);
  }

  function pointerUp(event) {
    const node = state.dragNode;
    const wasMoved = state.dragMoved;
    const wasPanning = state.panning;

    if (node) {
      const clicked = !wasMoved;
      node.fx = null;
      node.fy = null;
      simulation.alphaTarget(0);
      simulation.alpha(0.18).restart();
      if (clicked) {
        state.selected = node;
        draw();
        onOpen?.(node.id);
      }
    }
    if (wasPanning) canvas.classList.remove('dragging');
    state.dragNode = null;
    state.dragMoved = false;
    state.panning = false;
    canvas.releasePointerCapture?.(event.pointerId);
  }

  function pointerLeave() {
    state.hovered = null;
    tooltip.hidden = true;
    draw();
  }

  function wheel(event) {
    event.preventDefault();
    state.userMoved = true;
    const rect = canvas.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;
    const worldX = (mouseX - state.tx) / state.scale;
    const worldY = (mouseY - state.ty) / state.scale;
    const factor = Math.exp(-event.deltaY * 0.0014);
    state.scale = Math.min(3.8, Math.max(0.28, state.scale * factor));
    state.tx = mouseX - worldX * state.scale;
    state.ty = mouseY - worldY * state.scale;
    draw();
  }

  function zoom(factor) {
    state.userMoved = true;
    const centerX = state.width / 2;
    const centerY = state.height / 2;
    const worldX = (centerX - state.tx) / state.scale;
    const worldY = (centerY - state.ty) / state.scale;
    state.scale = Math.min(3.8, Math.max(0.28, state.scale * factor));
    state.tx = centerX - worldX * state.scale;
    state.ty = centerY - worldY * state.scale;
    draw();
  }

  function fit() {
    if (!graphNodes.length) return;
    const padding = Math.min(90, state.width * 0.1);
    const xs = graphNodes.map((node) => node.x);
    const ys = graphNodes.map((node) => node.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const graphWidth = Math.max(1, maxX - minX);
    const graphHeight = Math.max(1, maxY - minY);
    state.scale = Math.min(
      (state.width - padding * 2) / graphWidth,
      (state.height - padding * 2) / graphHeight,
      1.65,
    );
    state.scale = Math.max(0.45, state.scale);
    state.tx = (state.width - graphWidth * state.scale) / 2 - minX * state.scale;
    state.ty = (state.height - graphHeight * state.scale) / 2 - minY * state.scale;
    state.userMoved = false;
    draw();
  }

  function setFilter(value) {
    state.filter = normalize(value);
    draw();
  }

  function refreshTheme() {
    draw();
  }

  function show() {
    state.visible = true;
    state.userMoved = false;
    requestAnimationFrame(() => {
      resize();
      simulation.alpha(0.35).restart();
      window.setTimeout(() => {
        if (!state.userMoved && state.visible) fit();
      }, 900);
    });
  }

  function hide() {
    state.visible = false;
    tooltip.hidden = true;
  }

  function destroy() {
    state.disposed = true;
    simulation.stop();
    resizeObserver.disconnect();
  }

  function renderLegend() {
    const legend = wrap.querySelector('#graph-legend');
    if (!legend) return;
    const used = [...new Set(graphNodes.map((node) => node.folder))];
    legend.innerHTML = used.map((folder) => {
      const info = folderMeta[folder] || { label: folder, color: '#999' };
      return `<span><i style="background:${info.color}"></i>${escapeText(info.label)}</span>`;
    }).join('');
  }

  const resizeObserver = new ResizeObserver(() => {
    if (state.visible) resize();
  });
  resizeObserver.observe(wrap);

  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);
  canvas.addEventListener('pointerleave', pointerLeave);
  canvas.addEventListener('wheel', wheel, { passive: false });

  renderLegend();
  resize();
  simulation.stop();

  return {
    show,
    hide,
    fit,
    zoomIn: () => zoom(1.24),
    zoomOut: () => zoom(0.8),
    setFilter,
    refreshTheme,
    destroy,
    nodeCount: graphNodes.length,
    linkCount: rawLinks.length,
  };
}
