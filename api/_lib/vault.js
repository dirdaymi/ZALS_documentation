import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

const ROOT = process.cwd();
const INDEX_FILE = '00-INDEX.md';
const VAULT_FOLDERS = [
  '01-Architecture',
  '02-Playbook',
  '03-Equipe-et-depot',
  '04-Rapport-audit',
  '99-Annexes',
];
const MAX_FILE_BYTES = 2 * 1024 * 1024;

let vaultCache = null;
let loadingPromise = null;

export function toPosix(value) {
  return value.split(path.sep).join('/');
}

export function stripMarkdown(value = '') {
  return String(value)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g, (_, target, alias) => alias || target)
    .replace(/<[^>]+>/g, ' ')
    .replace(/[*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeText(value = '') {
  return String(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/\s+/g, ' ')
    .trim();
}

export function slugifyHeading(value = '') {
  return normalizeText(stripMarkdown(value))
    .replace(/[^\p{Letter}\p{Number}\s_-]/gu, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function extractHeadings(markdown = '') {
  const headings = [];
  let fence = null;
  for (const line of markdown.split(/\r?\n/)) {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      if (!fence) fence = fenceMatch[1][0];
      else if (fenceMatch[1][0] === fence) fence = null;
      continue;
    }
    if (fence) continue;
    const match = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (!match) continue;
    const text = stripMarkdown(match[2]);
    headings.push({ depth: match[1].length, text, slug: slugifyHeading(text) });
  }
  return headings;
}

export function extractLinks(markdown = '') {
  const withoutFences = markdown.replace(/```[\s\S]*?```/g, '').replace(/~~~[\s\S]*?~~~/g, '');
  const withoutInlineCode = withoutFences.replace(/`[^`\n]*`/g, '');
  const links = [];
  const seen = new Set();
  for (const match of withoutInlineCode.matchAll(/!?\[\[([^\]\n]+)\]\]/g)) {
    const rawTarget = match[1].split('|')[0].split('#')[0].trim().replace(/\\/g, '/');
    const target = rawTarget.replace(/\.md$/i, '').replace(/^\.\//, '');
    if (!target || seen.has(target)) continue;
    seen.add(target);
    links.push(target);
  }
  return links;
}

export function countWords(markdown = '') {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g, (_, target, alias) => alias || target)
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#>*_~`|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return plain ? plain.split(' ').length : 0;
}

function normalizeFrontmatter(data = {}) {
  const output = {};
  for (const [key, value] of Object.entries(data)) {
    if (value instanceof Date && !Number.isNaN(value.valueOf())) {
      output[key] = value.toISOString().slice(0, 10);
    } else if (Array.isArray(value)) {
      output[key] = value.map((item) => (item instanceof Date ? item.toISOString().slice(0, 10) : item));
    } else if (value && typeof value === 'object') {
      output[key] = normalizeFrontmatter(value);
    } else {
      output[key] = value;
    }
  }
  return output;
}

function firstHeading(markdown = '') {
  let fence = false;
  for (const line of markdown.split(/\r?\n/)) {
    if (/^\s*(`{3,}|~{3,})/.test(line)) {
      fence = !fence;
      continue;
    }
    if (!fence) {
      const match = line.match(/^#\s+(.+?)\s*#*\s*$/);
      if (match) return stripMarkdown(match[1]);
    }
  }
  return '';
}

function excerptOf(markdown = '') {
  const prose = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/^---[\s\S]*?---/g, ' ')
    .replace(/^#{1,6}\s+.*$/gm, ' ')
    .replace(/\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g, (_, target, alias) => alias || target)
    .replace(/[>*_|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return prose.slice(0, 190);
}

async function readNote(absolutePath, id) {
  const rawFile = await readFile(absolutePath, 'utf8');
  if (Buffer.byteLength(rawFile, 'utf8') > MAX_FILE_BYTES) {
    throw new Error(`Le fichier ${id}.md dépasse la taille autorisée.`);
  }
  const source = rawFile.replace(/^\uFEFF/, '');
  const parsed = matter(source);
  const content = parsed.content.replace(/^\s+/, '');
  const name = path.posix.basename(id);
  const folder = path.posix.dirname(id) === '.' ? '' : path.posix.dirname(id);
  const frontmatter = normalizeFrontmatter(parsed.data);
  const headings = extractHeadings(content);
  const links = extractLinks(content);
  const title = firstHeading(content) || String(frontmatter.titre || name);

  return {
    id,
    path: `${id}.md`,
    name,
    folder,
    title,
    frontmatter,
    headings,
    links,
    words: countWords(content),
    excerpt: excerptOf(content),
    content,
    raw: source,
  };
}

async function listMarkdownFiles(absoluteDir) {
  const entries = await readdir(absoluteDir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const fullPath = path.join(absoluteDir, entry.name);
    if (entry.isDirectory()) {
      const nested = await listMarkdownFiles(fullPath);
      files.push(...nested);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
      files.push(fullPath);
    }
  }
  return files;
}

async function scanVault() {
  const files = [];
  const indexFile = path.join(ROOT, INDEX_FILE);
  if (existsSync(indexFile)) files.push(indexFile);

  for (const folder of VAULT_FOLDERS) {
    const absoluteFolder = path.join(ROOT, folder);
    if (existsSync(absoluteFolder)) {
      const markdownFiles = await listMarkdownFiles(absoluteFolder);
      files.push(...markdownFiles.sort((a, b) => a.localeCompare(b, 'fr')));
    }
  }

  const seen = new Set();
  const notes = [];
  for (const absolutePath of files) {
    const id = toPosix(path.relative(ROOT, absolutePath)).replace(/\.md$/i, '');
    if (seen.has(id)) continue;
    seen.add(id);
    notes.push(await readNote(absolutePath, id));
  }

  const stems = new Map();
  for (const note of notes) {
    stems.set(normalizeText(note.name), note.id);
    stems.set(normalizeText(note.id), note.id);
  }

  return {
    name: 'ZALS-AtlasLog',
    count: notes.length,
    notes,
    stems,
  };
}

export async function getVault() {
  if (vaultCache) return vaultCache;
  if (!loadingPromise) {
    loadingPromise = scanVault()
      .then((vault) => {
        vaultCache = vault;
        return vault;
      })
      .finally(() => {
        loadingPromise = null;
      });
  }
  return loadingPromise;
}

export function resolveNoteId(vault, value = '') {
  const cleaned = String(value)
    .trim()
    .replace(/\\/g, '/')
    .replace(/\.md$/i, '')
    .replace(/^\/+/, '');
  if (!cleaned || cleaned.includes('../') || cleaned.includes('\0')) return null;
  const normalized = normalizeText(cleaned);
  if (vault.stems.has(normalized)) return vault.stems.get(normalized);
  const exact = vault.notes.find((note) => normalizeText(note.path) === normalizeText(cleaned));
  return exact ? exact.id : null;
}

export function publicNote(note) {
  if (!note) return null;
  const { content, raw, ...metadata } = note;
  return metadata;
}

export function fullNote(note) {
  if (!note) return null;
  const { stems, ...rest } = note;
  return rest;
}

export function getQuery(req, key) {
  if (req.query && req.query[key] !== undefined) {
    return Array.isArray(req.query[key]) ? req.query[key][0] : String(req.query[key]);
  }
  try {
    return new URL(req.url || '/', 'http://localhost').searchParams.get(key) || '';
  } catch {
    return '';
  }
}

export function sendJson(res, status, payload, cacheControl = 'no-store') {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cacheControl);
  res.end(JSON.stringify(payload));
}

export function methodNotAllowed(res) {
  res.setHeader('Allow', 'GET');
  sendJson(res, 405, { error: 'Méthode non autorisée. Utilisez GET.' });
}
