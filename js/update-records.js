// Keep a single source of truth for the two notice types.
export function updateType(kind) {
  if (kind === '밸런스 조정 (OTA)' || kind === 'OTA') return 'ota';
  if (kind === '클라이언트 패치') return 'patch';
  return null;
}
export function selectUpdates(data, type) {
  if (!['ota', 'patch'].includes(type) || !Array.isArray(data?.entries)) {
    throw new Error('업데이트 자료 형식 오류');
  }
  return data.entries.filter(item => updateType(item.kind) === type)
    .sort((a, b) => b.date.localeCompare(a.date));
}
export function updateSourceLinks(data, type) {
  if (!Array.isArray(data?.links)) throw new Error('원문 링크 형식 오류');
  return data.links.filter(link => type === 'ota' || link.title !== '갤러리 OTA 기록');
}
