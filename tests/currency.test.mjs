import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CURRENCIES, FIELDS, calculatePlan, emptyPlan, mountCalculator } from '../js/currency.js';

const plan = overrides => ({ ...emptyPlan(), ...overrides });

test('default period and blank optional inputs are explicit zeros', () => {
  assert.deepEqual(calculatePlan(emptyPlan()), {
    ok: true, days: 30, balance: 0, income: 0, expense: 0, net: 0, remaining: 0, shortfall: 0
  });
});
test('income, expenses, one-time amounts, and purchase are included exactly once', () => {
  assert.deepEqual(calculatePlan(plan({
    days:'30', balance:'1000', dailyIncome:'175', dailyExpense:'25', bonus:'500', purchase:'4000'
  })), {ok:true,days:30,balance:1000,income:5750,expense:4750,net:2000,remaining:2000,shortfall:0});
});
test('shortfall does not masquerade as a negative account balance', () => {
  assert.deepEqual(calculatePlan(plan({days:'7',balance:'500',dailyIncome:'20',dailyExpense:'100',purchase:'2000'})),
    {ok:true,days:7,balance:500,income:140,expense:2700,net:-2060,remaining:0,shortfall:2060});
});
test('zero-day plan includes only current balance and one-time amounts', () => {
  const result = calculatePlan(plan({days:'0',balance:'2000',dailyIncome:'999',dailyExpense:'999',bonus:'100',purchase:'600'}));
  assert.equal(result.income,100); assert.equal(result.expense,600); assert.equal(result.remaining,1500);
});
test('exact purchase balance is not labeled as a shortfall', () => {
  const result = calculatePlan(plan({days:'10',balance:'100',dailyIncome:'10',purchase:'200'}));
  assert.equal(result.remaining,0); assert.equal(result.shortfall,0);
});
test('maximum allowed amounts and duration remain exact safe integers', () => {
  const p = plan(Object.fromEntries(FIELDS.map(k=>[k,k==='days'?'365':'1000000000'])));
  const r = calculatePlan(p);
  assert.equal(r.income,366_000_000_000);
  assert.equal(r.expense,366_000_000_000);
  assert.equal(r.remaining,1_000_000_000);
  assert.ok(Number.isSafeInteger(r.net));
});
test('invalid duration cannot be silently coerced', () => {
  for (const days of ['', '-1', '366', '1.5', '1e2', ' 7 ', '１２', 'NaN']) {
    assert.deepEqual(calculatePlan(plan({days})), {ok:false,invalid:['days']}, days);
  }
});
test('invalid numeric inputs are rejected including decimal, comma, exponent and overflow', () => {
  for (const value of ['-1','1.25','1,000','1e6','1e999','1000000001','999999999999999999999','+1','a',' 1 ',null,undefined]) {
    assert.deepEqual(calculatePlan(plan({balance:value})), {ok:false,invalid:['balance']}, String(value));
  }
});
test('all invalid fields reported and valid numbers with leading zeros accepted', () => {
  assert.deepEqual(calculatePlan(plan({days:'366',dailyIncome:'NaN',purchase:'-5'})),
    {ok:false,invalid:['days','dailyIncome','purchase']});
  assert.equal(calculatePlan(plan({days:'007',dailyIncome:'0001'})).income,7);
});

function fakeDOM() {
  const ids = ['resource-form','currency-select','calc-reset','calc-error','calc-total','calc-unit',
    'calc-period','calc-result-label','calc-result-value','calc-start','calc-income','calc-expense',
    'calc-message','calc-mobile-summary','calc-mobile-label','calc-mobile-value','calc-mobile-unit',...FIELDS];
  const els = Object.fromEntries(ids.map(id=>[id,{
    id,value:'',textContent:'',hidden:false,dataset:{},attrs:{},events:{},
    addEventListener(name,func){this.events[name]=func;},
    setAttribute(key,value){this.attrs[key]=value;},
    removeAttribute(key){delete this.attrs[key];},
    emit(name,ev={}){this.events[name]?.(ev);}
  }]));
  const doc = {getElementById:id=>els[id]??null};
  mountCalculator(doc);
  const input = (id,value) => {els[id].value=value;els[id].emit('input');};
  const choose = value => {els['currency-select'].value=value;els['currency-select'].emit('change');};
  return {els,input,choose};
}
test('calculator mounts, updates totals in real time, and formats Korean numeric values',()=>{
  const {els,input}=fakeDOM();
  assert.equal(els['resource-form'].hidden,false);
  assert.equal(els['calc-period'].textContent,'30일 · 크레딧');
  input('balance','1000'); input('dailyIncome','175'); input('dailyExpense','25'); input('bonus','500'); input('purchase','4000');
  assert.equal(els['calc-result-value'].textContent,'2,000');
  assert.equal(els['calc-income'].textContent,'5,750');
  assert.equal(els['calc-expense'].textContent,'4,750');
  assert.equal(els['calc-total'].dataset.state,'balance');
});
test('currency switching retains independent drafts; reset affects only current currency',()=>{
  const {els,input,choose}=fakeDOM();
  assert.deepEqual(Object.keys(CURRENCIES),['credit','gold','token']);
  input('balance','100'); input('days','7');
  choose('gold'); assert.equal(els.balance.value,'');assert.equal(els.days.value,'30'); input('balance','400');
  choose('token'); input('balance','5'); input('purchase','10');
  assert.equal(els['calc-result-label'].textContent,'예상 부족량');
  assert.equal(els['calc-result-value'].textContent,'5');
  els['calc-reset'].emit('click'); assert.equal(els.balance.value,'');
  choose('gold');assert.equal(els.balance.value,'400');assert.equal(els['calc-unit'].textContent,'골드');
  choose('credit');assert.equal(els.balance.value,'100');assert.equal(els.days.value,'7');
});
test('invalid input clears old totals and recovery removes error state',()=>{
  const {els,input}=fakeDOM();
  input('balance','100');
  assert.equal(els['calc-result-value'].textContent,'100');
  input('days','366');
  assert.equal(els['calc-error'].hidden,false);assert.equal(els.days.attrs['aria-invalid'],'true');
  for(const id of ['calc-result-value','calc-start','calc-income','calc-expense'])assert.equal(els[id].textContent,'—');
  input('days','1');assert.equal(els['calc-error'].hidden,true);assert.equal(els.days.attrs['aria-invalid'],undefined);
  assert.equal(els['calc-result-value'].textContent,'100');
});
test('form submit prevents navigation, unknown currency cannot replace tracked state',()=>{
  const {els,choose}=fakeDOM();
  let prevented=false;els['resource-form'].emit('submit',{preventDefault(){prevented=true;}});
  assert.equal(prevented,true);
  choose('unknown');assert.equal(els['currency-select'].value,'credit');
});
test('mobile summary mirrors live result and currency for balance, shortfall, errors, switch and reset',()=>{
  const {els,input,choose}=fakeDOM();
  const verify=()=>{
    for (const [original,compact] of [
      ['calc-result-label','calc-mobile-label'],
      ['calc-result-value','calc-mobile-value'],
      ['calc-unit','calc-mobile-unit']
    ]) assert.equal(els[compact].textContent,els[original].textContent);
    assert.equal(els['calc-mobile-summary'].dataset.state,els['calc-total'].dataset.state);
  };
  verify();
  input('balance','1000');input('dailyIncome','175');input('dailyExpense','25');input('bonus','500');input('purchase','4000');
  verify();assert.equal(els['calc-mobile-value'].textContent,'2,000');
  choose('gold');input('days','7');input('balance','500');input('dailyIncome','20');input('dailyExpense','100');input('purchase','2000');
  verify();assert.equal(els['calc-mobile-value'].textContent,'2,060');assert.equal(els['calc-mobile-label'].textContent,'예상 부족량');
  input('days','366');verify();assert.equal(els['calc-mobile-value'].textContent,'—');
  input('days','7');verify();assert.equal(els['calc-mobile-value'].textContent,'2,060');
  choose('token');input('balance','900');verify();els['calc-reset'].emit('click');verify();assert.equal(els['calc-mobile-value'].textContent,'0');
  choose('credit');verify();assert.equal(els['calc-mobile-value'].textContent,'2,000');
  choose('gold');verify();assert.equal(els['calc-mobile-value'].textContent,'2,060');
});
test('mobile summary is visual-only, has an accessible detail link and is hidden on desktop',()=>{
  const page=readFileSync(new URL('../currency.html',import.meta.url),'utf8');
  const css=readFileSync(new URL('../css/currency.css',import.meta.url),'utf8');
  assert.match(page,/id="calc-mobile-summary" class="calc-mobile-summary"/);
  assert.match(page,/class="calc-mobile-copy" aria-hidden="true"/);
  assert.match(page,/href="#result-title" aria-label="계산 상세 결과로 이동"/);
  assert.match(page,/id="calc-total" aria-live="polite" aria-atomic="true"/);
  assert.equal((page.match(/aria-live=/g)||[]).length,1);
  assert.match(css,/\.calc-mobile-summary \{ display: none; \}/);
  assert.match(css,/@media \(max-width: 46rem\) \{\s*\.calculator \.calc-mobile-summary \{[\s\S]*?position: sticky;/);
  assert.match(css,/:where\(\.calculator\) #resource-form :is\(input,select,button\), :where\(\.calculator\) #result-title \{ scroll-margin-block-start:6rem; \}/);
});
test('homepage link and calculator controls, resources and verification frames exist',()=>{
  const home=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const page=readFileSync(new URL('../currency.html',import.meta.url),'utf8');
  const viewport=readFileSync(new URL('./currency-viewport.html',import.meta.url),'utf8');
  assert.ok(page.includes('<form id="resource-form" novalidate hidden>'));
  assert.match(home,/href="\.\/currency\.html\?v=dev" data-tone="economy" class="ui-card directory-card">[^]*?<strong>재화 계산기<\/strong>/);
  for(const id of FIELDS) {assert.ok(page.includes('for="'+id+'"'));assert.ok(page.includes('id="'+id+'"'));}
  for(const resource of ['../css/currency.css','../js/currency.js'])assert.ok(readFileSync(new URL(resource,import.meta.url),'utf8').length>0);
  assert.match(viewport,/width="320" src="\.\.\/currency\.html\?qa=320&amp;v=dev"/);
  assert.match(viewport,/width="390" src="\.\.\/currency\.html\?qa=390&amp;v=dev"/);
  assert.match(page,/V\.dev/); assert.match(home,/V\.dev/);
});

test('scoped B comic panels distinguish balances, shortfalls and invalid results',()=>{
 const css=readFileSync(new URL('../css/currency.css',import.meta.url),'utf8');
 assert.match(css,/\.calculator \.calc-panel, \.calculator \.calc-reference \{[^}]*background:var\(--comic-surface\)/);
 assert.match(css,/\.calculator :is\(\.calc-total,\.calc-mobile-summary\)\[data-state="balance"\] \{[^}]*background:var\(--comic-yellow\)/);
 assert.match(css,/\.calculator :is\(\.calc-total,\.calc-mobile-summary\)\[data-state="shortfall"\] \{[^}]*background:var\(--comic-red\)/);
 assert.match(css,/\.calculator :is\(\.calc-total,\.calc-mobile-summary\)\[data-state="invalid"\] \{[^}]*border-color:var\(--calc-warning-border\)/);
 assert.match(css,/\.calculator #resource-form input\[aria-invalid="true"\] \{[^}]*border-color:var\(--calc-warning-border\)/);
 assert.match(css,/--calc-small-title:23px/);
 assert.match(css,/--calc-small-title:20px/);
 assert.doesNotMatch(css,/position:\s*fixed|line-clamp|text-overflow|overflow:\s*hidden/);
});
