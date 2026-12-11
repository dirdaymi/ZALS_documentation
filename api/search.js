import {
  getQuery,
  getVault,
  methodNotAllowed,
  normalizeText,
  publicNote,
  sendJson,
  stripMarkdown,
} from './_lib/vault.js';

function parseTerms(query) {
  const terms = [];
  let tag = null;
  for (const match of query.matchAll(/"([^"]+)"|(\S+)/g)) {
    const raw = (match[1] || match[2] || '').trim();
    if (!raw) continue;
    const tagMatch = raw.match(/^(?:tag:|#)(.+)$/i);
    if (tagMatch) {
      tag = normalizeText(tagMatch[1]);
      continue;
    }
    terms.push({ raw, normalized: normalizeText(raw) });
  }
  return { terms, tag };
}

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let index = haystack.indexOf(needle);
  while (index !== -1 && count < 20) {
    count += 1;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return count;
}

function makeSnippet(note, terms) {
  const lines = note.content.split(/\r?\n/);
  let fence = false;
  let fallback = '';
  for (const line of lines) {
    if (/^\s*(`{3,}|~{3,})/.test(line)) {
      fence = !fence;
      continue;
    }
    const clean = stripMarkdown(line.replace(/^#{1,6}\s+/, '')).trim();
    if (!clean) continue;
    if (!fallback) fallback = clean;
    const normalized = normalizeText(clean);
    if (terms.some((term) => normalized.includes(term.normalized))) {
      if (clean.length <= 220) return clean;
      const position = Math.max(
        0,
        Math.min(...terms.map((term) => {
          const found = normalized.indexOf(term.normalized);
          return found < 0 ? Infinity : found;
        })),
      );
      const start = Math.max(0, Math.min(position - 70, clean.length - 200));
      return `${start > 0 ? '… ' : ''}${clean.slice(start, start + 200).trim()}${start + 200 < clean.length ? ' …' : ''}`;
    }
  }
  return note.excerpt || fallback.slice(0, 200);
}

export function searchVault(vault, rawQuery) {
  const query = rawQuery.trim().slice(0, 120);
  if (!query) return { query, total: 0, results: [] };
  const { terms, tag } = parseTerms(query);
  if (!terms.length && !tag) return { query, total: 0, results: [] };

  const results = [];
  for (const note of vault.notes) {
    const frontmatterTags = Array.isArray(note.frontmatter.tags)
      ? note.frontmatter.tags.map((value) => normalizeText(String(value)))
      : [];
    if (tag && !frontmatterTags.some((value) => value === tag || value.includes(tag))) continue;

    const normalizedTitle = normalizeText(note.title);
    const normalizedName = normalizeText(note.name);
    const normalizedPath = normalizeText(note.path);
    const normalizedHeadings = note.headings.map((heading) => normalizeText(heading.text)).join(' ');
    const normalizedBody = normalizeText(note.content);
    let score = 0;
    let matches = 0;
    let allTermsMatch = true;

    for (const term of terms) {
      const inTitle = normalizedTitle.includes(term.normalized);
      const inName = normalizedName.includes(term.normalized);
      const inPath = normalizedPath.includes(term.normalized);
      const inHeadings = normalizedHeadings.includes(term.normalized);
      const occurrences = countOccurrences(normalizedBody, term.normalized);
      matches += occurrences + (inTitle ? 1 : 0) + (inHeadings ? 1 : 0);

      if (!inTitle && !inName && !inPath && !inHeadings && !occurrences) {
        allTermsMatch = false;
        break;
      }
      if (normalizedTitle === term.normalized) score += 60;
      else if (inTitle) score += 28;
      else if (inName) score += 22;
      else if (inPath) score += 11;
      if (inHeadings) score += 8;
      score += Math.min(occurrences, 12) * 2;
    }

    if (!allTermsMatch) continue;
    score += note.links.length + Math.min(note.words / 250, 3);

    results.push({
      ...publicNote(note),
      score,
      snippet: makeSnippet(note, terms),
      matches,
    });
  }

  results.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'fr'));
  return {
    query,
    total: results.length,
    results: results.slice(0, 30),
  };
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res);
  const query = getQuery(req, 'q').slice(0, 120);

  try {
    const vault = await getVault();
    sendJson(res, 200, searchVault(vault, query), 'public, s-maxage=300, stale-while-revalidate=3600');
  } catch (error) {
    console.error('api/search:', error);
    sendJson(res, 500, { error: 'La recherche est momentanément indisponible.' });
  }
}
