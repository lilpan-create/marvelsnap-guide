export function normalize(value) {
  return value.normalize('NFKC').toLocaleLowerCase('ko').trim();
}

export function matches(guide, placements, categoryNames, query) {
  const text = normalize([
    guide.title, guide.description, ...guide.tags, ...(guide.aliases ?? []),
    ...guide.categories.map(id => categoryNames.get(id)),
    ...placements.flatMap(placement => [placement.title, placement.description])
  ].join(' '));
  return normalize(query).split(/\s+/u).every(term => text.includes(term));
}
