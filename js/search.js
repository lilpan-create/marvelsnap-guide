export function normalize(value) {
  return value.normalize('NFKC').toLocaleLowerCase('ko').trim();
}
const compact = value => normalize(value).replace(/[^\p{L}\p{N}]/gu, '');
const meaningful = value => value.length >= (/[\p{Script=Hangul}]/u.test(value) ? 2 : 3);

export function matches(guide, placements, categoryNames, query) {
  const fields = [
    guide.title, guide.description, guide.display?.title, guide.display?.description, guide.display?.context, ...guide.tags, ...(guide.aliases ?? []),
    ...guide.categories.map(id => categoryNames.get(id)),
    ...placements.flatMap(placement => [placement.title, placement.description])
  ].filter(value => typeof value === 'string');
  const text = normalize(fields.join(' '));
  const q = normalize(query);
  if (!q) return true;
  const terms = q.split(/\s+/u);
  const spacedInitialism = /^(?:[a-z]\s+){2,}[a-z]$/u.test(q);
  if (!spacedInitialism && terms.every(term => text.includes(term))) return true;
  // Ignore spacing and punctuation within each field. Never concatenate fields
  // for the compact fallback, which would introduce accidental cross-field hits.
  const compressed = fields.map(compact);
  const hasCompact = term => {
    const t = compact(term);
    return meaningful(t) && compressed.some(field => field.includes(t));
  };
  if (spacedInitialism) return hasCompact(q);
  return hasCompact(q) || terms.every(term => text.includes(term) || hasCompact(term));
}

// State shown alongside results; the query is inserted as text, not HTML.
export function searchContext(query, categoryName) {
  const q = query.trim();
  return [q && '검색어: ' + q, categoryName && '분류: ' + categoryName].filter(Boolean).join(' · ');
}
