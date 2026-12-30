// Eight semantic presentation keys. Original text and IDs are never changed.
export const TITLE_ICONS=Object.freeze({
  beginner:'🌱',cards:'🃏',economy:'💰',stats:'📊',
  tools:'🛠️',calendar:'📅',modes:'🎮',library:'📚'
});
const CATEGORY=Object.freeze({
 beginner:'beginner',economy:'economy',tools:'tools',strategy:'cards',archetype:'cards',
 updates:'calendar',modes:'modes',lore:'library'
});
const groups={
 beginner:['dc-629976','dc-630869','dc-666454','dc-665549','dc-665458','dc-659354'],
 cards:['dc-634175','dc-664886','dc-663911','dc-662752','dc-661956','dc-659943','dc-658721','dc-657797',
  'dc-644250','dc-663005','dc-643774','dc-646982','dc-646482','dc-634649','dc-629250','dc-625105','dc-623202','naver-224533052597',
  'dc-666997','dc-662490','dc-662198','dc-663656','dc-663103','dc-662432','dc-662296','dc-662145','dc-660724','dc-657393','dc-649344','dc-648069','dc-646033','dc-645328','dc-644908','dc-629801','dc-629385','dc-629332'],
 economy:['dc-632735','dc-632781','helpshift-551','official-mv93gh47z20g','dc-644309'],
 stats:['dc-664671','dc-630891','dc-639769','dc-659445','dc-644938','dc-663001'],
 tools:['dc-665878','dc-630865'],
 calendar:['dc-662855','dc-643885','dc-644950'],
 modes:['dc-631969','helpshift-705','helpshift-697','dc-639770','dc-637055','helpshift-578','dc-635591','dc-644842','dc-643101'],
 library:['dc-643754','dc-644254','dc-665234','dc-640883','dc-649736','dc-667230']
};
export const GUIDE_TITLE_ICONS=Object.freeze(Object.fromEntries(
 Object.entries(groups).flatMap(([key,ids])=>ids.map(id=>[id,key]))
));
export function categoryTitleIcon(id){return Object.hasOwn(CATEGORY,id)?CATEGORY[id]:'library';}
export function guideTitleIcon(guide){
 return Object.hasOwn(GUIDE_TITLE_ICONS,guide?.id)?GUIDE_TITLE_ICONS[guide.id]:categoryTitleIcon(guide?.categories?.[0]);
}
export function scheduleTitleIcon(kind){
 if(kind==='신규 카드')return 'cards';
 if(['게임 모드','미니 이벤트','대회'].includes(kind))return 'modes';
 if(['상점','앨범·상점','이벤트 상점','출석 보상','보상'].includes(kind))return 'economy';
 return 'calendar';
}
export function serviceTitleIcon(section,url){
 if(section==='season-links'||section==='update-links')return 'calendar';
 if(section==='external-sites'&&url==='https://snap.fan/cards/')return 'cards';
 if(section==='tool-shortcuts'){
  if(url==='https://snapcomplete.com/play/decks')return 'stats';
  if(url==='https://snap.untapped.gg/ko/cards')return 'cards';
 }
 return 'tools';
}
export function withTitleIcon(element,key){
 if(Object.hasOwn(TITLE_ICONS,key))element.dataset.titleIcon=key;
 return element;
}
