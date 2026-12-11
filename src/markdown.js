import { marked } from 'marked';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/common';
import { icon } from './icons.js';
import { stripEmojis } from './text.js';

const CALLOUT_ICONS = {
  note: 'note',
  info: 'info',
  tip: 'tip',
  hint: 'tip',
  success: 'success',
  check: 'success',
  done: 'success',
  warning: 'warning',
  caution: 'warning',
  attention: 'warning',
  danger: 'warning',
  error: 'warning',
  bug: 'warning',
  failure: 'warning',
  important: 'warning',
  example: 'example',
  abstract: 'abstract',
  summary: 'abstract',
  tldr: 'abstract',
  question: 'question',
  help: 'question',
  faq: 'question',
  quote: 'quote',
  cite: 'quote',
};

const CALLOUT_TITLES = {
  note: 'Note',
  info: 'Information',
  tip: 'Astuce',
  hint: 'Astuce',
  success: 'Succès',
  check: 'Vérifié',
  done: 'Terminé',
  warning: 'Attention',
  caution: 'Attention',
  attention: 'Attention',
  danger: 'Danger',
  error: 'Erreur',
  bug: 'Anomalie',
  failure: 'Échec',
  important: 'Important',
  example: 'Exemple',
  abstract: 'En bref',
  summary: 'Résumé',
  tldr: 'En bref',
  question: 'Question',
  help: 'Aide',
  faq: 'Questions fréquentes',
  quote: 'Citation',
  cite: 'Citation',
};

let renderContext = { resolveLink: null };
let headingSlugCounts = new Map();

const wikilinkExtension = {
  name: 'wikilink',
  level: 'inline',
  start(source) {
    const normal = source.indexOf('[[');
    const embedded = source.indexOf('![[');
    if (embedded < 0) return normal;
    if (normal < 0) return embedded;
    return Math.min(normal, embedded);
  },
  tokenizer(source) {
    const match = source.match(/^(!?)\[\[([^\]\n]+?)\]\]/);
    if (!match) return undefined;
    const [raw, embed, inner] = match;
    const pipeIndex = inner.indexOf('|');
    const display = pipeIndex >= 0 ? inner.slice(pipeIndex + 1).trim() : '';
    const linkTarget = pipeIndex >= 0 ? inner.slice(0, pipeIndex) : inner;
    const hashIndex = linkTarget.indexOf('#');
    const target = (hashIndex >= 0 ? linkTarget.slice(0, hashIndex) : linkTarget)
      .trim()
      .replace(/\.md$/i, '');
    const heading = hashIndex >= 0 ? linkTarget.slice(hashIndex + 1).trim() : '';
    return {
      type: 'wikilink',
      raw,
      target,
      heading,
      display,
      embed: Boolean(embed),
    };
  },
  renderer(token) {
    const context = renderContext;
    const target = token.target;
    const resolved = context.resolveLink ? context.resolveLink(target) : null;
    const label = token.display || target || token.heading || 'Note';
    const display = token.display || (token.heading && !target ? token.heading : label);
    const title = token.heading ? `${label} › ${token.heading}` : label;
    const base = `/note/${(resolved || target)
      .split('/')
      .map((part) => encodeURIComponent(part))
      .join('/')}`;
    const href = resolved ? `${base}${token.heading ? `#${encodeURIComponent(token.heading)}` : ''}` : '#';

    return `<a href="${escapeHtml(href)}" class="internal-link${resolved ? '' : ' unresolved'}" data-note-target="${escapeHtml(target)}" data-note-heading="${escapeHtml(token.heading)}"${resolved ? ` data-note="${escapeHtml(resolved)}"` : ''} title="${escapeHtml(resolved ? title : `${title} — note introuvable`)}">${escapeHtml(display)}</a>`;
  },
};

marked.use({ extensions: [wikilinkExtension] });

const renderer = new marked.Renderer();

renderer.heading = function heading(text, level, raw) {
  const clean = stripInline(raw);
  const base = slugify(clean);
  const count = headingSlugCounts.get(base) || 0;
  headingSlugCounts.set(base, count + 1);
  const slug = count === 0 ? base : `${base}-${count}`;
  return `<h${level} id="${escapeHtml(slug)}" data-heading="${escapeHtml(clean)}"><a class="heading-anchor" href="#${escapeHtml(slug)}" aria-label="Lien vers cette section">#</a>${text}</h${level}>`;
};

renderer.link = function link(href, title, text) {
  const external = /^https?:\/\//i.test(href);
  const titleAttribute = title ? ` title="${escapeHtml(title)}"` : '';
  return `<a href="${escapeHtml(href)}" class="${external ? 'external-link' : ''}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}${titleAttribute}>${text}</a>`;
};

renderer.code = function code(source, info) {
  const language = (info || '').trim().split(/\s+/)[0].toLowerCase();
  if (language === 'mermaid') {
    return `<div class="mermaid-block"><pre class="mermaid">${escapeHtml(source)}</pre></div>`;
  }
  const label = language ? language.toUpperCase() : 'TEXTE';
  let highlighted = escapeHtml(source);
  if (language && hljs.getLanguage(language)) {
    try {
      highlighted = hljs.highlight(source, { language, ignoreIllegals: true }).value;
    } catch {
      // Le texte échappé reste affiché si la coloration échoue.
    }
  }
  return `<div class="code-block"><div class="code-block-header"><span>${escapeHtml(label)}</span><button class="copy-code-button" type="button" aria-label="Copier ce bloc de code">${icon('copy')}<span>Copier</span></button></div><pre><code class="hljs${language ? ` language-${escapeHtml(language)}` : ''}">${highlighted}</code></pre></div>`;
};

renderer.image = function image(href, title, text) {
  return `<img src="${escapeHtml(href)}" alt="${escapeHtml(text || '')}"${title ? ` title="${escapeHtml(title)}"` : ''} loading="lazy">`;
};

renderer.checkbox = function checkbox(checked) {
  return `<input type="checkbox"${checked ? ' checked' : ''} data-task-checkbox>`;
};

marked.setOptions({
  renderer,
  gfm: true,
  breaks: false,
  pedantic: false,
});

export function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[character]));
}

export function stripInline(value = '') {
  return String(value)
    .replace(/<[^>]+>/g, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g, (_, target, alias) => alias || target)
    .replace(/[*_~`]/g, '')
    .trim();
}

export function slugify(value = '') {
  return stripInline(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[^\p{Letter}\p{Number}\s_-]/gu, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function preprocess(source) {
  return stripEmojis(String(source))
    .replace(/^\uFEFF/, '')
    .replace(/%%[\s\S]*?%%/g, '')
    .replace(/==([^=\n]+)==/g, '<mark>$1</mark>');
}

function transformCallouts(container) {
  for (const blockquote of Array.from(container.querySelectorAll('blockquote'))) {
    if (blockquote.closest('.callout-content')) continue;
    const firstParagraph = blockquote.firstElementChild;
    if (!firstParagraph || firstParagraph.tagName !== 'P') continue;
    const firstText = firstParagraph.firstChild;
    if (!firstText || firstText.nodeType !== Node.TEXT_NODE) continue;

    const marker = firstText.nodeValue.match(/^\s*\[!([\w-]+)\]([+-]?)[ \t]*(.*?)(?:\n|$)/);
    if (!marker) continue;

    const type = marker[1].toLowerCase();
    const fold = marker[2];
    const firstLineTitle = marker[3].trim();
    const remainder = firstText.nodeValue.slice(marker[0].length);
    firstText.nodeValue = remainder;
    if (firstParagraph.textContent.trim() === '' && !firstParagraph.querySelector('img, code, a')) {
      firstParagraph.remove();
    }

    const callout = document.createElement('section');
    callout.className = 'callout';
    callout.dataset.callout = type;

    const title = document.createElement('div');
    title.className = 'callout-title';
    title.innerHTML = `<span class="callout-icon">${icon(CALLOUT_ICONS[type] || 'note')}</span><span class="callout-title-inner">${escapeHtml(firstLineTitle || CALLOUT_TITLES[type] || type)}</span>${fold ? `<button class="callout-fold" type="button" aria-label="Replier ou déplier">${fold === '-' ? '▸' : '▾'}</button>` : ''}`;

    const content = document.createElement('div');
    content.className = 'callout-content';
    while (blockquote.firstChild) content.appendChild(blockquote.firstChild);

    if (fold) {
      const details = document.createElement('details');
      details.open = fold !== '-';
      details.append(title, content);
      callout.append(details);
      if (fold === '-') callout.classList.add('is-collapsed');
    } else {
      callout.append(title, content);
    }

    blockquote.replaceWith(callout);
  }
}

function decorateTables(container) {
  for (const table of Array.from(container.querySelectorAll('table'))) {
    if (table.parentElement?.classList.contains('table-wrapper')) continue;
    const wrapper = document.createElement('div');
    wrapper.className = 'table-wrapper';
    table.before(wrapper);
    wrapper.append(table);
  }
}

function decorateTasks(container) {
  for (const checkbox of Array.from(container.querySelectorAll('input[type="checkbox"][data-task-checkbox]'))) {
    checkbox.disabled = false;
    checkbox.dataset.taskCheckbox = '';
    const item = checkbox.closest('li');
    if (item) {
      item.classList.add('task-list-item');
      item.classList.toggle('is-checked', checkbox.checked);
      checkbox.addEventListener('change', () => item.classList.toggle('is-checked', checkbox.checked));
    }
  }
}

function decorateCode(container) {
  for (const block of Array.from(container.querySelectorAll('.code-block'))) {
    const button = block.querySelector('.copy-code-button');
    const code = block.querySelector('pre code');
    if (!button || !code) continue;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(code.textContent || '');
        const label = button.querySelector('span');
        if (label) {
          label.textContent = 'Copié';
          window.setTimeout(() => { label.textContent = 'Copier'; }, 1400);
        }
      } catch {
        selectElementText(code);
      }
    });
  }
}

export function selectElementText(element) {
  const range = document.createRange();
  range.selectNodeContents(element);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

export function renderMarkdown(source, options = {}) {
  renderContext = { resolveLink: options.resolveLink || (() => null) };
  headingSlugCounts = new Map();
  const rawHtml = marked.parse(preprocess(source));
  const cleanHtml = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    ADD_TAGS: ['mark', 'details', 'summary'],
    ADD_ATTR: ['target', 'data-note', 'data-note-target', 'data-note-heading', 'data-task-checkbox', 'data-heading'],
    FORBID_TAGS: ['style', 'form', 'iframe', 'object', 'embed', 'script'],
    FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick'],
    ALLOW_DATA_ATTR: true,
  });

  const holder = document.createElement('div');
  holder.innerHTML = cleanHtml;
  transformCallouts(holder);
  decorateTables(holder);
  decorateTasks(holder);
  decorateCode(holder);

  const headings = Array.from(holder.querySelectorAll('h1, h2, h3, h4, h5, h6')).map((heading) => ({
    depth: Number(heading.tagName.slice(1)),
    text: heading.dataset.heading || heading.textContent.replace(/^#/, '').trim(),
    slug: heading.id,
    element: heading,
  }));

  return { html: holder.innerHTML, headings };
}

export async function renderMermaid(container, theme = 'dark') {
  const diagrams = Array.from(container.querySelectorAll('.mermaid:not([data-rendered])'));
  if (!diagrams.length) return;

  let mermaid;
  try {
    mermaid = (await import('mermaid')).default;
  } catch (error) {
    console.error('Mermaid:', error);
    for (const diagram of diagrams) showMermaidError(diagram, 'La bibliothèque de diagrammes n’a pas pu être chargée.');
    return;
  }

  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: theme === 'dark' ? 'dark' : 'default',
    fontFamily: '"Segoe UI", system-ui, sans-serif',
    themeVariables: theme === 'dark'
      ? {
          background: '#252525',
          primaryColor: '#302f3c',
          primaryTextColor: '#dcddde',
          primaryBorderColor: '#8f7bf5',
          secondaryColor: '#2c2c2c',
          secondaryTextColor: '#dcddde',
          secondaryBorderColor: '#555555',
          tertiaryColor: '#222222',
          tertiaryTextColor: '#a3a3a3',
          tertiaryBorderColor: '#444444',
          lineColor: '#8b8b8b',
          textColor: '#dcddde',
          mainBkg: '#302f3c',
          nodeBorder: '#8f7bf5',
          clusterBkg: '#252525',
          clusterBorder: '#4b4b4b',
          edgeLabelBackground: '#1e1e1e',
          fontSize: '14px',
        }
      : {
          background: '#f8f7f5',
          primaryColor: '#eee9ff',
          primaryTextColor: '#2e2e2e',
          primaryBorderColor: '#6f5bd6',
          secondaryColor: '#f4f4f2',
          secondaryTextColor: '#2e2e2e',
          secondaryBorderColor: '#bbbbbb',
          tertiaryColor: '#ffffff',
          tertiaryTextColor: '#555555',
          tertiaryBorderColor: '#d5d5d5',
          lineColor: '#777777',
          textColor: '#2e2e2e',
          mainBkg: '#eee9ff',
          nodeBorder: '#6f5bd6',
          clusterBkg: '#f8f7f5',
          clusterBorder: '#cccccc',
          edgeLabelBackground: '#ffffff',
          fontSize: '14px',
        },
    flowchart: { htmlLabels: true, useMaxWidth: true, curve: 'basis' },
    sequence: { useMaxWidth: true },
  });

  let index = 0;
  for (const diagram of diagrams) {
    const source = diagram.textContent || '';
    const id = `atlas-mermaid-${Date.now()}-${index += 1}`;
    try {
      const { svg } = await mermaid.render(id, source);
      diagram.innerHTML = svg;
      diagram.dataset.rendered = 'true';
      diagram.removeAttribute('data-processed');
    } catch (error) {
      console.error('Diagramme Mermaid invalide:', error);
      showMermaidError(diagram, 'Ce diagramme n’a pas pu être rendu.');
    }
  }
}

function showMermaidError(diagram, message) {
  diagram.dataset.rendered = 'true';
  const wrapper = diagram.closest('.mermaid-block') || diagram;
  const error = document.createElement('div');
  error.className = 'mermaid-error';
  error.textContent = `${message}\n\n${diagram.textContent}`;
  wrapper.append(error);
}
