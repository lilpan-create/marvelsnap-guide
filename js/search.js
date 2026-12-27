export function normalize(value) {
  return value.normalize('NFKC').toLocaleLowerCase('ko').trim();
}
const compact = value => normalize(value).replace(/[^\p{L}\p{N}]/gu, '');
const meaningful = value => value.length >= (/[\p{Script=Hangul}]/u.test(value) ? 2 : 3);

export function matches(guide, placements, categoryNames, query) {
  const fields = [
    guide.title, guide.description, guide.display?.title, guide.display?.description, guide.display?.context, guide.display?.preview, ...guide.tags, ...(guide.aliases ?? []),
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

// Use a single set of matching IDs for both the results and the filter counts.
// In the default view, the total includes placements; searching deduplicates it.
export function filterGuideResults(catalog, placementsByGuide, categoryNames, query, selected) {
  const q = query.trim();
  const matching = q ? catalog.guides.filter(guide =>
    matches(guide, placementsByGuide.get(guide.id), categoryNames, q)
  ) : catalog.guides;
  const ids = new Set(matching.map(guide => guide.id));
  const placements = catalog.placements.filter(item => ids.has(item.id));
  const counts = new Map([['', q ? matching.length : placements.length]]);
  for (const { category } of placements) counts.set(category, (counts.get(category) ?? 0) + 1);
  const shown = selected ? placements.filter(item => item.category === selected)
    : q ? matching : placements;
  return { shown, counts };
}

// Only offer recovery when a non-empty query has no results in the current view.
export function searchRecovery(query, selected, shownCount, allCount) {
  if (!query.trim() || shownCount > 0) return null;
  if (selected && allCount > 0) return {
    action: 'all',
    count: '선택한 분류에 검색 결과가 없습니다.',
    label: '전체 분류에서 ' + allCount + '건 보기'
  };
  return {
    action: 'edit',
    count: '전체 분류에 검색 결과가 없습니다.',
    label: '검색어 수정'
  };
}
