// The schedule belongs to the Updates section, but its rows distinguish
// event/mode and reward/shop functions without changing the recorded data.
const MODE_KINDS = new Set(['게임 모드', '미니 이벤트', '대회']);
const ECONOMY_KINDS = new Set(['상점', '앨범·상점', '이벤트 상점', '출석 보상', '보상']);

export function scheduleTone(kind) {
  if (MODE_KINDS.has(kind)) return 'modes';
  if (ECONOMY_KINDS.has(kind)) return 'economy';
  return 'updates';
}
