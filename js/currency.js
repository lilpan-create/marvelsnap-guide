export const CURRENCIES = Object.freeze({ credit: '크레딧', gold: '골드', token: '토큰' });
export const FIELDS = Object.freeze(['days', 'balance', 'dailyIncome', 'dailyExpense', 'bonus', 'purchase']);
const LABELS = Object.freeze({
  days: '계산 기간', balance: '현재 보유', dailyIncome: '일일 획득',
  dailyExpense: '일일 사용', bonus: '추가 획득', purchase: '예정 구매·일회 지출',
});
const MAX_DAYS = 365;
const MAX_AMOUNT = 1_000_000_000;
const numberFormat = new Intl.NumberFormat('ko-KR');

export function emptyPlan() {
  return { days: '30', balance: '', dailyIncome: '', dailyExpense: '', bonus: '', purchase: '' };
}

function readWhole(raw, max, optional) {
  if (raw === '' && optional) return 0;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value >= 0 && value <= max ? value : null;
}

// Period totals only: no currency conversion, reward or price assumptions.
export function calculatePlan(raw) {
  const values = {};
  const invalid = [];
  for (const field of FIELDS) {
    const value = readWhole(raw?.[field], field === 'days' ? MAX_DAYS : MAX_AMOUNT, field !== 'days');
    if (value === null) invalid.push(field);
    else values[field] = value;
  }
  if (invalid.length) return { ok: false, invalid };
  const { days, balance, dailyIncome, dailyExpense, bonus, purchase } = values;
  const income = dailyIncome * days + bonus;
  const expense = dailyExpense * days + purchase;
  const net = balance + income - expense;
  return { ok: true, days, balance, income, expense, net, remaining: Math.max(0, net), shortfall: Math.max(0, -net) };
}

export function mountCalculator(doc) {
  const el = id => doc.getElementById(id);
  const form = el('resource-form');
  if (!form) return null;
  const selector = el('currency-select');
  const states = new Map(Object.keys(CURRENCIES).map(currency => [currency, emptyPlan()]));
  let active = 'credit';
  selector.value = active;
  const fields = Object.fromEntries(FIELDS.map(field => [field, el(field)]));
  const capture = () => Object.fromEntries(FIELDS.map(field => [field, fields[field].value]));
  const fill = plan => {
    for (const field of FIELDS) fields[field].value = plan[field];
  };
  // Use the same rendered output for the compact mobile summary and the
  // existing live region. The mirror has no separate live announcement.
  const mirror = {
    'calc-result-label': 'calc-mobile-label',
    'calc-result-value': 'calc-mobile-value',
    'calc-unit': 'calc-mobile-unit',
  };
  const set = (id, text) => {
    el(id).textContent = text;
    const compact = mirror[id] && el(mirror[id]);
    if (compact) compact.textContent = text;
  };
  const setResultState = state => {
    el('calc-total').dataset.state = state;
    const compact = el('calc-mobile-summary');
    if (compact) compact.dataset.state = state;
  };

  function render() {
    const plan = capture();
    states.set(active, plan);
    const result = calculatePlan(plan);
    const invalid = result.ok ? [] : result.invalid;
    for (const field of FIELDS) {
      if (invalid.includes(field)) fields[field].setAttribute('aria-invalid', 'true');
      else fields[field].removeAttribute('aria-invalid');
    }
    el('calc-error').hidden = result.ok;
    set('calc-error', result.ok ? '' : '입력값 확인: ' + invalid.map(field => LABELS[field]).join(', '));
    set('calc-unit', CURRENCIES[active]);
    if (!result.ok) {
      setResultState('invalid');
      set('calc-period', CURRENCIES[active]);
      set('calc-result-label', '입력값 확인 필요');
      for (const id of ['calc-result-value', 'calc-start', 'calc-income', 'calc-expense']) set(id, '—');
      set('calc-message', '유효한 값을 입력하면 계산 결과가 갱신됩니다.');
      return;
    }
    const short = result.shortfall > 0;
    setResultState(short ? 'shortfall' : 'balance');
    set('calc-period', numberFormat.format(result.days) + '일 · ' + CURRENCIES[active]);
    set('calc-result-label', short ? '예상 부족량' : '예상 잔액');
    set('calc-result-value', numberFormat.format(short ? result.shortfall : result.remaining));
    set('calc-start', numberFormat.format(result.balance));
    set('calc-income', numberFormat.format(result.income));
    set('calc-expense', numberFormat.format(result.expense));
    set('calc-message', short ? '기간 말 합계 기준으로 예정 지출에 재화가 부족합니다.' : '기간 말 합계 기준으로 예정 지출을 충당할 수 있습니다.');
  }

  for (const field of FIELDS) fields[field].addEventListener('input', render);
  selector.addEventListener('change', () => {
    if (!states.has(selector.value)) { selector.value = active; return; }
    states.set(active, capture());
    active = selector.value;
    fill(states.get(active));
    render();
  });
  el('calc-reset').addEventListener('click', () => {
    fill(emptyPlan());
    render();
  });
  form.addEventListener('submit', event => { event.preventDefault(); render(); });
  fill(states.get(active));
  render();
  form.hidden = false;
  return { render };
}

if (typeof document !== 'undefined') mountCalculator(document);
