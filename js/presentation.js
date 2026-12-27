// A presentation is a separate, optional site-facing label. The stored source
// title, placement labels and URLs always remain the canonical reference.
function nonempty(value, fallback) {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

export function guideDisplay(guide, placement = guide) {
  const originalTitle = placement?.title ?? guide?.title ?? '';
  const originalDescription = placement?.description ?? guide?.description ?? '';
  const display = guide?.display;
  return {
    title: nonempty(display?.title, originalTitle),
    description: nonempty(display?.description, originalDescription),
    context: nonempty(display?.context, ''),
    preview: nonempty(display?.preview, ''),
    originalTitle
  };
}
