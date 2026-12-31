const text = value => typeof value === 'string' ? value.trim() : '';
const number = value => Number.isSafeInteger(value) ? value : null;
const list = value => Array.isArray(value) ? [...new Set(value.map(text).filter(Boolean))] : [];
const idKey = value => text(value).toLowerCase();
const date = value => /^\d{4}-\d{2}-\d{2}$/.test(text(value)) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value ? value : null;
const roleLabels = {power:'파워',utility:'유틸',tech:'테크'};
export const roleTitle = value => roleLabels[value] || value;
const label = (v,k) => typeof v === 'string' && v.length <= k;
function checkRecord(r, published) {
  if(!r || typeof r !== 'object' || Array.isArray(r) || !/^[a-z0-9][a-z0-9_-]*$/i.test(text(r.id))) throw Error('카드 ID 형식을 확인해 주세요.');
  for(const k of ['nameKo','nameEn','series','effectSummary','synergies','constraints','counter','tier','observedDate'])
    if(r[k]!=null && !label(r[k], 20000)) throw Error('카드 문자열 형식을 확인해 주세요.');
  if(!text(r.nameKo) && !text(r.nameEn)) throw Error('카드 이름을 입력해 주세요.');
  for(const k of ['cost','power']) if(r[k]!=null && number(r[k])===null) throw Error('비용과 파워는 정수 또는 null이어야 합니다.');
  if(r.type!=null && !['character','skill'].includes(r.type)) throw Error('카드 유형을 확인해 주세요.');
  if(r.releasedDate!=null && !date(r.releasedDate)) throw Error('출시일 형식을 확인해 주세요.');
  for(const k of ['aliases','tags','roles','archetypes','keywords','abilities','acquisition']) if(r[k]!=null && (!Array.isArray(r[k])||r[k].length>100||!r[k].every(x=>label(x,500)))) throw Error('카드 분류 형식을 확인해 주세요.');
  if(r.observedDate!=null && !date(r.observedDate)) throw Error('기준일 형식을 확인해 주세요.');
  if(published){
    const s=r.rights;
    if(!s || !['own','licensed'].includes(s.basis)||!text(s.evidence)||!date(s.verifiedAt) || !text(r.source) || !date(r.observedDate)) throw Error('공개 카드 출처 및 권한 정보를 확인해 주세요.');
  }
  return {
    id:text(r.id), nameKo:text(r.nameKo),nameEn:text(r.nameEn),aliases:list(r.aliases),cost:number(r.cost),power:number(r.power),series:text(r.series),
    effectSummary:text(r.effectSummary),tags:list(r.tags),roles:list(r.roles),archetypes:list(r.archetypes),synergies:text(r.synergies),constraints:text(r.constraints),counter:text(r.counter),tier:text(r.tier),
    observedDate:date(r.observedDate),type:r.type??null,keywords:list(r.keywords),abilities:list(r.abilities),acquisition:list(r.acquisition),releasedDate:date(r.releasedDate)
  };
}
export function parseCatalog(input, {published=false}={}) {
  if(!input || typeof input!=='object' || Array.isArray(input) || input.schemaVersion!==1 || !Array.isArray(input.cards) || input.cards.length>2000) throw Error('카드 도감 JSON 형식을 확인해 주세요.');
  if(published ? input.kind!=='published-card-catalog' : !['private-card-catalog','published-card-catalog'].includes(input.kind)) throw Error('카드 도감 파일을 선택해 주세요.');
  const cards=input.cards.map(r=>checkRecord(r,published));
  const seen=new Set();
  for(const r of cards){const k=idKey(r.id);if(seen.has(k))throw Error('중복 카드 ID가 있습니다.');seen.add(k);}
  return {cards,analysisDate:date(input.analysisDate),snapshotDate:date(input.snapshotDate),namesDate:date(input.namesDate)};
}
// Series live in their own file because cards move between series often.
export function applySeries(catalog,input){
  if(input?.schemaVersion!==1||!date(input.observedDate)||!text(input.source)||!input.series||typeof input.series!=='object') throw Error('시리즈 자료 형식을 확인해 주세요.');
  const known=new Set(catalog.cards.map(c=>c.id)),found=new Map();
  for(const [name,ids] of Object.entries(input.series)){
    if(!/^[1-5]$/.test(name)||!Array.isArray(ids)) throw Error('시리즈는 1부터 5까지 입력해 주세요.');
    for(const id of ids){
      if(!known.has(id)) throw Error('시리즈 자료에 없는 카드가 있습니다: '+id);
      if(found.has(id)) throw Error('시리즈가 두 번 적힌 카드가 있습니다: '+id);
      found.set(id,'시리즈 '+name);
    }
  }
  return {...catalog,seriesDate:input.observedDate,cards:catalog.cards.map(c=>found.has(c.id)?{...c,acquisition:[found.get(c.id)]}:c)};
}
export function parseLocal(input) {
  if(input?.kind) return parseCatalog(input);
  if(input?.status!=='private_reconciliation_not_publishable'||!Array.isArray(input.cards)) throw Error('카드 도감 또는 개인 대조 JSON을 선택해 주세요.');
  const cards=input.cards.map(r=>{
    const b=Array.isArray(r.baselineRows)&&r.baselineRows.length===1?r.baselineRows[0]?.fields||{}:{};
    const optional=v=>['미확인','미평가'].includes(text(v))?'':text(v);
    return {id:r.cardId,nameEn:text(b['카드명 EN'])||text(r.displayNameAlias)||text(r.cardId),aliases:[text(r.cardId)],cost:number(b['비용']),power:number(b['파워']),
      effectSummary:optional(b['기준본 효과 요약']),tags:text(b['효과 분류']).split(',').map(x=>x.trim()).filter(Boolean),synergies:optional(b['유리한 연계 후보(확정 승률 아님)']),
      constraints:optional(b['숨은 제약·처리상 주의']),counter:optional(b['카운터·실패 조건']),tier:optional(b['기존 성능 티어']),observedDate:b['카드명 EN']?'2026-10-31':null};
  });
  return parseCatalog({schemaVersion:1,kind:'private-card-catalog',cards,snapshotDate:input.sources?.[1]?.date,analysisDate:input.sources?.[0]?.date});
}
const normalize = value => String(value??'').normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
// Filter order follows the operator's catalog specification.
export const POWER_GROUPS=['0 이하','1','2','3','4','5','6','7','8','9','10 이상','없음'];
export const TYPE_LABELS={character:'캐릭터',skill:'스킬'};
const KEYWORDS=['출현','지속','활성화','턴 종료','턴 시작','버려졌을 때','파괴되었을 때','게임 시작','목표','합체','빨리뽑기','이동 가능','무리','강화'];
const ABILITIES=['이동','파괴','버리기','무능력','게임 종료','생성 (손)','생성 (덱)','생성 (필드)','파워 감소','제외','훔치기','비용 감소','비용 증가','추가 에너지','최대 에너지','복사','텍스트 복사·변경','텍스트 제거','감염','변신'];
const ACQUISITION=['시리즈 1','시리즈 2','시리즈 3','시리즈 4','시리즈 5'];
export function powerGroup(card){
  if(card.power===null)return card.type==='skill'?'없음':null;
  return card.power<=0?'0 이하':card.power>=10?'10 이상':String(card.power);
}
const facets={
  energy:c=>c.cost===null?[]:[String(c.cost)],powerGroup:c=>[powerGroup(c)].filter(Boolean),type:c=>c.type?[c.type]:[],
  keywords:c=>c.keywords,abilities:c=>c.abilities,acquisition:c=>c.acquisition
};
// Keywords and abilities narrow together; the other groups accept any chosen value.
const matchAll=new Set(['keywords','abilities']);
export function matchesFacets(card,chosen={}){
  return Object.entries(facets).every(([k,read])=>{
    const wanted=chosen[k]??[];if(!wanted.length)return true;
    const values=read(card);return matchAll.has(k)?wanted.every(v=>values.includes(v)):wanted.some(v=>values.includes(v));
  });
}
export function facetOptions(cards){
  const order={energy:null,powerGroup:POWER_GROUPS,type:['character','skill'],keywords:KEYWORDS,abilities:ABILITIES,acquisition:ACQUISITION};
  return Object.fromEntries(Object.entries(facets).map(([k,read])=>{
    const counts=new Map();for(const c of cards)for(const v of read(c))counts.set(v,(counts.get(v)??0)+1);
    const rank=v=>{const i=order[k]?.indexOf(v)??-1;return i<0?999:i;};
    return [k,[...counts].map(([value,count])=>({value,count})).sort((a,b)=>k==='energy'?a.value-b.value:rank(a.value)-rank(b.value)||a.value.localeCompare(b.value,'ko'))];
  }));
}
export function selectCards(cards, filters={}) {
  const query=normalize(filters.query);
  const selected=cards.filter(c=>{
    if(query && ![c.id,c.nameKo,c.nameEn,c.effectSummary,...c.aliases,...c.tags,...c.keywords,...c.abilities,...c.roles,...c.roles.map(roleTitle)].some(v=>normalize(v).includes(query))) return false;
    if(filters.cost && (c.cost===null||String(c.cost)!==filters.cost)) return false;
    if(filters.power && (c.power===null||String(c.power)!==filters.power)) return false;
    if(filters.series && c.series!==filters.series) return false;
    if(filters.tag && !c.tags.includes(filters.tag)) return false;
    if(filters.role && !c.roles.includes(filters.role)) return false;
    if(filters.facets && !matchesFacets(c,filters.facets)) return false;
    return true;
  });
  const cmp=(a,b)=>(a.nameKo||a.nameEn).localeCompare(b.nameKo||b.nameEn,'ko')||a.id.localeCompare(b.id);
  const compareNumeric=(a,b,k)=>a[k]===null?(b[k]===null?cmp(a,b):1):b[k]===null?-1:(a[k]-b[k]||cmp(a,b));
  const compareValue=(a,b,k,down)=>a[k]===null?(b[k]===null?cmp(a,b):1):b[k]===null?-1:((a[k]<b[k]?-1:a[k]>b[k]?1:0)*(down?-1:1)||cmp(a,b));
  const ordered={'release-new':['releasedDate',true],'release-old':['releasedDate',false],'cost-high':['cost',true],'power-high':['power',true]}[filters.sort];
  if(ordered) return selected.sort((a,b)=>compareValue(a,b,...ordered));
  return selected.sort((a,b)=>filters.sort==='cost'?compareNumeric(a,b,'cost'):filters.sort==='power'?compareNumeric(a,b,'power'):cmp(a,b));
}
export function filterOptions(cards){
  const strings=values=>[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'));
  const nums=values=>[...new Set(values.filter(v=>v!==null))].sort((a,b)=>a-b).map(String);
  return {cost:nums(cards.map(c=>c.cost)),power:nums(cards.map(c=>c.power)),series:strings(cards.map(c=>c.series)),tag:strings(cards.flatMap(c=>c.tags)),role:strings(cards.flatMap(c=>c.roles))};
}
export const displayValue = v => v==null?'':String(v);

// The page window is calculated only after the existing search and sort.
export function paginateCards(cards, requestedPage=1) {
  const pageSize=30;
  const pages=Math.max(1,Math.ceil(cards.length/pageSize));
  const page=Math.max(1,Math.min(Number.isSafeInteger(requestedPage)?requestedPage:1,pages));
  return {page,pages,items:cards.slice((page-1)*pageSize,page*pageSize)};
}

// Search settings live in the address fragment, so a link opens the same list.
export const SORTS=['cost','cost-high','power-high','power','release-new','release-old','name'];
export function viewHash({query='',sort='cost',chosen={},card=''}={}){
  const out=new URLSearchParams();
  if(card)out.set('card',card);
  else{
    if(query.trim())out.set('q',query.trim());
    for(const k of Object.keys(facets))for(const v of chosen[k]??[])out.append(k,v);
    if(sort!=='cost')out.set('sort',sort);
  }
  const text=out.toString();return text?'#'+text:'';
}
// Unknown names and values are dropped. Ordinary fragments such as #main give null.
export function readView(hash,cards){
  if(!/^#[a-zA-Z]+=/.test(hash??''))return null;
  const input=new URLSearchParams(hash.slice(1)),options=facetOptions(cards),chosen={};
  const card=cards.find(c=>c.id.toLowerCase()===(input.get('card')??'').toLowerCase())?.id??'';
  for(const k of Object.keys(facets)){
    const known=new Set(options[k].map(o=>o.value)),list=[...new Set(input.getAll(k))].filter(v=>known.has(v));
    if(list.length)chosen[k]=k==='type'?list.slice(0,1):list;
  }
  return {card,query:(input.get('q')??'').slice(0,100),sort:SORTS.includes(input.get('sort'))?input.get('sort'):'cost',chosen};
}
// Splits a synergy line into its reason and names, with the card id where one matches.
export function synergyRows(text,cards){
  const ids=new Map(cards.flatMap(c=>[[c.nameEn,c.id],[c.nameKo,c.id]]));
  return text.split('\n').filter(Boolean).map(line=>{
    const at=line.indexOf(': ');
    if(at<0)return {reason:'',names:[{name:line,id:''}]};
    return {reason:line.slice(0,at),names:line.slice(at+2).split(', ').map(name=>({name,id:ids.get(name)??''}))};
  });
}

// Small card pictures. Both the file name and the SnapComplete page address
// come from the English card name, so a new picture needs only the card's id.
export const cardSlug=name=>name.normalize('NFD').replace(/[\u0300-\u036f'’]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
export function parseArt(data,cards){
  const listed=new Set(Array.isArray(data?.cards)?data.cards:[]);
  return new Map(cards.filter(c=>listed.has(c.id)&&c.nameEn).map(c=>{
    const slug=cardSlug(c.nameEn);return [c.id,{file:'assets/cards/'+slug+'.webp',page:'https://snapcomplete.com/cards/'+slug}];
  }));
}
