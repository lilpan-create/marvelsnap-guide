import {readFileSync} from 'node:fs';
import {parseCatalog,applySeries} from '../js/cards.js';
try{
 const data=parseCatalog(JSON.parse(readFileSync(new URL('../data/cards.json',import.meta.url),'utf8')),{published:true});
 const series=applySeries(data,JSON.parse(readFileSync(new URL('../data/card-series.json',import.meta.url),'utf8')));
 const missing=series.cards.filter(c=>!c.acquisition.length).map(c=>c.id);
 if(missing.length)throw Error('시리즈가 없는 카드: '+missing.join(', '));
 console.log('Card catalog validation PASSED: records='+data.cards.length);
}catch(e){console.error(e.message);process.exitCode=1;}
