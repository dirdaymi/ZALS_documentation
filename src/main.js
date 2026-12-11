import './styles.css';
import './architecture.css';
import { hydrateIcons, icon } from './icons.js';
import { escapeHtml, renderMarkdown, renderMermaid, slugify } from './markdown.js';
import { enhanceArchitectures } from './architecture.js';
import { stripEmojis } from './text.js';
import { createGraph } from './graph.js';

const FOLDER_ORDER = ['', '01-Architecture', '02-Playbook', '03-Equipe-et-depot', '04-Rapport-audit', '99-Annexes'];
const FOLDER_LABELS = {
  '': 'Racine du coffre',
  '01-Architecture': '01-Architecture',
  '02-Playbook': '02-Playbook',
  '03-Equipe-et-depot': '03-Equipe-et-depot',
  '04-Rapport-audit': '04-Rapport-audit',
  '99-Annexes': '99-Annexes',
};
const STORAGE = {
  theme: 'zals-atlaslog-theme-v1',
  folders: 'zals-atlaslog-folders-v1',
  recent: 'zals-atlaslog-recent-v1',
  checks: 'zals-atlaslog-checks-v1',
  properties: 'zals-atlaslog-properties-v1',
};
const DEFAULT_NOTE = '00-INDEX';

const state = {
  notes: [],
  byId: new Map(),
  byStem: new Map(),
  current: null,
  currentNote: null,
  currentHeading: '',
  headings: [],
  viewMode: 'read',
  leftMode: 'files',
  rightTab: 'outline',
  folders: loadJSON(STORAGE.folders, {}),
  recent: loadJSON(STORAGE.recent, []),
  checks: loadJSON(STORAGE.checks, {}),
  noteCache: new Map(),
  graph: null,
  graphVisible: false,
  quickIndex: 0,
  quickResults: [],
  searchToken: 0,
  searchQuery: '',
  toastTimer: null,
  outlineFrame: null,
  propertiesCollapsed: loadJSON(STORAGE.properties, false),
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

function loadJSON(key, fallback) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || 'null');
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Le stockage local peut être indisponible en navigation privée.
  }
}

function normalize(value = '') {
  return String(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .trim();
}

function noteRank(note) {
  const folderIndex = FOLDER_ORDER.indexOf(note.folder);
  const safeFolderIndex = folderIndex < 0 ? FOLDER_ORDER.length : folderIndex;
  let fileRank = 10;
  if (note.name === 'Conventions-captures-commits') fileRank = 0;
  else {
    const playbook = note.name.match(/^P(\d)-/);
    if (playbook) fileRank = Number(playbook[1]) + 1;
    else if (note.name.startsWith('C-')) fileRank = 20;
    else if (note.name.startsWith('B-')) fileRank = 21;
  }
  return safeFolderIndex * 100 + fileRank;
}

function sortedNotes(notes) {
  return [...notes].sort((a, b) => noteRank(a) - noteRank(b) || a.name.localeCompare(b.name, 'fr', { numeric: true }));
}

function noteUrl(id, heading = '') {
  const path = id.split('/').map((part) => encodeURIComponent(part)).join('/');
  return `/note/${path}${heading ? `#${encodeURIComponent(heading)}` : ''}`;
}

function noteHref(id, heading = '') {
  return noteUrl(id, heading);
}

function internalLinkHtml(target, heading = '', label = '') {
  const resolved = resolveNoteTarget(target);
  const display = label || target || heading;
  return `<a href="${escapeHtml(resolved ? noteHref(resolved, heading) : '#')}" class="internal-link${resolved ? '' : ' unresolved'}" data-note-target="${escapeHtml(target)}" data-note-heading="${escapeHtml(heading)}"${resolved ? ` data-note="${escapeHtml(resolved)}"` : ''} title="${escapeHtml(resolved ? display : `${display} — note introuvable`)}">${escapeHtml(display)}</a>`;
}

function resolveNoteTarget(target = '') {
  const cleaned = String(target)
    .trim()
    .replace(/\\/g, '/')
    .replace(/\.md$/i, '')
    .replace(/^\/+/, '');
  if (!cleaned) return null;
  return state.byStem.get(normalize(cleaned)) || null;
}

function resolveHeading(value = '') {
  const container = $('#markdown-body');
  if (!container) return null;
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    // Le hash peut déjà être décodé.
  }
  const direct = document.getElementById(decoded);
  if (direct && container.contains(direct)) return direct;
  const wantedSlug = slugify(decoded);
  const wantedText = normalize(decoded);
  return Array.from(container.querySelectorAll('h1, h2, h3, h4, h5, h6')).find((heading) => (
    heading.id === wantedSlug
    || normalize(heading.dataset.heading || '') === wantedText
    || normalize(heading.textContent.replace(/^#/, '')) === wantedText
  )) || null;
}

function toast(message) {
  const element = $('#toast');
  element.textContent = message;
  element.classList.add('show');
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => element.classList.remove('show'), 2100);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.append(textarea);
    textarea.select();
    const success = document.execCommand('copy');
    textarea.remove();
    return success;
  }
}

function setApiStatus(kind, label) {
  const status = $('.server-status');
  status.classList.remove('online', 'offline');
  if (kind) status.classList.add(kind);
  $('#api-status').textContent = label;
}

function theme() {
  return document.documentElement.dataset.theme || 'dark';
}

function applyTheme(next) {
  document.documentElement.dataset.theme = next;
  localStorage.setItem(STORAGE.theme, next);
  $('#theme-toggle').innerHTML = icon(next === 'dark' ? 'sun' : 'moon');
  $('#theme-toggle').setAttribute('aria-label', next === 'dark' ? 'Passer au thème clair' : 'Passer au thème sombre');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = next === 'dark' ? '#1e1e1e' : '#f5f5f4';
  state.graph?.refreshTheme();
}

function toggleTheme() {
  applyTheme(theme() === 'dark' ? 'light' : 'dark');
  if (state.current != null && !state.graphVisible) {
    const scrollTop = $('#content-viewport').scrollTop;
    paintNote(state.currentNote, { scrollTop });
  }
}

/* ---------- Chargement du vault ---------- */
async function fetchJson(url) {
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const error = new Error(payload.error || `Erreur HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

async function loadVault() {
  const payload = await fetchJson('/api/notes');
  state.notes = sortedNotes(payload.notes || []);
  state.byId = new Map(state.notes.map((note) => [note.id, note]));
  state.byStem = new Map();
  for (const note of state.notes) {
    state.byStem.set(normalize(note.id), note.id);
    state.byStem.set(normalize(note.name), note.id);
    state.byStem.set(normalize(note.path), note.id);
    state.byStem.set(normalize(note.path.replace(/\.md$/i, '')), note.id);
  }
  $('#status-note-count').textContent = `${state.notes.length} notes`;
  renderFileTree();
  renderQuickOpen();
  setApiStatus('online', 'Serverless · en ligne');
}

function renderFileTree() {
  const container = $('#file-tree');
  if (!container || !state.notes.length) return;
  const rootNotes = state.notes.filter((note) => !note.folder);
  const folders = new Map();
  for (const note of state.notes) {
    if (!note.folder) continue;
    if (!folders.has(note.folder)) folders.set(note.folder, []);
    folders.get(note.folder).push(note);
  }

  const noteButton = (note) => `
    <button type="button" class="tree-note-button${state.current === note.id ? ' active' : ''}" data-note="${escapeHtml(note.id)}" role="treeitem" aria-selected="${state.current === note.id}" title="${escapeHtml(note.title)}">
      ${icon('file-text')}
      <span class="tree-note-label">${escapeHtml(note.name)}</span>
    </button>`;

  const folderHtml = [...folders.entries()]
    .sort(([a], [b]) => FOLDER_ORDER.indexOf(a) - FOLDER_ORDER.indexOf(b))
    .map(([folder, notes]) => {
      const open = state.folders[folder] !== false;
      const activeFolder = notes.some((note) => note.id === state.current);
      return `
        <div class="tree-folder${open ? ' open' : ''}${activeFolder ? ' has-active' : ''}" data-tree-folder="${escapeHtml(folder)}">
          <button type="button" class="tree-folder-button" data-folder-toggle="${escapeHtml(folder)}" aria-expanded="${open}" role="treeitem">
            ${icon('chevron-right', 'tree-chevron')}
            ${icon(open ? 'folder-open' : 'folder')}
            <span>${escapeHtml(FOLDER_LABELS[folder] || folder)}</span>
          </button>
          <div class="tree-children" role="group">${notes.map(noteButton).join('')}</div>
        </div>`;
    }).join('');

  container.innerHTML = `${rootNotes.map(noteButton).join('')}${folderHtml}`;
  const active = $('.tree-note-button.active', container);
  if (active) {
    const scroller = container;
    const activeRect = active.getBoundingClientRect();
    const scrollerRect = scroller.getBoundingClientRect();
    if (activeRect.top < scrollerRect.top || activeRect.bottom > scrollerRect.bottom) {
      active.scrollIntoView({ block: 'nearest' });
    }
  }
}

function toggleFolder(folder) {
  state.folders[folder] = state.folders[folder] === false;
  saveJSON(STORAGE.folders, state.folders);
  renderFileTree();
}

function collapseFolders() {
  for (const folder of FOLDER_ORDER.filter(Boolean)) state.folders[folder] = false;
  saveJSON(STORAGE.folders, state.folders);
  renderFileTree();
}

/* ---------- Recherche ---------- */
function termsForHighlight(query) {
  return String(query)
    .replace(/\btag:/gi, '')
    .replace(/#/g, ' ')
    .split(/\s+/)
    .map((term) => term.replace(/"/g, '').trim())
    .filter((term) => term.length > 1)
    .sort((a, b) => b.length - a.length);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function highlightText(value, query) {
  let html = escapeHtml(stripEmojis(value));
  const terms = termsForHighlight(query);
  if (!terms.length) return html;
  try {
    const regex = new RegExp(`(${terms.map(escapeRegex).join('|')})`, 'gi');
    html = html.replace(regex, '<mark>$1</mark>');
  } catch {
    // Une expression de recherche inhabituelle ne doit pas casser l’affichage.
  }
  return html;
}

async function runSidebarSearch(query) {
  const token = ++state.searchToken;
  state.searchQuery = query.trim();
  const results = $('#sidebar-search-results');

  if (!state.searchQuery) {
    results.innerHTML = `
      <div class="search-empty">
        ${icon('search')}
        <span>Cherchez un mot, un identifiant de tâche ou un tag.<br>Exemple : <strong>WireGuard</strong>, <strong>P1-S5</strong>, <strong>tag:zals</strong>.</span>
      </div>`;
    return;
  }

  results.innerHTML = '<div class="search-summary">Recherche dans le coffre…</div>';
  try {
    const payload = await fetchJson(`/api/search?q=${encodeURIComponent(state.searchQuery)}`);
    if (token !== state.searchToken) return;
    if (!payload.results.length) {
      results.innerHTML = `<div class="search-empty">${icon('search')}<span>Aucune note ne correspond à « ${escapeHtml(state.searchQuery)} ».</span></div>`;
      return;
    }
    results.innerHTML = `
      <div class="search-summary">${payload.total} note${payload.total > 1 ? 's' : ''} · recherche serverless</div>
      ${payload.results.map((note) => `
        <button type="button" class="search-result" data-note="${escapeHtml(note.id)}">
          <span class="search-result-path">${icon('folder')}${escapeHtml(note.folder || 'Racine')}</span>
          <span class="search-result-title">${highlightText(note.title, state.searchQuery)}</span>
          <span class="search-result-snippet">${highlightText(note.snippet, state.searchQuery)}</span>
        </button>`).join('')}`;
  } catch (error) {
    if (token !== state.searchToken) return;
    results.innerHTML = `<div class="search-empty">${icon('warning')}<span>La recherche est indisponible.<br>${escapeHtml(error.message)}</span></div>`;
  }
}

let searchTimer = null;
function scheduleSidebarSearch(value) {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => runSidebarSearch(value), 180);
}

function focusSearch(query = '') {
  showLeftMode('search');
  if (query) {
    $('#sidebar-search-input').value = query;
    runSidebarSearch(query);
  }
  openLeftMobile();
  window.setTimeout(() => {
    const input = $('#sidebar-search-input');
    input.focus();
    input.select();
  }, 40);
}

function showLeftMode(mode) {
  state.leftMode = mode;
  $('#files-panel').hidden = mode !== 'files';
  $('#search-panel').hidden = mode !== 'search';
  $('#ribbon-files').classList.toggle('active', mode === 'files' && !state.graphVisible);
  $('#ribbon-search').classList.toggle('active', mode === 'search');
  if (mode === 'files') renderFileTree();
}

/* ---------- Navigation et affichage d’une note ---------- */
function parseLocation() {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  if (pathname === '/graph') return { type: 'graph', heading: '' };
  const match = pathname.match(/^\/note\/(.+)$/);
  if (!match) return { type: 'home', heading: '' };

  const id = match[1]
    .split('/')
    .map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    })
    .join('/');
  let heading = window.location.hash.slice(1);
  try {
    heading = decodeURIComponent(heading);
  } catch {
    // Le hash peut déjà être décodé.
  }
  return { type: 'note', id, heading };
}

async function navigateToNote(id, options = {}) {
  const canonical = state.byId.has(id) ? id : resolveNoteTarget(id);
  const { heading = '', historyMode = 'push' } = options;
  if (!canonical) {
    showError('La note demandée est introuvable dans le coffre.', `Note « ${id} »`);
    return;
  }

  const url = noteUrl(canonical, heading);
  if (historyMode === 'push' && `${window.location.pathname}${window.location.hash}` !== url) {
    window.history.pushState({ note: canonical }, '', url);
  } else if (historyMode === 'replace') {
    window.history.replaceState({ note: canonical }, '', url);
  }

  await loadAndPaintNote(canonical, { heading, historyMode: 'none' });
}

async function loadAndPaintNote(id, options = {}) {
  state.graphVisible = false;
  document.body.classList.remove('graph-mode');
  state.graph?.hide();

  let note = state.noteCache.get(id);
  if (!note) {
    $('#loading-state').hidden = false;
    $('#note-content').hidden = true;
    $('#source-view').hidden = true;
    $('#graph-view').hidden = true;
    $('#error-state').hidden = true;
    $('#tab-title').textContent = state.byId.get(id)?.name || id;
  }

  state.current = id;
  const summary = state.byId.get(id);
  if (summary) {
    state.currentNote = summary;
    updateChrome(summary);
    renderFileTree();
  }

  try {
    if (!note) {
      note = await fetchJson(`/api/note?path=${encodeURIComponent(id)}`);
      state.noteCache.set(id, note);
    }
    state.currentNote = note;
    recordRecent(id);
    paintNote(note, options);
  } catch (error) {
    console.error(error);
    if (error.status === 404) showError('Cette note n’existe pas ou a été renommée.', `Note « ${id} »`);
    else showError('Le serveur n’a pas pu lire cette note.', error.message);
  }
}

function updateChrome(note) {
  $('#tab-title').textContent = note.name;
  $('#note-tab').dataset.note = note.id;
  const folder = note.folder ? `${note.folder} / ` : '';
  $('#breadcrumb').innerHTML = `<span>ZALS AtlasLog</span><span class="breadcrumb-separator">/</span>${note.folder ? `<span>${escapeHtml(note.folder)}</span><span class="breadcrumb-separator">/</span>` : ''}<strong>${escapeHtml(note.title)}</strong>`;
  $('#detail-folder').textContent = note.folder || 'Racine';
  $('#detail-words').textContent = `${Number(note.words || 0).toLocaleString('fr-FR')} mots`;
  $('#detail-links').textContent = String(note.links?.length || 0);
  $('#status-word-count').textContent = `${Number(note.words || 0).toLocaleString('fr-FR')} mots`;
  document.title = `${note.name} — ZALS AtlasLog`;
}

function paintNote(note, options = {}) {
  if (!note) return;
  state.current = note.id;
  state.currentNote = note;
  state.currentHeading = options.heading || '';

  $('#loading-state').hidden = true;
  $('#error-state').hidden = true;
  $('#graph-view').hidden = true;
  $('#note-content').hidden = false;
  $('#source-view').hidden = true;
  $('#note-tab [data-icon]').innerHTML = icon('file-text');

  renderProperties(note);
  const rendered = renderMarkdown(note.content, { resolveLink: resolveNoteTarget });
  $('#markdown-body').innerHTML = rendered.html;
  state.headings = rendered.headings;
  applyTaskOverrides(note.id);
  renderOutline();
  renderBacklinks(note);
  updateChrome(note);
  renderFileTree();
  setViewMode(state.viewMode, { preserveScroll: true });
  enhanceArchitectures($('#markdown-body'));
  renderMermaid($('#markdown-body'), theme()).catch((error) => console.error(error));

  const viewport = $('#content-viewport');
  const targetHeading = options.heading || state.currentHeading;
  if (targetHeading) {
    window.requestAnimationFrame(() => scrollToHeading(targetHeading, { smooth: false }));
  } else if (options.scrollTop !== undefined) {
    viewport.scrollTop = options.scrollTop;
  } else if (!options.preserveScroll) {
    viewport.scrollTop = 0;
  }

  window.requestAnimationFrame(updateActiveOutline);
  showLeftMode(state.leftMode);
  closeMobilePanels();
}

function showError(title, message) {
  state.graphVisible = false;
  document.body.classList.remove('graph-mode');
  $('#loading-state').hidden = true;
  $('#note-content').hidden = true;
  $('#source-view').hidden = true;
  $('#graph-view').hidden = true;
  $('#error-state').hidden = false;
  $('#error-state h2').textContent = title;
  $('#error-message').textContent = message || '';
  $('#detail-folder').textContent = '—';
  $('#detail-words').textContent = '—';
  $('#detail-links').textContent = '—';
  $('#outline-list').innerHTML = '';
  $('#backlinks-list').innerHTML = '';
  $('#backlinks-count').textContent = '0';
}

function setViewMode(mode, options = {}) {
  if (!state.currentNote) return;
  state.viewMode = mode === 'source' ? 'source' : 'read';
  if (state.graphVisible) return;
  const sourceEditor = $('#source-editor');
  if (state.viewMode === 'source') {
    const scrollTop = options.preserveScroll ? $('#source-editor').scrollTop : 0;
    sourceEditor.value = stripEmojis(state.currentNote.raw);
    $('#note-content').hidden = true;
    $('#source-view').hidden = false;
    sourceEditor.scrollTop = scrollTop;
    window.requestAnimationFrame(() => sourceEditor.focus({ preventScroll: true }));
  } else {
    $('#note-content').hidden = false;
    $('#source-view').hidden = true;
  }
  $('#read-mode').classList.toggle('active', state.viewMode === 'read');
  $('#source-mode').classList.toggle('active', state.viewMode === 'source');
  $('#status-source').textContent = state.viewMode === 'source' ? 'Source' : 'Markdown';
}

function toggleSourceMode() {
  if (state.graphVisible) return;
  setViewMode(state.viewMode === 'read' ? 'source' : 'read');
}

/* ---------- Propriétés ---------- */
const PROPERTY_ICONS = {
  titre: 'file-text',
  title: 'file-text',
  tags: 'tag',
  date: 'clock',
  version: 'abstract',
  statut: 'info',
  status: 'info',
  groupe: 'files',
  group: 'files',
  auteurs: 'users',
  livrable: 'check',
  jalon: 'flag',
};

function propertyValueHtml(value, key) {
  if (Array.isArray(value)) {
    if (key === 'tags' || key === 'tag') {
      return `<span class="property-tags">${value.map((tag) => `<button type="button" class="tag-pill" data-tag="${escapeHtml(String(tag))}">#${escapeHtml(String(tag))}</button>`).join('')}</span>`;
    }
    return escapeHtml(value.map((entry) => String(entry)).join(', '));
  }
  if (typeof value === 'boolean') {
    return `<span class="property-boolean">${value ? 'true' : 'false'}</span>`;
  }
  if (value === null || value === undefined) return '<span class="property-empty">—</span>';
  if (typeof value === 'object') {
    return `<span class="property-boolean">${escapeHtml(JSON.stringify(value))}</span>`;
  }

  const text = String(value);
  let html = '';
  let lastIndex = 0;
  const linkPattern = /\[\[([^\]\n]+)\]\]/g;
  for (const match of text.matchAll(linkPattern)) {
    html += escapeHtml(text.slice(lastIndex, match.index));
    const inner = match[1];
    const pipe = inner.indexOf('|');
    const alias = pipe >= 0 ? inner.slice(pipe + 1).trim() : '';
    const rawTarget = pipe >= 0 ? inner.slice(0, pipe) : inner;
    const hash = rawTarget.indexOf('#');
    const target = hash >= 0 ? rawTarget.slice(0, hash).trim() : rawTarget.trim();
    const heading = hash >= 0 ? rawTarget.slice(hash + 1).trim() : '';
    html += internalLinkHtml(target, heading, alias || target);
    lastIndex = match.index + match[0].length;
  }
  html += escapeHtml(text.slice(lastIndex));
  return html.replace(/\n/g, '<br>');
}

function renderProperties(note) {
  const container = $('#note-properties');
  const entries = Object.entries(note.frontmatter || {});
  if (!entries.length) {
    container.innerHTML = '';
    container.hidden = true;
    return;
  }
  container.hidden = false;
  container.classList.toggle('collapsed', Boolean(state.propertiesCollapsed));
  container.innerHTML = `
    <button type="button" class="properties-toggle" id="properties-toggle" aria-expanded="${!state.propertiesCollapsed}">
      ${icon('chevron-down')}
      <span>Propriétés</span>
      <span style="margin-left:auto;text-transform:none;letter-spacing:0;font-weight:400">${entries.length}</span>
    </button>
    <div class="properties-grid">
      ${entries.map(([key, value]) => `
        <div class="property-row">
          <span class="property-key">${icon(PROPERTY_ICONS[key] || 'abstract')}${escapeHtml(key)}</span>
          <span class="property-value">${propertyValueHtml(value, key)}</span>
        </div>`).join('')}
    </div>`;
}

function toggleProperties() {
  state.propertiesCollapsed = !state.propertiesCollapsed;
  saveJSON(STORAGE.properties, state.propertiesCollapsed);
  const container = $('#note-properties');
  container.classList.toggle('collapsed', state.propertiesCollapsed);
  const button = $('#properties-toggle');
  if (button) button.setAttribute('aria-expanded', String(!state.propertiesCollapsed));
}

/* ---------- Plan et rétroliens ---------- */
function renderOutline() {
  const list = $('#outline-list');
  if (!state.headings.length) {
    list.innerHTML = '<div class="outline-empty">Cette note ne contient pas de titres.</div>';
    return;
  }
  list.innerHTML = state.headings.map((heading) => `
    <button type="button" class="outline-item depth-${Math.min(heading.depth, 4)}${heading.depth > 4 ? ' depth-5' : ''}" data-anchor="${escapeHtml(heading.slug)}" title="${escapeHtml(heading.text)}">${escapeHtml(heading.text)}</button>`).join('');
  window.requestAnimationFrame(updateActiveOutline);
}

function updateActiveOutline() {
  if (!state.headings.length || state.graphVisible || state.viewMode === 'source') return;
  const viewport = $('#content-viewport');
  const threshold = viewport.getBoundingClientRect().top + 78;
  let activeSlug = state.headings[0]?.slug || '';
  for (const heading of state.headings) {
    const element = document.getElementById(heading.slug);
    if (!element) continue;
    if (element.getBoundingClientRect().top <= threshold) activeSlug = heading.slug;
  }
  if (viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - 3) {
    activeSlug = state.headings.at(-1)?.slug || activeSlug;
  }
  for (const button of $$('.outline-item')) {
    button.classList.toggle('active', button.dataset.anchor === activeSlug);
  }
}

function scrollToHeading(value, options = {}) {
  const target = resolveHeading(value);
  if (!target) return;
  const viewport = $('#content-viewport');
  const top = target.getBoundingClientRect().top - viewport.getBoundingClientRect().top + viewport.scrollTop - 23;
  viewport.scrollTo({ top: Math.max(0, top), behavior: options.smooth === false ? 'auto' : 'smooth' });
  state.currentHeading = target.dataset.heading || target.textContent.replace(/^#/, '').trim();
  window.setTimeout(updateActiveOutline, 220);
}

function renderBacklinks(note) {
  const backlinks = state.notes.filter((candidate) => {
    if (candidate.id === note.id) return false;
    return candidate.links?.some((link) => resolveNoteTarget(link) === note.id);
  });
  $('#backlinks-count').textContent = String(backlinks.length);
  const container = $('#backlinks-list');
  if (!backlinks.length) {
    container.innerHTML = '<div class="outline-empty">Aucune autre note ne pointe vers celle-ci.</div>';
    return;
  }
  container.innerHTML = `
    <div class="backlinks-group-title">Mentions liées</div>
    ${backlinks.map((candidate) => `
      <button type="button" class="backlink-card" data-note="${escapeHtml(candidate.id)}">
        <strong>${escapeHtml(candidate.title)}</strong>
        <small>${escapeHtml(candidate.folder || 'Racine')}</small>
        <p>${escapeHtml(stripEmojis(candidate.excerpt || ''))}</p>
      </button>`).join('')}`;
}

function showRightTab(tab) {
  state.rightTab = tab === 'backlinks' ? 'backlinks' : 'outline';
  for (const button of $$('.right-tab')) {
    const selected = button.id === `${state.rightTab}-tab`;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-selected', String(selected));
  }
  $('#outline-panel').hidden = state.rightTab !== 'outline';
  $('#backlinks-panel').hidden = state.rightTab !== 'backlinks';
}

/* ---------- Cases à cocher et notes récentes ---------- */
function applyTaskOverrides(noteId) {
  const saved = state.checks[noteId] || {};
  const checkboxes = $$('input[type="checkbox"][data-task-checkbox]', $('#markdown-body'));
  checkboxes.forEach((checkbox, index) => {
    if (Object.prototype.hasOwnProperty.call(saved, index)) {
      checkbox.checked = Boolean(saved[index]);
      checkbox.closest('li')?.classList.toggle('is-checked', checkbox.checked);
    }
    checkbox.addEventListener('change', () => {
      const noteChecks = state.checks[noteId] || {};
      noteChecks[index] = checkbox.checked;
      state.checks[noteId] = noteChecks;
      saveJSON(STORAGE.checks, state.checks);
    });
  });
}

function recordRecent(id) {
  state.recent = [id, ...state.recent.filter((entry) => entry !== id && state.byId.has(entry))].slice(0, 8);
  saveJSON(STORAGE.recent, state.recent);
}

/* ---------- Ouverture rapide ---------- */
function quickOpenScore(note, query) {
  if (!query) return 1;
  const name = normalize(note.name);
  const title = normalize(note.title);
  const path = normalize(`${note.folder} ${note.name}`);
  const tags = normalize((note.frontmatter?.tags || []).join(' '));
  if (name === query || title === query) return 100;
  if (name.startsWith(query)) return 80;
  if (title.startsWith(query)) return 70;
  if (name.includes(query)) return 55;
  if (title.includes(query)) return 45;
  if (path.includes(query) || tags.includes(query)) return 25;
  return 0;
}

function renderQuickOpen() {
  const input = $('#quick-open-input');
  const query = normalize(input?.value || '');
  const recentRank = new Map(state.recent.map((id, index) => [id, index]));
  state.quickResults = state.notes
    .map((note) => ({ note, score: quickOpenScore(note, query) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => {
      if (query) return b.score - a.score || noteRank(a.note) - noteRank(b.note);
      const aRecent = recentRank.has(a.note.id) ? recentRank.get(a.note.id) : 100;
      const bRecent = recentRank.has(b.note.id) ? recentRank.get(b.note.id) : 100;
      return aRecent - bRecent || noteRank(a.note) - noteRank(b.note);
    })
    .map((entry) => entry.note);

  state.quickIndex = Math.min(state.quickIndex, Math.max(0, state.quickResults.length - 1));
  $('#quick-open-hint').textContent = query
    ? `${state.quickResults.length} note${state.quickResults.length > 1 ? 's' : ''} trouvée${state.quickResults.length > 1 ? 's' : ''}`
    : (state.recent.length ? 'Notes récentes, puis tout le coffre' : 'Toutes les notes du coffre');

  const container = $('#quick-open-results');
  if (!state.quickResults.length) {
    container.innerHTML = '<div class="search-empty">Aucune note ne correspond à cette recherche.</div>';
    return;
  }
  container.innerHTML = state.quickResults.map((note, index) => `
    <button type="button" class="quick-open-item${index === state.quickIndex ? ' selected' : ''}${state.current === note.id ? ' active' : ''}" data-note="${escapeHtml(note.id)}" data-quick-index="${index}" role="option" aria-selected="${index === state.quickIndex}">
      ${icon(state.recent.includes(note.id) && !query ? 'clock' : 'file-text')}
      <span class="quick-open-item-text"><strong>${highlightText(note.name, query)}</strong><small>${escapeHtml(note.folder || 'Racine du coffre')}</small></span>
      <kbd class="quick-open-item-enter">↵</kbd>
    </button>`).join('');
  container.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
}

function moveQuickSelection(delta) {
  if (!state.quickResults.length) return;
  state.quickIndex = (state.quickIndex + delta + state.quickResults.length) % state.quickResults.length;
  renderQuickOpen();
}

function openQuickResult(index = state.quickIndex) {
  const note = state.quickResults[index];
  if (!note) return;
  $('#quick-open-dialog').close();
  navigateToNote(note.id);
}

function openQuickOpen() {
  const dialog = $('#quick-open-dialog');
  if (dialog.open) return;
  state.quickIndex = 0;
  $('#quick-open-input').value = '';
  renderQuickOpen();
  dialog.showModal();
  window.requestAnimationFrame(() => $('#quick-open-input').focus());
}

/* ---------- Graphe ---------- */
function ensureGraph() {
  if (state.graph) return state.graph;
  state.graph = createGraph({
    canvas: $('#graph-canvas'),
    wrap: $('#graph-canvas-wrap'),
    nodes: state.notes,
    resolveLink: resolveNoteTarget,
    onOpen: (id) => navigateToNote(id),
  });
  return state.graph;
}

function openGraph(options = {}) {
  const { historyMode = 'push' } = options;
  if (historyMode === 'push') window.history.pushState({ graph: true }, '', '/graph');
  else if (historyMode === 'replace') window.history.replaceState({ graph: true }, '', '/graph');

  state.graphVisible = true;
  document.body.classList.add('graph-mode');
  $('#loading-state').hidden = true;
  $('#error-state').hidden = true;
  $('#note-content').hidden = true;
  $('#source-view').hidden = true;
  $('#graph-view').hidden = false;
  $('#tab-title').textContent = 'Graphe des liens';
  $('#breadcrumb').innerHTML = '<span>ZALS AtlasLog</span><span class="breadcrumb-separator">/</span><strong>Graphe des liens</strong>';
  $('#ribbon-graph').classList.add('active');
  $('#ribbon-files').classList.remove('active');
  $('#ribbon-search').classList.remove('active');
  document.title = 'Graphe des liens — ZALS AtlasLog';
  ensureGraph().show();
  closeMobilePanels();
}

function closeGraph(options = {}) {
  if (!state.graphVisible && window.location.pathname !== '/graph') return;
  navigateToNote(state.current || DEFAULT_NOTE, { historyMode: options.historyMode || 'push' });
}

function toggleGraph() {
  if (state.graphVisible) closeGraph();
  else openGraph();
}

/* ---------- Panneaux et fenêtres ---------- */
function openLeftMobile() {
  if (!window.matchMedia('(max-width: 760px)').matches) return;
  document.body.classList.add('left-mobile-open');
  document.body.classList.remove('right-mobile-open');
  $('#mobile-backdrop').hidden = false;
}

function toggleRightPanel() {
  if (window.matchMedia('(max-width: 980px)').matches) {
    const open = document.body.classList.toggle('right-mobile-open');
    document.body.classList.remove('left-mobile-open');
    $('#mobile-backdrop').hidden = !open;
  } else {
    document.body.classList.toggle('right-collapsed');
  }
}

function closeMobilePanels() {
  document.body.classList.remove('left-mobile-open', 'right-mobile-open');
  $('#mobile-backdrop').hidden = true;
}

function openHelp() {
  const dialog = $('#help-dialog');
  if (!dialog.open) dialog.showModal();
}

function printCurrentNote() {
  if (!state.currentNote) return;
  if (state.graphVisible) {
    closeGraph({ historyMode: 'replace' });
    window.setTimeout(() => window.print(), 250);
    return;
  }
  setViewMode('read');
  window.setTimeout(() => window.print(), 60);
}

/* ---------- Événements ---------- */
function handleDocumentClick(event) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;

  const folderToggle = target.closest('[data-folder-toggle]');
  if (folderToggle) {
    toggleFolder(folderToggle.dataset.folderToggle);
    return;
  }

  if (target.closest('#properties-toggle')) {
    toggleProperties();
    return;
  }

  const fold = target.closest('.callout-fold');
  if (fold) {
    const details = fold.closest('details');
    if (details) {
      details.open = !details.open;
      fold.closest('.callout')?.classList.toggle('is-collapsed', !details.open);
      fold.textContent = details.open ? '▾' : '▸';
    }
    return;
  }

  const tag = target.closest('[data-tag]');
  if (tag) {
    focusSearch(`tag:${tag.dataset.tag}`);
    return;
  }

  const anchor = target.closest('[data-anchor]');
  if (anchor) {
    const slug = anchor.dataset.anchor;
    const heading = document.getElementById(slug);
    if (heading) {
      const section = heading.dataset.heading || slug;
      window.history.replaceState({ note: state.current, heading: section }, '', noteUrl(state.current, section));
      scrollToHeading(slug);
    }
    return;
  }

  const headingAnchor = target.closest('.heading-anchor');
  if (headingAnchor) {
    event.preventDefault();
    const heading = headingAnchor.parentElement;
    const section = heading.dataset.heading || heading.id;
    window.history.replaceState({ note: state.current, heading: section }, '', noteUrl(state.current, section));
    scrollToHeading(heading.id);
    return;
  }

  const noteTrigger = target.closest('[data-note], [data-note-target], [data-note-link]');
  if (!noteTrigger) return;
  const id = noteTrigger.dataset.note || noteTrigger.dataset.noteLink || resolveNoteTarget(noteTrigger.dataset.noteTarget);
  if (!id) {
    event.preventDefault();
    toast('Cette note est introuvable dans le coffre.');
    return;
  }
  if (noteTrigger.matches('a') && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)) return;
  event.preventDefault();

  if (noteTrigger.dataset.quickIndex !== undefined) state.quickIndex = Number(noteTrigger.dataset.quickIndex);
  if ($('#quick-open-dialog').open) $('#quick-open-dialog').close();
  navigateToNote(id, { heading: noteTrigger.dataset.noteHeading || '' });
}

function handleKeyboard(event) {
  const modifier = event.ctrlKey || event.metaKey;
  if (modifier && !event.shiftKey && event.key.toLowerCase() === 'p') {
    event.preventDefault();
    openQuickOpen();
    return;
  }
  if (modifier && event.shiftKey && event.key.toLowerCase() === 'f') {
    event.preventDefault();
    focusSearch();
    return;
  }
  if (modifier && event.shiftKey && event.key.toLowerCase() === 'p') {
    event.preventDefault();
    printCurrentNote();
    return;
  }
  if (modifier && !event.shiftKey && event.key.toLowerCase() === 'e') {
    event.preventDefault();
    toggleSourceMode();
    return;
  }
  if (modifier && !event.shiftKey && event.key.toLowerCase() === 'g') {
    event.preventDefault();
    toggleGraph();
    return;
  }
  if (event.altKey && event.key === 'ArrowLeft') {
    event.preventDefault();
    window.history.back();
    return;
  }
  if (event.altKey && event.key === 'ArrowRight') {
    event.preventDefault();
    window.history.forward();
    return;
  }
  if (event.key === 'Escape' && !$('#quick-open-dialog').open && !$('#help-dialog').open) {
    if (document.body.classList.contains('left-mobile-open') || document.body.classList.contains('right-mobile-open')) closeMobilePanels();
    else if (state.graphVisible) closeGraph();
  }
}

function bindEvents() {
  document.addEventListener('click', handleDocumentClick);
  document.addEventListener('keydown', handleKeyboard);
  window.addEventListener('popstate', routeLocation);

  $('#ribbon-files').addEventListener('click', () => {
    document.body.classList.remove('left-collapsed');
    if (state.graphVisible) closeGraph();
    showLeftMode('files');
    openLeftMobile();
  });
  $('#ribbon-search').addEventListener('click', () => focusSearch());
  $('#ribbon-graph').addEventListener('click', toggleGraph);
  $('#ribbon-recent').addEventListener('click', openQuickOpen);
  $('#ribbon-help').addEventListener('click', openHelp);
  $('#theme-toggle').addEventListener('click', toggleTheme);
  $('#vault-home').addEventListener('click', () => navigateToNote(DEFAULT_NOTE));

  $('#left-collapse').addEventListener('click', () => document.body.classList.add('left-collapsed'));
  $('#left-close').addEventListener('click', closeMobilePanels);
  $('#right-close').addEventListener('click', () => {
    if (window.matchMedia('(max-width: 980px)').matches) closeMobilePanels();
    else document.body.classList.add('right-collapsed');
  });
  $('#right-toggle').addEventListener('click', toggleRightPanel);
  $('#mobile-files').addEventListener('click', openLeftMobile);
  $('#mobile-files-title').addEventListener('click', openLeftMobile);
  $('#mobile-backdrop').addEventListener('click', closeMobilePanels);
  $('#collapse-folders').addEventListener('click', collapseFolders);

  $('#quick-open-button').addEventListener('click', openQuickOpen);
  $('#new-quick-open').addEventListener('click', openQuickOpen);
  $('#quick-open-input').addEventListener('input', () => {
    state.quickIndex = 0;
    renderQuickOpen();
  });
  $('#quick-open-input').addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveQuickSelection(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveQuickSelection(-1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      openQuickResult();
    }
  });
  $('#quick-open-results').addEventListener('pointermove', (event) => {
    const item = event.target.closest('[data-quick-index]');
    if (!item) return;
    const index = Number(item.dataset.quickIndex);
    if (index !== state.quickIndex) {
      state.quickIndex = index;
      renderQuickOpen();
    }
  });
  $('#quick-open-dialog').addEventListener('click', (event) => {
    if (event.target === event.currentTarget) event.currentTarget.close();
  });
  $('#help-close').addEventListener('click', () => $('#help-dialog').close());
  $('#help-dialog').addEventListener('click', (event) => {
    if (event.target === event.currentTarget) event.currentTarget.close();
  });

  $('#sidebar-search-input').addEventListener('input', (event) => scheduleSidebarSearch(event.target.value));
  $('#sidebar-search-input').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') $('.search-result', $('#sidebar-search-results'))?.click();
    if (event.key === 'Escape') {
      event.target.value = '';
      runSidebarSearch('');
    }
  });
  $('#search-close').addEventListener('click', () => showLeftMode('files'));

  $('#read-mode').addEventListener('click', () => setViewMode('read'));
  $('#source-mode').addEventListener('click', () => setViewMode('source'));
  $('#status-source').addEventListener('click', toggleSourceMode);
  $('#nav-back').addEventListener('click', () => window.history.back());
  $('#nav-forward').addEventListener('click', () => window.history.forward());
  $('#print-note').addEventListener('click', printCurrentNote);
  $('#copy-note-link').addEventListener('click', async () => {
    const url = state.graphVisible ? new URL(noteUrl(state.current || DEFAULT_NOTE), window.location.origin).href : window.location.href;
    toast(await copyText(url) ? 'Lien copié dans le presse-papiers.' : 'Impossible de copier le lien.');
  });
  $('#error-home').addEventListener('click', () => navigateToNote(DEFAULT_NOTE));

  $('#outline-tab').addEventListener('click', () => showRightTab('outline'));
  $('#backlinks-tab').addEventListener('click', () => showRightTab('backlinks'));
  $('#content-viewport').addEventListener('scroll', () => {
    if (state.outlineFrame) return;
    state.outlineFrame = window.requestAnimationFrame(() => {
      state.outlineFrame = null;
      updateActiveOutline();
    });
  }, { passive: true });

  $('#graph-close').addEventListener('click', () => closeGraph());
  $('#graph-fit').addEventListener('click', () => state.graph?.fit());
  $('#graph-zoom-in').addEventListener('click', () => state.graph?.zoomIn());
  $('#graph-zoom-out').addEventListener('click', () => state.graph?.zoomOut());
  $('#graph-search-input').addEventListener('input', (event) => state.graph?.setFilter(event.target.value));
  window.addEventListener('resize', () => {
    if (!window.matchMedia('(max-width: 980px)').matches) closeMobilePanels();
  });
}

/* ---------- Routage et démarrage ---------- */
async function routeLocation() {
  const location = parseLocation();
  if (location.type === 'graph') {
    openGraph({ historyMode: 'none' });
    return;
  }
  if (location.type === 'note') {
    await navigateToNote(location.id, { heading: location.heading, historyMode: 'none' });
    return;
  }
  await navigateToNote(DEFAULT_NOTE, { historyMode: 'replace' });
}

async function init() {
  hydrateIcons();
  let initialTheme = 'dark';
  try {
    const savedTheme = localStorage.getItem(STORAGE.theme);
    if (savedTheme === 'light' || savedTheme === 'dark') initialTheme = savedTheme;
  } catch {
    // Le thème sombre reste la valeur par défaut.
  }
  applyTheme(initialTheme);
  bindEvents();
  showRightTab('outline');
  runSidebarSearch('');

  try {
    await loadVault();
    await routeLocation();
  } catch (error) {
    console.error(error);
    setApiStatus('offline', 'Serverless · hors ligne');
    showError('Le coffre n’a pas pu être chargé.', error.message);
  }
}

init();
